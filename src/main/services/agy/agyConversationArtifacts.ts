import { posix, win32 } from 'path';
import { AGY_CLI_DIR } from '../../../shared/agents/agy/constants';
import type { AgentEnvironment } from '../../../shared/agents/types';
import type { CleanupAfterDelete } from '../common/cleanup/AgentCleanupManager';
import { createSqliteStore } from '../common/sqlite/createSqliteStore';
import { sqliteFilesOnlyNotice } from '../common/sqlite/sqliteNotices';
import type { SqliteStore } from '../common/sqlite/sqliteStore';
import {
    createCleanupProbe,
    type CleanupProbe,
    type ProbeEntryType,
    type RemoveTarget,
} from '../common/cleanup/CleanupProbe';
import { homePath, type ResolvedChild } from '../common/cleanup/resolvedCleanup';
import { GitRunner } from '../common/git/GitRunner';
import { HomeFs } from '../common/wsl/HomeFs';
import { shellQuote } from '../common/wsl/wslFileScripts';
import type { WslDetector } from '../common/wsl/WslDetector';
import { removeAgySummaryRows } from './agyConversationDb';
import {
    AGY_CONVERSATIONS_REL,
    agyConversationIdOf,
    agyDescendantIds,
    isAgyConversationBody,
    readAgyConversations,
} from './agyConversations';
import { removeJetboxEntries } from './agyJetboxSummaries';
import { agySummariesPath } from './agySummariesDatabase';

const WORKTREES_DIR = 'worktrees';
const AGY_JETBOX_SUMMARIES = 'jetbox_summaries_proto.pb';
const SUMMARIES_FTS_TABLE = 'conversations_fts';
// worktree の .git ファイルから読む大きさの上限。
const GIT_FILE_MAX_BYTES = 8192;

/** 会話に付随するデータの置き場所。 */
export interface AgyCompanionRoot {
    // ~/.gemini/antigravity-cli からの相対パス（区切りは '/'）
    dir: string;
    // 会話 ID に続く名前の末尾
    suffixes: readonly string[];
}

export const AGY_COMPANION_ANNOTATIONS: AgyCompanionRoot = { dir: 'annotations', suffixes: ['.pbtxt'] };
export const AGY_COMPANION_CHAPTER_TITLES: AgyCompanionRoot = { dir: 'chapter_titles', suffixes: ['.pb'] };
export const AGY_COMPANION_VOICE_CHATS: AgyCompanionRoot = { dir: 'voice_chats', suffixes: ['.json', '.meta'] };
export const AGY_COMPANION_BROWSER_RECORDINGS: AgyCompanionRoot = { dir: 'browser_recordings', suffixes: [''] };
// 会話を圧縮する前の会話のデータベース。
export const AGY_COMPANION_PRECOMPACT: AgyCompanionRoot = {
    dir: 'conversations_precompact',
    suffixes: ['.db', '.db-wal', '.db-shm'],
};
// 会話を開いているプロセスが保持するロックファイル。
export const AGY_COMPANION_PRESENCE: AgyCompanionRoot = { dir: 'presence', suffixes: ['.lock'] };

const COMPANION_ROOTS: readonly AgyCompanionRoot[] = [
    { dir: 'brain', suffixes: [''] },
    AGY_COMPANION_ANNOTATIONS,
    AGY_COMPANION_CHAPTER_TITLES,
    AGY_COMPANION_VOICE_CHATS,
    AGY_COMPANION_BROWSER_RECORDINGS,
    AGY_COMPANION_PRECOMPACT,
    AGY_COMPANION_PRESENCE,
    // 複数のエージェントで分担する作業の一時的な置き場所。
    { dir: 'scratch/teamwork_tmp', suffixes: [''] },
    { dir: WORKTREES_DIR, suffixes: [''] },
];

/** worktree を git の登録から外す処理。gitDir は共通の .git ディレクトリ。失敗すると例外を投げる。 */
export type AgyWorktreeRemover = (gitDir: string, worktree: string) => Promise<void>;

/** 付随データの置き場所の絶対パス。 */
function companionDir(probe: CleanupProbe, root: AgyCompanionRoot): Promise<string> {
    return homePath(probe, `${AGY_CLI_DIR}/${root.dir}`);
}

/** 付随データの置き場所の名前から会話 ID を取り出す。名前の形が違えば null。 */
function companionIdOf(root: AgyCompanionRoot, name: string): string | null {
    const suffix = root.suffixes.find(item => name.endsWith(item) && name.length > item.length);
    return suffix === undefined ? null : name.slice(0, name.length - suffix.length);
}

/** 一覧の種別に対応する削除のしかた（リンクと特殊ファイルはそれ自体だけを外す）。 */
function agyRemoveTypeOf(type: ProbeEntryType): ResolvedChild['type'] {
    return type === 'dir' ? 'dir' : type === 'file' ? 'file' : 'link';
}

/**
 * 会話 ID ごとの、会話のファイル（.db、-wal、-shm）と付随データの合計のサイズとファイル数。
 * 存在するものだけを数え、リンクは辿らない。
 */
export async function measureAgyConversations(
    probe: CleanupProbe,
    ids: ReadonlySet<string>
): Promise<Map<string, { size: number; fileCount: number }>> {
    const totals = new Map<string, { size: number; fileCount: number }>();
    const add = (id: string, entry: { size: number; fileCount: number }) => {
        const total = totals.get(id) ?? { size: 0, fileCount: 0 };
        total.size += entry.size;
        total.fileCount += entry.fileCount;
        totals.set(id, total);
    };
    const conversationOf = (name: string) => (name.endsWith('.pb') ? null : agyConversationIdOf(name));
    const conversations = await probe.list(await homePath(probe, AGY_CONVERSATIONS_REL), name => {
        const id = conversationOf(name);
        return id !== null && ids.has(id);
    });
    for (const entry of conversations) add(conversationOf(entry.name) as string, entry);
    for (const root of COMPANION_ROOTS) {
        const entries = await probe.list(await companionDir(probe, root), name => {
            const id = companionIdOf(root, name);
            return id !== null && ids.has(id);
        });
        for (const entry of entries) add(companionIdOf(root, entry.name) as string, entry);
    }
    return totals;
}

/**
 * root の中で、対応する会話（conversations の .db か .pb）が無いものを子要素として返す。
 * 一覧できない場合は判定できないので空。
 */
export async function resolveAgyOrphans(probe: CleanupProbe, root: AgyCompanionRoot): Promise<ResolvedChild[]> {
    const [conversations, entries] = await probe.listEach([
        await homePath(probe, AGY_CONVERSATIONS_REL),
        await companionDir(probe, root),
    ]);
    if (conversations === null || entries === null) return [];
    const live = new Set(
        conversations
            .filter(entry => isAgyConversationBody(entry.name))
            .map(entry => agyConversationIdOf(entry.name) as string)
    );
    return entries.flatMap((entry): ResolvedChild[] => {
        const id = companionIdOf(root, entry.name);
        if (id === null || live.has(id)) return [];
        return [
            {
                name: entry.name,
                path: entry.path,
                type: agyRemoveTypeOf(entry.type),
                size: entry.size,
                fileCount: entry.fileCount,
            },
        ];
    });
}

/**
 * worktree の .git ファイルの内容から、共通の .git ディレクトリを求める。
 * 'gitdir: <共通の .git>/worktrees/<名前>' の形でなければ null。
 */
function gitCommonDirOf(gitFile: string, worktree: string, os: CleanupProbe['os']): string | null {
    const raw = /^gitdir:[ \t]*(.+?)[ \t]*\r?$/m.exec(gitFile)?.[1];
    if (!raw) return null;
    const paths = os === 'win32' ? win32 : posix;
    const worktreesDir = paths.dirname(paths.resolve(worktree, raw));
    return paths.basename(worktreesDir) === 'worktrees' ? paths.dirname(worktreesDir) : null;
}

/**
 * dir 自身と直下のディレクトリのうち、worktree の .git ファイルを持つものを git の登録から外す。
 * git を実行できない場合や失敗した場合はログを残して続ける。
 */
async function unregisterWorktrees(
    probe: CleanupProbe,
    removeWorktree: AgyWorktreeRemover,
    dir: string
): Promise<void> {
    const children = await probe.listNested(dir, 1);
    const candidates = [dir, ...children.filter(child => child.type === 'dir').map(child => child.path)];
    const heads = await probe.readHeads(
        candidates.map(candidate => probe.join(candidate, '.git')),
        GIT_FILE_MAX_BYTES
    );
    for (const [index, candidate] of candidates.entries()) {
        const head = heads[index];
        const gitDir = head ? gitCommonDirOf(head.toString('utf8'), candidate, probe.os) : null;
        if (!gitDir) continue;
        try {
            await removeWorktree(gitDir, candidate);
        } catch (error) {
            console.error(`Failed to unregister the worktree ${candidate}:`, error);
        }
    }
}

/**
 * 会話を、そのファイル（.db、-wal、-shm）と付随データ（COMPANION_ROOTS のうち会話 ID で始まるもの）ごと消す。
 * 消す先は一覧で得た実エントリから作り、無いものは飛ばし、リンクは辿らない。
 * ファイルを消せなかった会話と、同じ ID の .pb が残る会話の付随データには触らない。worktree は git の登録から外してから消す。
 * 消えた会話の行を要約 DB から、項目を要約キャッシュからベストエフォートで消す。distro の sqlite3 を使えない環境では要約 DB の行が残る（行の注記で伝える）。
 * sqlite3 に FTS5 が無ければ conversations_fts の行を飛ばし、failedPaths で伝える。
 * 消しきれなかった会話 ID を返し、削除できずに残ったパスを failedPaths に追加する。
 */
export async function removeAgyConversations(
    store: SqliteStore,
    probe: CleanupProbe,
    removeWorktree: AgyWorktreeRemover,
    ids: readonly string[],
    failedPaths: string[],
    fs: HomeFs
): Promise<string[]> {
    if (ids.length === 0) return [];
    const wanted = new Set(ids);
    const listed = await probe.tryListNested(await homePath(probe, AGY_CONVERSATIONS_REL), 1);
    if (listed === null) return [...ids];

    const incomplete = new Set<string>();
    const keptAsPb = new Set<string>();
    const fileOwners: string[] = [];
    const fileTargets: RemoveTarget[] = [];
    for (const entry of listed) {
        const id = agyConversationIdOf(entry.rel);
        if (id === null || !wanted.has(id)) continue;
        if (entry.rel.endsWith('.pb')) {
            keptAsPb.add(id);
            continue;
        }
        fileOwners.push(id);
        fileTargets.push({ path: entry.path, type: agyRemoveTypeOf(entry.type) });
    }
    const removeAll = async (targets: RemoveTarget[], owners: string[]) => {
        const left = await probe.removeReporting(targets);
        left.forEach((paths, index) => {
            if (paths.length === 0) return;
            incomplete.add(owners[index]);
            failedPaths.push(...paths);
        });
    };
    await removeAll(fileTargets, fileOwners);

    const gone = ids.filter(id => !incomplete.has(id) && !keptAsPb.has(id));
    const companionOwners: string[] = [];
    const companionTargets: RemoveTarget[] = [];
    for (const root of COMPANION_ROOTS) {
        const entries = await probe.listNested(await companionDir(probe, root), 1);
        const byName = new Map(entries.map(entry => [entry.rel, entry]));
        for (const [id, suffix] of gone.flatMap(id => root.suffixes.map(suffix => [id, suffix] as const))) {
            const entry = byName.get(`${id}${suffix}`);
            if (!entry) continue;
            if (root.dir === WORKTREES_DIR && entry.type === 'dir') {
                await unregisterWorktrees(probe, removeWorktree, entry.path);
            }
            companionOwners.push(id);
            companionTargets.push({ path: entry.path, type: agyRemoveTypeOf(entry.type) });
        }
    }
    await removeAll(companionTargets, companionOwners);

    if (sqliteFilesOnlyNotice(await store.availability()) === null) {
        const summaries = await agySummariesPath(probe);
        const removal = await removeAgySummaryRows(store, summaries, gone);
        if (!removal.removed) failedPaths.push(summaries);
        if (removal.ftsSkipped) failedPaths.push(`${summaries} (${SUMMARIES_FTS_TABLE})`);
    }
    if (!(await removeFromJetboxSummaries(fs, gone))) {
        failedPaths.push(await homePath(probe, `${AGY_CLI_DIR}/${AGY_JETBOX_SUMMARIES}`));
    }
    return [...incomplete];
}

/** 要約キャッシュから会話の項目を取り除く。ファイルが無いか、該当の項目が無ければ何もしない。取り除けなければ false。 */
async function removeFromJetboxSummaries(fs: HomeFs, ids: readonly string[]): Promise<boolean> {
    if (ids.length === 0) return true;
    const rel = `${AGY_CLI_DIR}/${AGY_JETBOX_SUMMARIES}`;
    const read = await fs.readTextStrict(rel);
    if (read.kind === 'missing') return true;
    if (read.kind !== 'ok') return false;
    const removal = removeJetboxEntries(read.bytes, new Set(ids));
    if (removal.kind === 'unrecognized') return false;
    if (removal.kind === 'unchanged') return true;
    const write = await fs.writeTextAtomic(rel, Buffer.from(removal.bytes), { expectedRevision: read.revision });
    return write.kind === 'ok';
}

/** 環境に対応する、worktree を git の登録から外す処理。git が無い環境では何もしない。 */
export function createAgyWorktreeRemover(env: AgentEnvironment, detector: WslDetector): AgyWorktreeRemover {
    if (env.kind === 'wsl' && env.distro) {
        const distro = env.distro;
        return async (gitDir, worktree) => {
            const quoted = `--git-dir=${shellQuote(gitDir)} worktree remove --force ${shellQuote(worktree)}`;
            await detector.runMarkedScriptInDistro(
                distro,
                `if command -v git >/dev/null 2>&1; then git ${quoted} >/dev/null 2>&1; fi\n:`
            );
        };
    }
    const git = new GitRunner();
    return async (gitDir, worktree) => {
        if (await git.isAvailable()) await git.removeWorktree(gitDir, worktree);
    };
}

/**
 * 会話のファイルを消した後に、本体（.db と .pb）が残っていない会話の、残りのファイルと付随データを消し、
 * そのサブエージェントの会話も同じ範囲で消す処理を作る。本体が残っている会話と、そのサブエージェントの会話には触らない。
 * サブエージェントの会話は残っている会話のデータベースの記録から見つけるので、distro の sqlite3 を使えない環境では残る。
 */
export function createAgyConversationAfterDelete(detector: WslDetector): CleanupAfterDelete {
    return async (env, probe, names, failedPaths) => {
        const ids = new Set(names.flatMap(name => agyConversationIdOf(name) ?? []));
        if (ids.size === 0) return [];
        const remaining = await probe.tryListNested(await homePath(probe, AGY_CONVERSATIONS_REL), 1);
        if (remaining === null) return [...ids];
        for (const entry of remaining) {
            if (isAgyConversationBody(entry.rel)) ids.delete(agyConversationIdOf(entry.rel) as string);
        }
        if (ids.size === 0) return [];
        const store = createSqliteStore(env, detector);
        const readable = sqliteFilesOnlyNotice(await store.availability()) === null;
        const descendants = readable ? agyDescendantIds(await readAgyConversations(probe, store), ids) : [];
        return removeAgyConversations(
            store,
            probe,
            createAgyWorktreeRemover(env, detector),
            [...ids, ...descendants],
            failedPaths,
            new HomeFs(env, detector)
        );
    };
}

/**
 * conversations の行に添える注記を返す処理を作る。要約 DB があるのに distro の sqlite3 を使えない環境だけ、
 * 要約 DB の行が残ることを伝える。
 */
export function createAgyConversationNotice(detector: WslDetector) {
    return async (env: AgentEnvironment) => {
        const store = createSqliteStore(env, detector);
        const notice = sqliteFilesOnlyNotice(await store.availability());
        if (!notice) return null;
        const summaries = await agySummariesPath(createCleanupProbe(env, detector));
        return (await store.existingDatabaseFiles([summaries])).size > 0 ? notice : null;
    };
}
