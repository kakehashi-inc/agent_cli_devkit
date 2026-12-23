import { createHash } from 'crypto';
import type { AgentEnvironment, CleanupChildBadge } from '../../../shared/agents/types';
import type { CleanupBlock, CleanupHandler, HandledChild } from '../common/cleanup/handledCleanup';
import type { CleanupProbe } from '../common/cleanup/CleanupProbe';
import { homePath } from '../common/cleanup/resolvedCleanup';
import { isSafePathSegment } from '../common/fs/archiveEntryPath';
import { createSqliteStore } from '../common/sqlite/createSqliteStore';
import { sqliteBlockedNotice } from '../common/sqlite/sqliteNotices';
import {
    inBatches,
    inPlaceholders,
    readTableColumns,
    type SqlReader,
    type SqlRow,
    type SqlStatement,
} from '../common/sqlite/sqliteStore';
import type { WslDetector } from '../common/wsl/WslDetector';
import { findOpenCodeDatabase, OPENCODE_DATA_REL, type OpenCodeDatabase } from './openCodeDatabases';
import {
    displayPath,
    indexProjectPaths,
    planPathRemoval,
    scratchFolderOf,
    snapshotHashInputs,
    snapshotPathForms,
    type DirectoryRow,
    type PathRemovalPlan,
    type ProjectDbRows,
} from './openCodeProjectPaths';
import {
    planSessionRemains,
    readOwnedRows,
    REMAIN_TABLES,
    removeRemainFiles,
    type RemainFiles,
} from './openCodeSessionRemains';
import { hasColumns, queryOptional, textOf, type TableColumns } from './openCodeTables';

const SNAPSHOT_REL = `${OPENCODE_DATA_REL}/snapshot`;
const SHELL_REL = `${OPENCODE_DATA_REL}/shell`;
const SCRATCH_REL = `${OPENCODE_DATA_REL}/scratch`;
// セッションが参照する内容を、内容のハッシュをキーにして共有する表と、その参照の表。
const SHARED_CONTENT_TABLES = [
    { references: 'blob_ref', contents: 'blob' },
    { references: 'codemode_repl_blob_ref', contents: 'codemode_repl_blob' },
];
// 読み取りで列を調べるテーブル。
const READ_TABLES = ['project', 'session_v2', 'permission', 'worktree', 'project_directory', ...REMAIN_TABLES];
// 削除で列を調べるテーブル。
const DELETE_TABLES = [
    'job',
    'event_sequence',
    ...SHARED_CONTENT_TABLES.flatMap(({ references, contents }) => [references, contents]),
    ...REMAIN_TABLES,
];

/** 1 つのパスで消した内容と、その後で片付けるファイル。 */
interface RemovedPath {
    plan: PathRemovalPlan;
    files: RemainFiles;
}

/** worktree または project_directory の行を読む文。テーブルか列が無ければ null。 */
function directoryQuery(columnsOf: TableColumns, table: 'worktree' | 'project_directory'): SqlStatement | null {
    if (!hasColumns(columnsOf, table, ['project_id', 'directory'])) return null;
    const strategy = hasColumns(columnsOf, table, ['strategy']) ? 'strategy' : 'NULL AS strategy';
    const timeCreated = hasColumns(columnsOf, table, ['time_created']) ? 'time_created' : '0 AS time_created';
    return { sql: `SELECT project_id, directory, ${strategy}, ${timeCreated} FROM ${table}` };
}

/** worktree または project_directory の行を変換する。 */
function toDirectoryRow(row: SqlRow): DirectoryRow {
    return {
        projectId: textOf(row.project_id),
        directory: textOf(row.directory),
        strategy: typeof row.strategy === 'string' ? row.strategy : null,
        timeCreated: typeof row.time_created === 'number' ? row.time_created : 0,
    };
}

/** パスの分類に使う行を読む。project と session_v2 は必須で、無ければ例外を投げる。それ以外は存在するものだけ読む。 */
async function readRows(reader: SqlReader): Promise<ProjectDbRows> {
    const columnsOf = await readTableColumns(reader, READ_TABLES);
    if (
        !hasColumns(columnsOf, 'project', ['id', 'worktree']) ||
        !hasColumns(columnsOf, 'session_v2', ['id', 'project_id', 'parent_id', 'directory', 'path'])
    ) {
        throw new Error('The OpenCode database has no project or session_v2 table with the expected columns');
    }
    const [projects, sessions, approvals, worktrees, projectDirectories] = await queryOptional(reader, [
        { sql: 'SELECT id, worktree FROM project' },
        { sql: 'SELECT id, project_id, parent_id, directory, path FROM session_v2' },
        hasColumns(columnsOf, 'permission', ['project_id'])
            ? { sql: 'SELECT project_id, COUNT(*) AS total FROM permission GROUP BY project_id' }
            : null,
        directoryQuery(columnsOf, 'worktree'),
        directoryQuery(columnsOf, 'project_directory'),
    ]);
    return {
        projects: projects.map(row => ({ id: textOf(row.id), worktree: textOf(row.worktree) })),
        sessions: sessions.map(row => ({
            id: textOf(row.id),
            projectId: textOf(row.project_id),
            parentId: typeof row.parent_id === 'string' ? row.parent_id : null,
            directory: textOf(row.directory),
            path: typeof row.path === 'string' ? row.path : null,
        })),
        worktrees: worktrees.map(toDirectoryRow),
        projectDirectories: projectDirectories.map(toDirectoryRow),
        approvalCounts: new Map(approvals.map(row => [textOf(row.project_id), Number(row.total)])),
        ...(await readOwnedRows(reader, columnsOf)),
    };
}

/** パスのセッションと依存行を消す文を作る。job と共有する内容と event_sequence はカスケードで消えないので先に消す。 */
async function sessionStatements(
    reader: SqlReader,
    columnsOf: TableColumns,
    sessionIds: readonly string[]
): Promise<SqlStatement[]> {
    const statements: SqlStatement[] = [];
    const hasJob = hasColumns(columnsOf, 'job', ['session_id', 'child_session_id']);
    const hasEvents = hasColumns(columnsOf, 'event_sequence', ['aggregate_id']);
    const shared = SHARED_CONTENT_TABLES.filter(
        ({ references, contents }) =>
            hasColumns(columnsOf, references, ['session_id', 'hash']) && hasColumns(columnsOf, contents, ['hash'])
    );
    for (const batch of inBatches(sessionIds)) {
        const list = inPlaceholders(batch);
        if (hasJob) {
            statements.push({
                sql: `DELETE FROM job WHERE session_id IN (${list}) OR child_session_id IN (${list})`,
                params: [...batch, ...batch],
            });
        }
        const hashes = await reader.queryAll(
            shared.map(({ references }) => ({
                sql: `SELECT DISTINCT hash FROM ${references} WHERE session_id IN (${list})`,
                params: batch,
            }))
        );
        shared.forEach(({ references, contents }, index) => {
            statements.push({ sql: `DELETE FROM ${references} WHERE session_id IN (${list})`, params: batch });
            for (const hashBatch of inBatches(hashes[index].map(row => textOf(row.hash)))) {
                statements.push({
                    sql: `DELETE FROM ${contents} WHERE hash IN (${inPlaceholders(hashBatch)}) AND NOT EXISTS (SELECT 1 FROM ${references} WHERE ${references}.hash = ${contents}.hash)`,
                    params: hashBatch,
                });
            }
        });
        if (hasEvents) {
            statements.push({ sql: `DELETE FROM event_sequence WHERE aggregate_id IN (${list})`, params: batch });
        }
        statements.push({ sql: `DELETE FROM session_v2 WHERE id IN (${list})`, params: batch });
    }
    return statements;
}

/** 計画どおりに行を消し、project の行を消すか付け替える文と、その後で片付けるファイルを求める。 */
async function planStatements(
    reader: SqlReader,
    plan: PathRemovalPlan
): Promise<{ statements: SqlStatement[]; files: RemainFiles }> {
    const columnsOf = await readTableColumns(reader, DELETE_TABLES);
    const remains = await planSessionRemains(reader, columnsOf, plan);
    const statements = [...remains.statements, ...(await sessionStatements(reader, columnsOf, plan.sessionIds))];
    const deleteDirectories = (table: 'worktree' | 'project_directory', rows: readonly DirectoryRow[]) => {
        for (const row of rows) {
            statements.push({
                sql: `DELETE FROM ${table} WHERE project_id=? AND directory=?`,
                params: [row.projectId, row.directory],
            });
        }
    };
    deleteDirectories('worktree', plan.worktrees);
    deleteDirectories('project_directory', plan.projectDirectories);
    const hasEvents = hasColumns(columnsOf, 'event_sequence', ['aggregate_id']);
    for (const action of plan.projects) {
        if (action.kind === 'repoint') {
            statements.push({ sql: 'UPDATE project SET worktree=? WHERE id=?', params: [action.worktree, action.id] });
        } else if (action.kind === 'remove') {
            if (hasEvents) {
                statements.push({ sql: 'DELETE FROM event_sequence WHERE aggregate_id=?', params: [action.id] });
            }
            statements.push({ sql: 'DELETE FROM project WHERE id=?', params: [action.id] });
        }
    }
    return { statements, files: remains.files };
}

/**
 * 1 つのパスを 1 トランザクションで消し、消した内容を返す。全行を読み直して分類する。
 * パスが既に無ければ何も変えず null を返す。失敗すると元に戻して例外を投げる（ロックの失敗を含む）。
 */
function removePath({ probe, store, dbPath }: OpenCodeDatabase, key: string): Promise<RemovedPath | null> {
    return store.write(
        dbPath,
        async reader => {
            const plan = planPathRemoval(indexProjectPaths(await readRows(reader), probe.os), key);
            if (!plan) return { statements: [], result: null };
            const { statements, files } = await planStatements(reader, plan);
            return { statements, result: { plan, files } };
        },
        { lock: 'before-plan' }
    );
}

/**
 * 計画に対応するフォルダーのホーム相対パスを返す。project の行を消す ID は snapshot と shell と一時的な作業場所を丸ごと、
 * それ以外はパスのスナップショットだけ。
 */
async function folderTargets(probe: CleanupProbe, plan: PathRemovalPlan): Promise<string[]> {
    const forms = snapshotPathForms(plan.spellings, probe.os);
    const reals = await probe.realPaths(forms);
    const realOf = new Map(forms.map((form, index) => [form, reals[index]]));
    const hashes = snapshotHashInputs(plan.spellings, probe.os, form => realOf.get(form) ?? null).map(input =>
        createHash('sha1').update(input).digest('hex')
    );
    const targets: string[] = [];
    for (const action of plan.projects) {
        if (!isSafePathSegment(action.id)) continue;
        if (action.kind === 'remove') {
            targets.push(`${SNAPSHOT_REL}/${action.id}`, `${SHELL_REL}/${action.id}`);
            const scratch = scratchFolderOf(action.id);
            if (scratch !== null) targets.push(`${SCRATCH_REL}/${scratch}`);
        } else {
            for (const hash of hashes) targets.push(`${SNAPSHOT_REL}/${action.id}/${hash}`);
        }
    }
    return targets;
}

/** 行を消した後に残るファイルとフォルダーを消し、消せずに残ったパスを返す。 */
async function removeFiles(database: OpenCodeDatabase, { plan, files }: RemovedPath): Promise<string[]> {
    const { probe } = database;
    const targets = await Promise.all(
        (await folderTargets(probe, plan)).map(async rel => ({
            path: await homePath(probe, rel),
            type: 'dir' as const,
        }))
    );
    return [...(await removeRemainFiles(database, files)), ...(await probe.removeReporting(targets)).flat()];
}

/**
 * ワークスペースのパスごとに、セッションと依存データ、成果物、自動実行、パスの記録、スナップショットを消すクリーンアップ候補。
 * WSL は distro の sqlite3 で扱い、データベースがあるのに使えなければ、行と注記だけを出して削除しない。
 * 一覧は元のファイルを変更せずに読み、削除は実ファイルを開いて、パスごとに 1 トランザクションで行う。ロックの解放を待たないので、
 * 他がロックを保持していれば待たずに失敗し、そのパスを消せなかったものとして返す。
 * 作業ツリーのフォルダー（worktree 配下を含む）には触れない。OpenCode が作る一時的な作業場所（scratch）は消す。
 */
export class OpenCodeProjectCleanup implements CleanupHandler {
    constructor(private readonly detector: WslDetector) {}

    async blocked(env: AgentEnvironment): Promise<CleanupBlock | null> {
        const block = sqliteBlockedNotice(await createSqliteStore(env, this.detector).availability());
        if (!block) return null;
        return (await findOpenCodeDatabase(env, this.detector)) ? block : null;
    }

    async listChildren(env: AgentEnvironment): Promise<HandledChild[]> {
        const database = await findOpenCodeDatabase(env, this.detector);
        if (!database) return [];
        const { probe, store, dbPath } = database;
        const rows = await store.read(dbPath, readRows);
        const index = indexProjectPaths(rows, probe.os);
        const children: HandledChild[] = [];
        for (const key of index.entries.keys()) {
            const plan = planPathRemoval(index, key);
            if (!plan) continue;
            const approvals = plan.projects.reduce(
                (sum, action) => sum + (action.kind === 'remove' ? (rows.approvalCounts.get(action.id) ?? 0) : 0),
                0
            );
            const badges: CleanupChildBadge[] = [{ key: 'sessions', count: plan.sessionIds.length }];
            if (approvals > 0) badges.push({ key: 'savedApprovals', count: approvals });
            children.push({
                name: key,
                displayName: displayPath(plan.spellings[0], probe.os),
                badges,
                size: 0,
                fileCount: 1,
                sizeUnknown: true,
            });
        }
        return children.sort((a, b) => ((a.displayName ?? '') < (b.displayName ?? '') ? -1 : 1));
    }

    /**
     * 選択されたパス（名前は比較キー）を順に消し、消せなかった名前を返す。一覧に無い名前は消せなかったものとして返す。
     * データベースの行を消した後でファイルやフォルダーが残った場合も、消せなかったものとして返し、残ったパスを failedPaths に
     * 追加する。
     */
    async remove(
        env: AgentEnvironment,
        names: 'all' | string[],
        _approved: readonly string[] = [],
        failedPaths: string[] = []
    ): Promise<string[]> {
        const nothingToRemove = names === 'all' ? [] : [...names];
        if (await this.blocked(env)) throw new Error('sqlite3 is not usable in this distro');
        const database = await findOpenCodeDatabase(env, this.detector);
        if (!database) return nothingToRemove;
        const { probe, store, dbPath } = database;
        const failed: string[] = [];
        const index = indexProjectPaths(await store.read(dbPath, readRows), probe.os);
        const listed = [...index.entries.keys()].filter(key => planPathRemoval(index, key) !== null);
        const keys = names === 'all' ? listed : names.filter(name => listed.includes(name));
        if (names !== 'all') failed.push(...names.filter(name => !listed.includes(name)));
        for (const key of keys) {
            try {
                const removed = await removePath(database, key);
                if (!removed) continue;
                const left = await removeFiles(database, removed);
                if (left.length === 0) continue;
                console.error(`Failed to remove files of the OpenCode project ${key}:`, left);
                failed.push(key);
                failedPaths.push(...left);
            } catch (error) {
                console.error(`Failed to remove the OpenCode project ${key}:`, error);
                failed.push(key);
            }
        }
        return failed;
    }
}
