import { CODEX_DIR } from '../../../shared/agents/codex/constants';
import type { RemoveTarget } from '../common/cleanup/CleanupProbe';
import { withBom } from '../common/fs/atomicFile';
import type { HomeFs } from '../common/wsl/HomeFs';
import { readRolloutMetas, removeJsonlEntries } from './codexRollouts';
import {
    deleteTargetsIn,
    deleteThreadRows,
    MESSAGE_BOARD_TABLES,
    ROLLOUT_IMAGES_DELETES,
    THREAD_DATA_DELETES,
    THREAD_HISTORY_DELETES,
    THREAD_STATE_DELETES,
    type DbDeleteFailure,
    type ThreadLink,
} from './codexStateDb';
import { ancestorsOf, listFilesOfThreads, VISUALIZATION_DEPTH, VISUALIZATIONS_DIR } from './codexThreadFiles';
import type { CodexCleanupContext, ThreadLayout } from './codexThreadLayout';

const SESSION_INDEX_REL = `${CODEX_DIR}/session_index.jsonl`;
const HISTORY_REL = `${CODEX_DIR}/history.jsonl`;
// 親のセッションに保存されたサイドチャットの種類。
const SIDE_CHAT_SOURCE = 'tui_side_chat';
// 書き込みの直前に内容が変わった場合に読み直す回数。
const WRITE_ATTEMPTS = 2;

/** スレッドの削除の結果。 */
export interface ThreadDeleteResult {
    // 消さなかったか、一部を消せなかったスレッド
    failedThreads: Set<string>;
    // 消せずに残ったパス
    failedPaths: string[];
    // 消したセッションファイルの絶対パス
    removedFiles: Set<string>;
}

/** あるスレッドが別のスレッドを参照している関係。 */
export interface ThreadReference {
    from: string;
    to: string;
}

/** スレッド間の関係。 */
export interface ThreadRelations {
    // 参照先が残っていないと使えなくなる関係
    references: ThreadReference[];
    // 親と一緒に消す関係
    links: ThreadLink[];
}

/**
 * セッションファイルの session_meta と DB の行から、スレッド間の関係を集める。読めないファイルは飛ばす。
 * - 参照: 履歴を引き継ぐ元（history_base）と、接続された親（attached_thread の forked_from_id、
 *   threads.attached_thread_parent_id）。
 * - 親と一緒に消すもの: サブエージェント（thread_spawn_edges、行が無ければ session_meta の source）と、
 *   親に接続されたサイドチャット。
 */
async function readThreadRelations(context: CodexCleanupContext, layout: ThreadLayout): Promise<ThreadRelations> {
    const ownerOfRollout = new Map(layout.rollouts.map(rollout => [rollout.rolloutId, rollout.threadId]));
    const metas = await readRolloutMetas(context.probe, layout.rollouts);
    const references: ThreadReference[] = [];
    const links: ThreadLink[] = [...layout.spawned];
    const spawnedInDb = new Set(layout.spawned.map(link => link.child));
    const addAttached = (threadId: string, parent: string, source: string | null) => {
        references.push({ from: threadId, to: parent });
        if (source === SIDE_CHAT_SOURCE) links.push({ parent, child: threadId });
    };
    layout.rollouts.forEach(({ threadId }, i) => {
        const meta = metas[i];
        if (!meta) return;
        if (meta.historyBaseRolloutId) {
            const to = ownerOfRollout.get(meta.historyBaseRolloutId) ?? meta.historyBaseRolloutId;
            references.push({ from: threadId, to });
        }
        if (meta.attachedParentId) addAttached(threadId, meta.attachedParentId, meta.threadSource);
        if (meta.spawnParentId && !spawnedInDb.has(threadId)) {
            links.push({ parent: meta.spawnParentId, child: threadId });
        }
    });
    for (const row of layout.rows.values()) {
        if (row.attachedParentId) addAttached(row.id, row.attachedParentId, row.threadSource);
    }
    return { references: references.filter(reference => reference.from !== reference.to), links };
}

/** ids と、そこから links を親から子へ順にたどって届くスレッドを返す。 */
export function withDescendants(ids: Iterable<string>, links: readonly ThreadLink[]): Set<string> {
    const childrenOf = new Map<string, string[]>();
    for (const { parent, child } of links) childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), child]);
    const reached = new Set(ids);
    // Set の反復は、途中で加えた要素も順に返す。
    for (const id of reached) childrenOf.get(id)?.forEach(child => reached.add(child));
    return reached;
}

/**
 * 集合の外のスレッドから参照されているスレッドを返す。消さないスレッドが参照する先も消せないので、
 * 集合の外になったものからの参照も順にたどる。集合の中だけの参照は妨げない。
 */
export function findRefusedThreads(
    requested: ReadonlySet<string>,
    references: readonly ThreadReference[]
): Set<string> {
    const remaining = new Set(requested);
    const refused = new Set<string>();
    let changed = true;
    while (changed) {
        changed = false;
        for (const { from, to } of references) {
            if (remaining.has(to) && !remaining.has(from)) {
                remaining.delete(to);
                refused.add(to);
                changed = true;
            }
        }
    }
    return refused;
}

/**
 * 選ばれたスレッドから、子孫を含めて削除するものと、集合の外から参照されていて削除しないものを決める。
 * 削除しないスレッドの子孫は、それ自体が選ばれていなければ削除に含めない。
 */
export function planThreadDeletion(
    requested: ReadonlySet<string>,
    { references, links }: ThreadRelations
): { targets: Set<string>; refused: Set<string> } {
    const refused = new Set<string>();
    for (;;) {
        const targets = withDescendants(
            [...requested].filter(id => !refused.has(id)),
            links.filter(link => !refused.has(link.child))
        );
        const found = findRefusedThreads(targets, references);
        if (found.size === 0) return { targets, refused };
        found.forEach(id => refused.add(id));
    }
}

/** JSON Lines のファイルから key の値が ids に含まれる行を除く。読めない・書けない場合はログを残して false を返す。 */
async function removeJsonlLines(fs: HomeFs, rel: string, key: string, ids: ReadonlySet<string>): Promise<boolean> {
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
        const read = await fs.readTextStrict(rel);
        if (read.kind === 'missing') return true;
        if (read.kind !== 'ok' || !read.utf8Clean) {
            console.error(`Failed to read ${rel}: ${read.kind === 'error' ? read.code : read.kind}`);
            return false;
        }
        const next = removeJsonlEntries(read.text, key, ids);
        if (next.removed === 0) return true;
        const written = await fs.writeTextAtomic(rel, withBom(next.text, read.hadBom), {
            expectedRevision: read.revision,
        });
        if (written.kind === 'ok') return true;
        if (written.kind !== 'conflict') {
            console.error(`Failed to write ${rel}: ${written.kind === 'error' ? written.code : written.kind}`);
            return false;
        }
    }
    console.error(`${rel} kept changing while removing thread entries`);
    return false;
}

/**
 * スレッドごとのファイルを消す。history.jsonl の該当行、listFilesOfThreads のもの、visualizations/YYYY/MM/DD/<ID>/ が対象。
 * 消せなかったものを result に記録する。
 */
async function removeThreadLeftovers(
    context: CodexCleanupContext,
    layout: ThreadLayout,
    ids: ReadonlySet<string>,
    result: ThreadDeleteResult
): Promise<void> {
    const { probe, fs, env } = context;
    if (!(await removeJsonlLines(fs, HISTORY_REL, 'session_id', ids))) {
        result.failedPaths.push(probe.join(layout.codexDir, 'history.jsonl'));
        ids.forEach(id => result.failedThreads.add(id));
    }

    const targets: { threadId: string; target: RemoveTarget }[] = (await listFilesOfThreads(probe, ids)).map(
        ({ threadId, path, type }) => ({ threadId, target: { path, type } })
    );
    const visualizationsDir = probe.join(layout.codexDir, VISUALIZATIONS_DIR);
    const emptied = new Set<string>();
    for (const entry of await probe.listNested(visualizationsDir, VISUALIZATION_DEPTH)) {
        const threadId = entry.rel.split('/').pop() ?? '';
        if (entry.type !== 'dir' || !ids.has(threadId)) continue;
        targets.push({ threadId, target: { path: entry.path, type: 'dir' } });
        ancestorsOf(entry.rel).forEach(rel => emptied.add(rel));
    }

    const left = await probe.removeReporting(targets.map(item => item.target));
    targets.forEach((item, i) => {
        if (left[i].length > 0) {
            console.error(`Failed to remove ${item.target.path} (${JSON.stringify(env)})`);
            result.failedThreads.add(item.threadId);
            result.failedPaths.push(...left[i]);
        }
    });
    const dirs = [...emptied].sort((a, b) => b.length - a.length);
    await probe.remove(
        dirs.map(rel => ({ path: probe.join(visualizationsDir, ...rel.split('/')), type: 'empty-dir' as const }))
    );
}

/**
 * スレッド ID の集合と、その子孫（サブエージェントとサイドチャット）を削除する。集合の外のスレッドから参照されている
 * ものは消さず、失敗として報告する。子孫を消せなかったときは、選ばれた親も失敗に含める。
 * 次の順に消し、ある段階が失敗したら、それより後の段階へ進まない（残った行とファイルからやり直せるようにするため）。
 * 1. thread_history_1 と turn_metadata_1 の行（スレッド ID とロールアウト ID）
 * 2. sessions と archived_sessions のセッションファイル（消せなかったスレッドは以降の対象から外す）
 * 3. session_index.jsonl の該当行
 * 4. logs_2、queue_1、memories_1、memories_v2_1、goals_1、掲示板、画像の DB の行、最後に state_5 の行
 * 5. history.jsonl の該当行と、スレッドごとのファイル
 * layout.dbDirs が空の環境では DB の段階を飛ばす。sqlite/codex.db と .codex-global-state.json には触れない。
 */
export async function deleteCodexThreads(
    context: CodexCleanupContext,
    layout: ThreadLayout,
    requested: ReadonlySet<string>
): Promise<ThreadDeleteResult> {
    const result: ThreadDeleteResult = { failedThreads: new Set(), failedPaths: [], removedFiles: new Set() };
    if (requested.size === 0) return result;
    const relations = await readThreadRelations(context, layout);
    const { targets, refused } = planThreadDeletion(requested, relations);
    for (const id of refused) {
        const files = layout.byThread.get(id)?.map(file => file.path) ?? [];
        result.failedPaths.push(...(files.length > 0 ? files : [`${layout.codexDir} (${id})`]));
        result.failedThreads.add(id);
    }
    if (targets.size > 0) await deleteThreadSet(context, layout, [...targets], result);
    const childToParent = relations.links.map(({ parent, child }) => ({ parent: child, child: parent }));
    result.failedThreads = withDescendants(result.failedThreads, childToParent);
    return result;
}

/** スレッド ID の集合を段階の順に削除し、結果を result に記録する。 */
async function deleteThreadSet(
    context: CodexCleanupContext,
    layout: ThreadLayout,
    targets: readonly string[],
    result: ThreadDeleteResult
): Promise<void> {
    const { probe, fs, env, sqlite } = context;
    const fail = (failed: Iterable<string>) => {
        for (const id of failed) result.failedThreads.add(id);
    };
    const failDatabases = (failures: readonly DbDeleteFailure[], failed: Iterable<string>) => {
        for (const { path, error } of failures) {
            console.error(`Failed to delete the Codex thread rows in ${path}:`, error);
            result.failedPaths.push(path);
        }
        fail(failed);
    };

    const rolloutFiles = targets.flatMap(id => layout.byThread.get(id) ?? []);
    const historyIds = new Set([...targets, ...rolloutFiles.map(file => file.rolloutId)]);
    const historyTargets = deleteTargetsIn(sqlite, layout.dbDirs, THREAD_HISTORY_DELETES);
    const historyFailures = await deleteThreadRows(sqlite, historyTargets, [...historyIds]);
    if (historyFailures.length > 0) {
        failDatabases(historyFailures, targets);
        return;
    }

    const left = await probe.removeReporting(rolloutFiles.map(file => ({ path: file.path, type: 'file' as const })));
    const remaining = new Set(targets);
    rolloutFiles.forEach((file, i) => {
        if (left[i].length > 0) {
            console.error(`Failed to remove ${file.path} (${JSON.stringify(env)})`);
            result.failedPaths.push(...left[i]);
            result.failedThreads.add(file.threadId);
            remaining.delete(file.threadId);
        } else {
            result.removedFiles.add(file.path);
        }
    });
    if (remaining.size === 0) return;

    if (!(await removeJsonlLines(fs, SESSION_INDEX_REL, 'id', remaining))) {
        result.failedPaths.push(probe.join(layout.codexDir, 'session_index.jsonl'));
        fail(remaining);
        return;
    }

    const dataTargets = [
        ...deleteTargetsIn(sqlite, layout.dbDirs, THREAD_DATA_DELETES),
        ...layout.messageBoards.map(path => ({ path, tables: MESSAGE_BOARD_TABLES })),
        ...deleteTargetsIn(sqlite, layout.imageDbDirs, ROLLOUT_IMAGES_DELETES),
    ];
    const stateTargets = deleteTargetsIn(sqlite, layout.dbDirs, THREAD_STATE_DELETES);
    for (const stage of [dataTargets, stateTargets]) {
        const failures = await deleteThreadRows(sqlite, stage, [...remaining]);
        if (failures.length > 0) {
            failDatabases(failures, remaining);
            return;
        }
    }

    await removeThreadLeftovers(context, layout, remaining, result);
}
