import type { AgentEnvironment } from '../../../shared/agents/types';
import type { CleanupProbe, RemoveTarget } from '../common/cleanup/CleanupProbe';
import { homePath } from '../common/cleanup/resolvedCleanup';
import { isSafePathSegment } from '../common/fs/archiveEntryPath';
import {
    inBatches,
    inPlaceholders,
    readTableColumns,
    type SqlReader,
    type SqlRow,
    type SqlStatement,
} from '../common/sqlite/sqliteStore';
import type { WslDetector } from '../common/wsl/WslDetector';
import {
    findOpenCodeDatabase,
    listOpenCodeDatabases,
    OPENCODE_DATA_REL,
    type OpenCodeDatabase,
} from './openCodeDatabases';
import { childrenByParent, withDescendants, type OwnedRow } from './openCodeProjectPaths';
import { hasColumns, queryOptional, textOf, type TableColumns } from './openCodeTables';

/** このファイルの処理が列を調べるテーブル。 */
export const REMAIN_TABLES = [
    'artifact',
    'automation',
    'kv',
    'blob_v2',
    'blob_ref_v2',
    'session_asset',
    'instruction_blob',
    'instruction_state',
    'session_message',
    'event',
];

// 成果物を kv に記録する版の、行のキーの接頭辞。続く部分が成果物の ID。
const ARTIFACT_KEY_PREFIX = 'artifact:item:';
// プラグインの記録のキーの接頭辞。続けて、プラグインの ID を 16 進にしたもの、':'、プラグインが付けたキーが並ぶ。
const PLUGIN_KEY_PREFIX = 'plugin:';
// 削除したセッションの印。OpenCode は、そのセッションへの通知が届いたときに、この印があれば監視の登録を解除する。
// 期限が過ぎると OpenCode が消すので残す。
const PLUGIN_DELETED_MARK_PREFIX = 'watch-deleted:';
// 通知の設定のキーの接頭辞。セッションごとの行と、値の sessions にセッションごとの設定を持つ端末の行がある。
const PUSH_KEY_PREFIX = 'push:';
const PUSH_SESSION_KEY_PREFIX = 'push:session:';
const PUSH_DEVICE_KEY_PREFIX = 'push:device:';
// blob_v2 の行を指すテーブル。
const BLOB_REFERENCE_TABLES = ['blob_ref_v2', 'session_asset'];
// 生成した画像と動画を置く、一時フォルダの中のフォルダー。その下にセッションの ID のフォルダーがある。
const GENERATED_MEDIA_DIRS = ['images', 'videos'];
// 指示の内容（instruction_blob）のキー。内容の SHA-256 を 16 進にしたもの。
const INSTRUCTION_HASH = /^[0-9a-f]{64}$/;
// 指示の内容のキーを値の中に持つ行。
const INSTRUCTION_REFERENCES = [
    {
        table: 'instruction_state',
        columns: ['session_id', 'initial_values', 'current_values'],
        sql: "SELECT session_id, initial_values || ' ' || current_values AS text FROM instruction_state",
    },
    {
        table: 'session_message',
        columns: ['session_id', 'type', 'data'],
        sql: "SELECT session_id, data AS text FROM session_message WHERE type='system'",
    },
    {
        table: 'event',
        columns: ['aggregate_id', 'type', 'data'],
        sql: "SELECT aggregate_id AS session_id, data AS text FROM event WHERE type LIKE 'session.instructions.%' OR type LIKE 'session.forked.%'",
    },
];
// ほかのプロセスの書き込みの終わりを待つ時間。
const BUSY_TIMEOUT_MS = 5_000;

/** 行を消した後に片付けるファイルを求めるための、消したものの記録。 */
export interface RemainFiles {
    sessionIds: readonly string[];
    artifactIds: readonly string[];
    // blobs フォルダーのファイル名のうち、どの行からも使われなくなったもの
    blobFiles: readonly string[];
}

/** 消すセッションと、一緒に消す成果物・自動実行。 */
export interface RemainTargets {
    sessionIds: readonly string[];
    artifacts: readonly OwnedRow[];
    automations: readonly OwnedRow[];
}

/** キーが prefix で始まる kv の行を読む文。範囲で比べるので、prefix の _ や % は特別な意味を持たない。 */
function kvRange(columns: string, prefix: string): SqlStatement {
    const end = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
    return { sql: `SELECT ${columns} FROM kv WHERE key >= ? AND key < ?`, params: [prefix, end] };
}

/** JSON の文字列を読む。オブジェクトでなければ null。 */
function parseObject(value: unknown): Record<string, unknown> | null {
    if (typeof value !== 'string') return null;
    try {
        const parsed: unknown = JSON.parse(value);
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
}

/** kv の成果物の行を読む。値を読めなければ null。 */
export function parseArtifactRecord(key: string, value: unknown): OwnedRow | null {
    const id = key.startsWith(ARTIFACT_KEY_PREFIX) ? key.slice(ARTIFACT_KEY_PREFIX.length) : '';
    const record = parseObject(value);
    if (id === '' || !record || typeof record.projectID !== 'string') return null;
    const sessionId = (record.info as { sessionID?: unknown } | null | undefined)?.sessionID;
    return {
        id,
        projectId: record.projectID,
        sessionId: typeof sessionId === 'string' ? sessionId : null,
        directory: textOf(record.directory),
    };
}

/** artifact と automation の行を変換する。 */
function toOwnedRow(row: SqlRow): OwnedRow {
    return {
        id: textOf(row.id),
        projectId: textOf(row.project_id),
        sessionId: typeof row.session_id === 'string' ? row.session_id : null,
        directory: textOf(row.directory),
    };
}

/** 成果物（表と kv の両方）と自動実行を読む。無い表は空として扱う。columnsOf には REMAIN_TABLES の列を渡す。 */
export async function readOwnedRows(
    reader: SqlReader,
    columnsOf: TableColumns
): Promise<{ artifacts: OwnedRow[]; automations: OwnedRow[] }> {
    const ownedQuery = (table: string): SqlStatement | null =>
        hasColumns(columnsOf, table, ['id', 'project_id', 'session_id', 'directory'])
            ? { sql: `SELECT id, project_id, session_id, directory FROM ${table}` }
            : null;
    const [artifacts, automations, records] = await queryOptional(reader, [
        ownedQuery('artifact'),
        ownedQuery('automation'),
        hasColumns(columnsOf, 'kv', ['key', 'value']) ? kvRange('key, value', ARTIFACT_KEY_PREFIX) : null,
    ]);
    return {
        artifacts: [
            ...artifacts.map(toOwnedRow),
            ...records.flatMap(row => parseArtifactRecord(textOf(row.key), row.value) ?? []),
        ],
        automations: automations.map(toOwnedRow),
    };
}

/** プラグインの記録のキーが ids のどれかを含むか。含んでいても、削除したセッションの印は対象にしない。 */
export function pluginKeyMentions(key: string, ids: ReadonlySet<string>): boolean {
    const separator = key.indexOf(':', PLUGIN_KEY_PREFIX.length);
    if (!key.startsWith(PLUGIN_KEY_PREFIX) || separator < 0) return false;
    const own = key.slice(separator + 1);
    return !own.startsWith(PLUGIN_DELETED_MARK_PREFIX) && own.split(/[^A-Za-z0-9_]+/).some(part => ids.has(part));
}

/** 端末の通知の設定から sessionIds のものを除いた値を返す。除くものが無いか、値を読めなければ null。 */
export function withoutSessionBells(value: unknown, sessionIds: ReadonlySet<string>): string | null {
    const device = parseObject(value);
    const bells = device?.sessions;
    if (!device || typeof bells !== 'object' || bells === null || Array.isArray(bells)) return null;
    const entries = Object.entries(bells);
    const kept = entries.filter(([id]) => !sessionIds.has(id));
    return kept.length < entries.length ? JSON.stringify({ ...device, sessions: Object.fromEntries(kept) }) : null;
}

/** 値を 1 つの文に並べられる数ごとに分け、1 つの列の一致で行を消す文を作る。 */
function deleteIn(table: string, column: string, values: readonly string[]): SqlStatement[] {
    return inBatches(values).map(batch => ({
        sql: `DELETE FROM ${table} WHERE ${column} IN (${inPlaceholders(batch)})`,
        params: batch,
    }));
}

/** kv の、セッション・成果物・自動実行ごとの行を消す文と、端末の通知の設定から除く文を作る。 */
async function planKeyValues(
    reader: SqlReader,
    columnsOf: TableColumns,
    targets: RemainTargets
): Promise<SqlStatement[]> {
    if (!hasColumns(columnsOf, 'kv', ['key', 'value'])) return [];
    const sessionIds = new Set(targets.sessionIds);
    const artifactIds = targets.artifacts.map(row => row.id);
    const ids = new Set([...targets.sessionIds, ...artifactIds, ...targets.automations.map(row => row.id)]);
    const [records, bells] = await reader.queryAll([
        kvRange('key', PLUGIN_KEY_PREFIX),
        kvRange('key, value', PUSH_KEY_PREFIX),
    ]);
    const keys = artifactIds.map(id => ARTIFACT_KEY_PREFIX + id);
    keys.push(...records.map(row => textOf(row.key)).filter(key => pluginKeyMentions(key, ids)));
    const updates: SqlStatement[] = [];
    for (const row of bells) {
        const key = textOf(row.key);
        if (key.startsWith(PUSH_SESSION_KEY_PREFIX) && sessionIds.has(key.slice(PUSH_SESSION_KEY_PREFIX.length))) {
            keys.push(key);
        } else if (key.startsWith(PUSH_DEVICE_KEY_PREFIX)) {
            const value = withoutSessionBells(row.value, sessionIds);
            if (value !== null) updates.push({ sql: 'UPDATE kv SET value=? WHERE key=?', params: [value, key] });
        }
    }
    return [...deleteIn('kv', 'key', keys), ...updates];
}

/**
 * セッションが使う、またはセッションの名前が付いた添付と生成物（blob_v2）の行を消す文を作る。ほかのセッションが使うものは残す。
 * blobFiles は、同じ内容の行がデータベースに残らないファイルの名前。
 */
async function planBlobs(
    reader: SqlReader,
    columnsOf: TableColumns,
    sessionIds: readonly string[]
): Promise<{ statements: SqlStatement[]; blobFiles: string[] }> {
    if (!hasColumns(columnsOf, 'blob_v2', ['id'])) return { statements: [], blobFiles: [] };
    const sources = BLOB_REFERENCE_TABLES.filter(table => hasColumns(columnsOf, table, ['session_id', 'blob_id']));
    const labelled = hasColumns(columnsOf, 'blob_v2', ['session_id']);
    const queryIn = async (values: readonly string[], sqls: readonly ((list: string) => string)[]) =>
        (
            await reader.queryAll(
                inBatches(values).flatMap(batch =>
                    sqls.map(sql => ({ sql: sql(inPlaceholders(batch)), params: batch }))
                )
            )
        ).flat();
    const candidates = await queryIn(sessionIds, [
        ...sources.map(
            table => (list: string) =>
                `SELECT DISTINCT blob_id AS id FROM ${table} WHERE blob_id IS NOT NULL AND session_id IN (${list})`
        ),
        ...(labelled ? [(list: string) => `SELECT id FROM blob_v2 WHERE session_id IN (${list})`] : []),
    ]);
    const candidateIds = [...new Set(candidates.map(row => textOf(row.id)))];
    const deleted = new Set(sessionIds);
    const uses = await queryIn(
        candidateIds,
        sources.map(
            table => (list: string) =>
                `SELECT DISTINCT blob_id AS id, session_id FROM ${table} WHERE blob_id IN (${list})`
        )
    );
    const usedElsewhere = new Set(uses.filter(row => !deleted.has(textOf(row.session_id))).map(row => textOf(row.id)));
    const removable = new Set(candidateIds.filter(id => !usedElsewhere.has(id)));
    const file = blobFileColumn(columnsOf);
    const removed = await queryIn(
        [...removable],
        [list => `SELECT ${file} AS file FROM blob_v2 WHERE id IN (${list})`]
    );
    const files = [...new Set(removed.map(row => textOf(row.file)))];
    const sharing = await queryIn(files, [
        list => `SELECT id, ${file} AS file FROM blob_v2 WHERE ${file} IN (${list})`,
    ]);
    const shared = new Set(sharing.filter(row => !removable.has(textOf(row.id))).map(row => textOf(row.file)));
    return {
        statements: [
            ...sources.flatMap(table => deleteIn(table, 'session_id', sessionIds)),
            ...deleteIn('blob_v2', 'id', [...removable]),
        ],
        blobFiles: files.filter(name => !shared.has(name)),
    };
}

/** blob_v2 の行のファイル名を持つ列。内容のハッシュの列が無い版では ID がファイル名になる。 */
function blobFileColumn(columnsOf: TableColumns): 'hash' | 'id' {
    return hasColumns(columnsOf, 'blob_v2', ['hash']) ? 'hash' : 'id';
}

/**
 * 指示の内容（instruction_blob）のうち、残るセッションのどれも使わない行を消す文を作る。
 * 使われているかを調べる表のどれかが無ければ、何も消さない。
 */
async function planInstructions(
    reader: SqlReader,
    columnsOf: TableColumns,
    sessionIds: readonly string[]
): Promise<SqlStatement[]> {
    if (
        sessionIds.length === 0 ||
        !hasColumns(columnsOf, 'instruction_blob', ['hash']) ||
        !INSTRUCTION_REFERENCES.every(({ table, columns }) => hasColumns(columnsOf, table, columns))
    ) {
        return [];
    }
    const [contents, ...references] = await reader.queryAll([
        { sql: 'SELECT hash FROM instruction_blob' },
        ...INSTRUCTION_REFERENCES.map(({ sql }) => ({ sql })),
    ]);
    const deleted = new Set(sessionIds);
    const used = new Set(
        references
            .flat()
            .filter(row => !deleted.has(textOf(row.session_id)))
            .flatMap(row => textOf(row.text).match(/[0-9a-f]{64}/g) ?? [])
    );
    const unused = contents.map(row => textOf(row.hash)).filter(hash => INSTRUCTION_HASH.test(hash) && !used.has(hash));
    return deleteIn('instruction_blob', 'hash', unused);
}

/**
 * セッションの行を消しても残る行（添付と生成物、成果物、自動実行、プラグインの記録、通知の設定、指示の内容）を消す文と、その後で
 * 片付けるファイルを求める。セッションの行自体は消さない。columnsOf には REMAIN_TABLES の列を渡し、無い表は飛ばす。
 */
export async function planSessionRemains(
    reader: SqlReader,
    columnsOf: TableColumns,
    targets: RemainTargets
): Promise<{ statements: SqlStatement[]; files: RemainFiles }> {
    const { sessionIds } = targets;
    const artifactIds = targets.artifacts.map(row => row.id);
    const automationIds = targets.automations.map(row => row.id);
    const files = { sessionIds, artifactIds, blobFiles: [] as string[] };
    if (sessionIds.length + artifactIds.length + automationIds.length === 0) return { statements: [], files };
    const blobs = await planBlobs(reader, columnsOf, sessionIds);
    const statements = [
        ...blobs.statements,
        ...(hasColumns(columnsOf, 'artifact', ['id']) ? deleteIn('artifact', 'id', artifactIds) : []),
        ...(hasColumns(columnsOf, 'automation', ['id']) ? deleteIn('automation', 'id', automationIds) : []),
        ...(await planKeyValues(reader, columnsOf, targets)),
        ...(await planInstructions(reader, columnsOf, sessionIds)),
    ];
    return { statements, files: { ...files, blobFiles: blobs.blobFiles } };
}

/** 名前が成果物のフォルダーか、その書き込みの途中で残る作業用のフォルダー（.staging-*、.backup-*）か。 */
export function isArtifactFolder(name: string, artifactIds: ReadonlySet<string>): boolean {
    return artifactIds.has(name.replace(/\.(?:staging|backup)-[^.]*$/, ''));
}

/** names のうち、同じフォルダーのほかのデータベースも使っていないものを返す。読めないデータベースがあれば例外を投げる。 */
async function unusedBlobFiles(
    { probe, store, dbPath }: OpenCodeDatabase,
    names: readonly string[]
): Promise<string[]> {
    const used = new Set<string>();
    if (names.length > 0) {
        for (const other of await listOpenCodeDatabases(probe)) {
            if (other.path === dbPath) continue;
            const rows = await store.read(other.path, async reader => {
                const columnsOf = await readTableColumns(reader, ['blob_v2']);
                if (!hasColumns(columnsOf, 'blob_v2', ['id'])) return [];
                const file = blobFileColumn(columnsOf);
                return reader.queryAll(
                    inBatches(names).map(batch => ({
                        sql: `SELECT DISTINCT ${file} AS file FROM blob_v2 WHERE ${file} IN (${inPlaceholders(batch)})`,
                        params: batch,
                    }))
                );
            });
            for (const row of rows.flat()) used.add(textOf(row.file));
        }
    }
    return names.filter(name => !used.has(name));
}

/** フォルダーの直下にある、名前が matches を満たすものを削除の対象にする。 */
async function targetsIn(
    probe: CleanupProbe,
    dir: string,
    matches: (name: string) => boolean
): Promise<RemoveTarget[]> {
    return (await probe.list(dir, matches)).map(({ path, type }) => ({ path, type: type === 'other' ? 'link' : type }));
}

/**
 * 行を消した後に残るファイルを消し、消せずに残ったパスを返す。成果物のフォルダー、blobs のファイル、一時フォルダの生成した
 * 画像と動画が対象。blobs のファイルは、ほかのデータベースが使っていないことを確かめられないときは残す。
 */
export async function removeRemainFiles(database: OpenCodeDatabase, files: RemainFiles): Promise<string[]> {
    const { probe } = database;
    const data = await homePath(probe, OPENCODE_DATA_REL);
    const targets: RemoveTarget[] = [];
    const left: string[] = [];
    if (files.artifactIds.length > 0) {
        const ids = new Set(files.artifactIds);
        targets.push(...(await targetsIn(probe, probe.join(data, 'artifacts'), name => isArtifactFolder(name, ids))));
    }
    const blobFiles = files.blobFiles.filter(isSafePathSegment);
    const blobPath = (name: string) => probe.join(data, 'blobs', name);
    try {
        const unused = await unusedBlobFiles(database, blobFiles);
        targets.push(...unused.map(name => ({ path: blobPath(name), type: 'file' as const })));
    } catch (error) {
        console.error('Failed to check the other OpenCode databases for shared blobs:', error);
        left.push(...blobFiles.map(blobPath));
    }
    if (files.sessionIds.length > 0) {
        const ids = new Set(files.sessionIds);
        for (const temp of await probe.tempDirs()) {
            for (const media of GENERATED_MEDIA_DIRS) {
                targets.push(...(await targetsIn(probe, probe.join(temp, 'opencode', media), name => ids.has(name))));
            }
        }
    }
    return [...left, ...(await probe.removeReporting(targets)).flat()];
}

/** データベースのセッションの親子関係。データベースが無いか、読めなければ空。 */
export async function readSessionParents(
    env: AgentEnvironment,
    detector: WslDetector
): Promise<{ id: string; parentId: string | null }[]> {
    try {
        const database = await findOpenCodeDatabase(env, detector);
        if (!database || (await database.store.availability()).kind !== 'available') return [];
        return await database.store.read(database.dbPath, async reader => {
            const columnsOf = await readTableColumns(reader, ['session_v2']);
            if (!hasColumns(columnsOf, 'session_v2', ['id', 'parent_id'])) return [];
            const [rows] = await reader.queryAll([
                { sql: 'SELECT id, parent_id FROM session_v2 WHERE parent_id IS NOT NULL' },
            ]);
            return rows.map(row => ({ id: textOf(row.id), parentId: textOf(row.parent_id) }));
        });
    } catch (error) {
        console.error(`Failed to read the OpenCode session tree (${JSON.stringify(env)}):`, error);
        return [];
    }
}

/** sessionIds のうち、セッションの行が残っていないものを返す。 */
async function withoutStoredSessions(
    reader: SqlReader,
    columnsOf: TableColumns,
    sessionIds: readonly string[]
): Promise<string[]> {
    if (!hasColumns(columnsOf, 'session_v2', ['id'])) return [...sessionIds];
    const rows = await reader.queryAll(
        inBatches(sessionIds).map(batch => ({
            sql: `SELECT id FROM session_v2 WHERE id IN (${inPlaceholders(batch)})`,
            params: batch,
        }))
    );
    const stored = new Set(rows.flat().map(row => textOf(row.id)));
    return sessionIds.filter(id => !stored.has(id));
}

/**
 * 消したセッションとその子孫について、残っている行とファイルを消す。行が残っているセッションは対象にしない。
 * parents は消す前の親子関係。
 * すべて消せたかを返し、消せずに残ったパスを failedPaths に追加する。
 * distro の sqlite3 を使えないときは行に触れず、一時フォルダのファイルだけを消す。
 */
export async function removeSessionRemains(
    env: AgentEnvironment,
    detector: WslDetector,
    roots: readonly string[],
    parents: Iterable<{ id: string; parentId: string | null }>,
    failedPaths: string[]
): Promise<boolean> {
    const family = withDescendants(childrenByParent(parents), roots);
    try {
        const database = await findOpenCodeDatabase(env, detector);
        if (!database) return true;
        let files: RemainFiles = { sessionIds: family, artifactIds: [], blobFiles: [] };
        const availability = await database.store.availability();
        if (availability.kind === 'available') {
            files = await database.store.write(
                database.dbPath,
                async reader => {
                    const columnsOf = await readTableColumns(reader, ['session_v2', ...REMAIN_TABLES]);
                    const sessionIds = await withoutStoredSessions(reader, columnsOf, family);
                    const deleted = new Set(sessionIds);
                    const createdHere = (row: OwnedRow) => row.sessionId !== null && deleted.has(row.sessionId);
                    const { artifacts, automations } = await readOwnedRows(reader, columnsOf);
                    const plan = await planSessionRemains(reader, columnsOf, {
                        sessionIds,
                        artifacts: artifacts.filter(createdHere),
                        automations: automations.filter(createdHere),
                    });
                    return { statements: plan.statements, result: plan.files };
                },
                { lock: 'before-plan', busyTimeoutMs: BUSY_TIMEOUT_MS }
            );
        } else {
            console.error(`Records of the deleted OpenCode sessions remain: sqlite3 is ${availability.kind}`);
        }
        const left = await removeRemainFiles(database, files);
        if (left.length > 0) console.error('Failed to remove files of the deleted OpenCode sessions:', left);
        failedPaths.push(...left);
        return left.length === 0;
    } catch (error) {
        console.error(`Failed to remove what the deleted OpenCode sessions left (${JSON.stringify(env)}):`, error);
        return false;
    }
}
