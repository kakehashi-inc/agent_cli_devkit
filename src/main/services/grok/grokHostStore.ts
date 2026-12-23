import { GROK_DIR } from '../../../shared/agents/grok/constants';
import type { CleanupProbe, ProbeEntry } from '../common/cleanup/CleanupProbe';
import { homePath } from '../common/cleanup/resolvedCleanup';
import type { CompactionDatabase } from '../common/sqlite/databaseCompaction';
import {
    inBatches,
    inPlaceholders,
    readTableColumns,
    type SqlReader,
    type SqlStatement,
} from '../common/sqlite/sqliteStore';
import { withBom } from '../common/fs/atomicFile';
import type { HomeFs } from '../common/wsl/HomeFs';
import type { GrokCleanupContext } from './grokCleanupRows';
import {
    GROK_DAEMON_KEY_PREFIX,
    grokDaemonKeySessionIds,
    grokSessionIdOfName,
    isGrokSessionId,
    parseGrokWorkspacePath,
    removeGrokWorkspacePaths,
} from './grokHostFormat';
import { isGrokAbsolutePath } from './grokProjectPaths';

// セッションの保存先の場所（~/.grok からの相対）。サンドボックスのプロファイルごとの保存先は DAEMON_RUN_DIR の直下にある。
const HOST_DIR = 'agent-host';
const DAEMON_RUN_DIR = 'daemon/run';
const SESSIONS_DIR = 'sessions';

// 保存先の直下の、セッションのフォルダーとプロジェクトのフォルダーを置く場所。
const HOST_SESSIONS = 'sessions';
const HOST_PROJECTS = 'projects';
const META_FILE = 'meta.json';
const META_MAX_BYTES = 256 * 1024;
// 作業フォルダーの無いセッションのプロジェクトのフォルダーの名前の先頭。続けてセッションの ID が付く。
const UNROOTED_PREFIX = 'unrooted-';
// セッションの ID を名前に持つファイル・フォルダーを置く場所。セッションのフォルダーが無くても、名前だけでセッションのものと分かる。
const SESSION_NAMED_DIRS = new Set([
    'sessions',
    'last-heads',
    'session-leases',
    'session-writers',
    'deleted-sessions',
    'rehydrate-locks',
    'web-fetch',
]);
const PROJECT_SESSION_NAMED_DIRS = new Set(['agent-transcripts', 'agent-notes', 'execute-runs', 'execute-tasks']);

// 保存先のデータベースと、セッションの ID を持つ表。
const DATA_DB = 'data.sqlite';
const DATA_TABLES = ['ItemTable', 'cursorDiskKV'];
const DRAFTS_DB = 'grok-feedback-drafts.sqlite';
const DRAFTS_TABLE = 'feedback_drafts';
// 検索の索引のデータベース（ホスト名などが付くことがある）と、セッションごとの行を持つ表。
const SEARCH_DB = /^session_search.*\.sqlite$/;
const SEARCH_TABLE = 'session_docs';
const WORKTREES_DB = 'worktrees.db';
// セッションのデータベースのキーの範囲の終わり（':' の次の文字）。
const DAEMON_KEY_END = `${GROK_DAEMON_KEY_PREFIX.slice(0, -1)};`;
const EXEC_CONFIG_PREFIX = `${GROK_DAEMON_KEY_PREFIX}execConfig:`;
// 書き込みで、ほかの接続のロックの解放を待つ時間。
const DB_BUSY_TIMEOUT_MS = 5_000;

// リモート操作の対象として覚えたワークスペースのパスのファイル。
const WORKSPACE_LIST_FILES = ['remote-control-workspaces.json', 'remote-control-workspace-stable-paths.json'];
// 書き込みの直前に内容が変わった場合に読み直す回数。
const WRITE_ATTEMPTS = 2;

/** セッションの保存先 1 つ。rel は ~/.grok からの相対パス。 */
export interface GrokHostRoot {
    rel: string;
    path: string;
}

/** 保存先にあるセッション 1 つ。 */
export interface GrokHostSession {
    id: string;
    // ワークスペースのパスの綴り（特定できなければ null）
    spelling: string | null;
    // セッションのフォルダーがあるか（無ければ付随するものだけが残っている）
    hasBody: boolean;
    // プロジェクトのフォルダーの外にある、セッションだけのファイル・フォルダー
    entries: ProbeEntry[];
}

/** 保存先のプロジェクトのフォルダー 1 つ。 */
export interface GrokHostProject {
    entry: ProbeEntry;
    // セッションの ID と、フォルダーの中のそのセッションだけのファイル・フォルダー
    sessions: Map<string, ProbeEntry[]>;
}

export interface GrokHostData {
    roots: GrokHostRoot[];
    sessions: Map<string, GrokHostSession>;
    projects: GrokHostProject[];
}

/** セッションの保存先を一覧する。リンクの保存先は含めない。 */
export async function listGrokHostRoots(probe: CleanupProbe): Promise<GrokHostRoot[]> {
    const [host, runs] = await Promise.all([
        probe.listNested(await homePath(probe, `${GROK_DIR}/${HOST_DIR}`), 0),
        probe.listNested(await homePath(probe, `${GROK_DIR}/${DAEMON_RUN_DIR}`), 1),
    ]);
    return [
        ...host.map(entry => ({ ...entry, rel: HOST_DIR })),
        ...runs.map(entry => ({ ...entry, rel: `${DAEMON_RUN_DIR}/${entry.rel}` })),
    ]
        .filter(entry => entry.type === 'dir')
        .map(({ rel, path }) => ({ rel, path }));
}

/** セッションの保存先の直下にある、name のフォルダーの絶対パス。 */
export async function grokHostDirs(probe: CleanupProbe, name: string): Promise<string[]> {
    return (await listGrokHostRoots(probe)).map(root => probe.join(root.path, name));
}

/** 検索の索引のデータベースの絶対パス。 */
async function searchDatabases(probe: CleanupProbe): Promise<string[]> {
    const listed = await probe.listNested(await homePath(probe, `${GROK_DIR}/${SESSIONS_DIR}`), 1);
    return listed.filter(entry => entry.type === 'file' && SEARCH_DB.test(entry.rel)).map(entry => entry.path);
}

/** 空き領域を回収する対象になり得るデータベース。名前は ~/.grok からの相対パス。 */
export async function listGrokDatabases(probe: CleanupProbe): Promise<CompactionDatabase[]> {
    const [roots, searches] = await Promise.all([listGrokHostRoots(probe), searchDatabases(probe)]);
    return [
        ...roots.flatMap(root =>
            [DATA_DB, DRAFTS_DB].map(name => ({ name: `${root.rel}/${name}`, path: probe.join(root.path, name) }))
        ),
        ...searches.map(path => ({ name: `${SESSIONS_DIR}/${path.split(/[\\/]/).pop() ?? ''}`, path })),
        { name: WORKTREES_DB, path: await homePath(probe, `${GROK_DIR}/${WORKTREES_DB}`) },
    ];
}

/** セッションの行を持つデータベースがあるか。 */
export async function hasGrokSessionDatabase({ probe, store }: GrokCleanupContext): Promise<boolean> {
    const paths = (await listGrokDatabases(probe)).filter(({ name }) => name !== WORKTREES_DB).map(({ path }) => path);
    return (await store.existingDatabaseFiles(paths)).size > 0;
}

/** 名前がセッションの ID を表していれば返す。named は、セッションのフォルダーが無くても ID とみなす場所か。 */
function sessionIdOf(name: string, named: boolean, known: ReadonlySet<string>): string | null {
    const id = grokSessionIdOfName(name);
    if (id !== null) return named || known.has(id) ? id : null;
    if (known.has(name)) return name;
    const stem = name.replace(/\.[^.]*$/, '');
    return known.has(stem) ? stem : null;
}

/** セッションのフォルダーと、名前にセッションの ID を持つものを集める。 */
async function collectSessions(
    probe: CleanupProbe,
    roots: readonly GrokHostRoot[],
    sessionOf: (id: string) => GrokHostSession
): Promise<ReadonlySet<string>> {
    const kinds = (await Promise.all(roots.map(root => probe.listNested(root.path, 1))))
        .flat()
        .filter(entry => entry.type === 'dir' && entry.rel !== HOST_PROJECTS);
    const listed = await probe.listEach(kinds.map(kind => kind.path));
    const contents = kinds.map((kind, i) => ({ kind: kind.rel, entries: listed[i] ?? [] }));
    const known = new Set<string>();
    for (const { kind, entries } of contents) {
        for (const { name, type } of entries) {
            const id = SESSION_NAMED_DIRS.has(kind) ? grokSessionIdOfName(name) : null;
            if (id !== null) known.add(id);
            else if (kind === HOST_SESSIONS && type === 'dir' && !name.startsWith('.')) known.add(name);
        }
    }
    const metas: { session: GrokHostSession; path: string }[] = [];
    for (const { kind, entries } of contents) {
        for (const entry of entries) {
            const id = sessionIdOf(entry.name, SESSION_NAMED_DIRS.has(kind), known);
            if (id === null) continue;
            const session = sessionOf(id);
            session.entries.push(entry);
            if (kind === HOST_SESSIONS && entry.type === 'dir' && entry.name === id) {
                session.hasBody = true;
                metas.push({ session, path: probe.join(entry.path, META_FILE) });
            }
        }
    }
    const heads = await probe.readHeads(
        metas.map(meta => meta.path),
        META_MAX_BYTES
    );
    metas.forEach(({ session }, i) => {
        const head = heads[i];
        if (head) session.spelling ??= parseGrokWorkspacePath(probe.os, head.toString('utf8'));
    });
    return known;
}

/** プロジェクトのフォルダーと、その中のセッションごとのものを集める。作業フォルダーの無いセッションのフォルダーはセッションに含める。 */
async function collectProjects(
    probe: CleanupProbe,
    roots: readonly GrokHostRoot[],
    known: ReadonlySet<string>,
    sessionOf: (id: string) => GrokHostSession
): Promise<GrokHostProject[]> {
    const parents = roots.map(root => probe.join(root.path, HOST_PROJECTS));
    const [listed, nested] = await Promise.all([
        probe.listEach(parents),
        Promise.all(parents.map(parent => probe.listNested(parent, 2))),
    ]);
    const projects = new Map<string, GrokHostProject>();
    listed.forEach((entries, i) => {
        for (const entry of entries ?? []) {
            if (entry.type !== 'dir') continue;
            if (entry.name.startsWith(UNROOTED_PREFIX)) {
                sessionOf(entry.name.slice(UNROOTED_PREFIX.length)).entries.push(entry);
            } else {
                projects.set(`${i}/${entry.name}`, { entry, sessions: new Map() });
            }
        }
    });
    const kinds = nested.flatMap((entries, i) =>
        entries.flatMap(entry => {
            const [folder, kind] = entry.rel.split('/');
            const project = projects.get(`${i}/${folder}`);
            return entry.type === 'dir' && project ? [{ project, kind, path: entry.path }] : [];
        })
    );
    const contents = await probe.listEach(kinds.map(({ path }) => path));
    kinds.forEach(({ project, kind }, i) => {
        for (const entry of contents[i] ?? []) {
            const id = sessionIdOf(entry.name, PROJECT_SESSION_NAMED_DIRS.has(kind), known);
            if (id === null) continue;
            sessionOf(id);
            project.sessions.set(id, [...(project.sessions.get(id) ?? []), entry]);
        }
    });
    return [...projects.values()];
}

/** データベースを読む。読めなければログを残して null。 */
async function readSafely<T>(
    { store, env }: GrokCleanupContext,
    path: string,
    work: (reader: SqlReader) => Promise<T>
): Promise<T | null> {
    try {
        return await store.read(path, work);
    } catch (error) {
        console.error(`Failed to read the Grok database ${path} (${JSON.stringify(env)}):`, error);
        return null;
    }
}

/** データベースに残っているセッションの ID と、分かればワークスペースのパスを読む。 */
async function readDatabaseSessions(
    context: GrokCleanupContext,
    roots: readonly GrokHostRoot[]
): Promise<{ id: string; spelling: string | null }[]> {
    const { probe, store } = context;
    if ((await store.availability()).kind !== 'available') return [];
    const dataPaths = roots.map(root => probe.join(root.path, DATA_DB));
    const draftPaths = roots.map(root => probe.join(root.path, DRAFTS_DB));
    const searchPaths = await searchDatabases(probe);
    const existing = await store.existingDatabaseFiles([...dataPaths, ...draftPaths, ...searchPaths]);
    const found: { id: string; spelling: string | null }[] = [];

    for (const path of dataPaths.filter(item => existing.has(item))) {
        const rows = await readSafely(context, path, async reader => {
            const columns = await readTableColumns(reader, DATA_TABLES);
            const tables = DATA_TABLES.filter(table => columns.get(table)?.has('key'));
            const results = await reader.queryAll(
                tables.map(table => ({
                    sql: `SELECT key, CASE WHEN substr(key, 1, ${EXEC_CONFIG_PREFIX.length}) = ? THEN CAST(value AS TEXT) END AS config FROM ${table} WHERE key >= ? AND key < ?`,
                    params: [EXEC_CONFIG_PREFIX, GROK_DAEMON_KEY_PREFIX, DAEMON_KEY_END],
                }))
            );
            return results.flat();
        });
        for (const row of rows ?? []) {
            const [id] = grokDaemonKeySessionIds(String(row.key));
            if (id === undefined) continue;
            const spelling = typeof row.config === 'string' ? parseGrokWorkspacePath(probe.os, row.config) : null;
            found.push({ id, spelling });
        }
    }
    for (const path of draftPaths.filter(item => existing.has(item))) {
        const rows = await readSafely(context, path, async reader => {
            const columns = (await readTableColumns(reader, [DRAFTS_TABLE])).get(DRAFTS_TABLE);
            if (!columns?.has('session_id')) return [];
            return (await reader.queryAll([{ sql: `SELECT DISTINCT session_id FROM ${DRAFTS_TABLE}` }]))[0];
        });
        for (const row of rows ?? []) found.push({ id: String(row.session_id), spelling: null });
    }
    for (const path of searchPaths.filter(item => existing.has(item))) {
        for (const { id, cwd } of (await readSafely(context, path, readSearchRows)) ?? []) {
            found.push({ id, spelling: isGrokAbsolutePath(probe.os, cwd) ? cwd : null });
        }
    }
    return found.filter(({ id }) => isGrokSessionId(id));
}

/** 検索の索引のセッションの ID とパスを読む。表の形が違えば空。 */
async function readSearchRows(reader: SqlReader): Promise<{ id: string; cwd: string }[]> {
    const columns = (await readTableColumns(reader, [SEARCH_TABLE])).get(SEARCH_TABLE);
    if (!columns?.has('session_id')) return [];
    const cwd = columns.has('cwd') ? 'cwd' : "''";
    const [rows] = await reader.queryAll([{ sql: `SELECT session_id, ${cwd} AS cwd FROM ${SEARCH_TABLE}` }]);
    return rows.map(row => ({ id: String(row.session_id), cwd: String(row.cwd ?? '') }));
}

/** セッションの保存先を読む。セッションのフォルダーが無くても、付随するものかデータベースの行が残っているセッションを含める。 */
export async function readGrokHost(context: GrokCleanupContext): Promise<GrokHostData> {
    const { probe } = context;
    const roots = await listGrokHostRoots(probe);
    const sessions = new Map<string, GrokHostSession>();
    const sessionOf = (id: string): GrokHostSession => {
        const session = sessions.get(id) ?? { id, spelling: null, hasBody: false, entries: [] };
        sessions.set(id, session);
        return session;
    };
    const known = await collectSessions(probe, roots, sessionOf);
    const projects = await collectProjects(probe, roots, known, sessionOf);
    for (const { id, spelling } of await readDatabaseSessions(context, roots)) sessionOf(id).spelling ??= spelling;
    return { roots, sessions, projects };
}

/** 消したセッションに付随する、データベースの行とワークスペースの一覧の消し方。 */
export interface GrokHostRecordRemoval {
    ids: ReadonlySet<string>;
    // セッションがすべて無くなったワークスペースのパスか
    isGonePath: (path: string) => boolean;
}

/** 値が一致する行を消す文。 */
function deleteStatements(table: string, column: string, values: readonly string[]): SqlStatement[] {
    return inBatches(values).map(batch => ({
        sql: `DELETE FROM ${table} WHERE ${column} IN (${inPlaceholders(batch)})`,
        params: batch,
    }));
}

/** セッションのデータベースから、キーが消したセッションのものの行を消す文。 */
async function planDataRemoval(reader: SqlReader, ids: ReadonlySet<string>): Promise<SqlStatement[]> {
    const columns = await readTableColumns(reader, DATA_TABLES);
    const tables = DATA_TABLES.filter(table => columns.get(table)?.has('key'));
    const results = await reader.queryAll(
        tables.map(table => ({
            sql: `SELECT key FROM ${table} WHERE key >= ? AND key < ?`,
            params: [GROK_DAEMON_KEY_PREFIX, DAEMON_KEY_END],
        }))
    );
    return tables.flatMap((table, i) => {
        const keys = results[i].map(row => String(row.key));
        return deleteStatements(
            table,
            'key',
            keys.filter(key => grokDaemonKeySessionIds(key).some(id => ids.has(id)))
        );
    });
}

/** フィードバックの下書きから、消したセッションの行を消す文。 */
async function planDraftRemoval(reader: SqlReader, ids: ReadonlySet<string>): Promise<SqlStatement[]> {
    const columns = (await readTableColumns(reader, [DRAFTS_TABLE])).get(DRAFTS_TABLE);
    return columns?.has('session_id') ? deleteStatements(DRAFTS_TABLE, 'session_id', [...ids]) : [];
}

/** 検索の索引から、消したセッションの行と、セッションがすべて無くなったパスの行を消す文。 */
async function planSearchRemoval(reader: SqlReader, removal: GrokHostRecordRemoval): Promise<SqlStatement[]> {
    const gone = (await readSearchRows(reader)).filter(
        ({ id, cwd }) => removal.ids.has(id) || (cwd.length > 0 && removal.isGonePath(cwd))
    );
    return deleteStatements(SEARCH_TABLE, 'session_id', [...new Set(gone.map(({ id }) => id))]);
}

/** ワークスペースの一覧のファイルから、セッションがすべて無くなったパスを除く。除けなければ例外を投げる。 */
async function removeWorkspacePaths(fs: HomeFs, rel: string, isGonePath: (path: string) => boolean): Promise<void> {
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
        const read = await fs.readTextStrict(rel);
        if (read.kind === 'missing') return;
        if (read.kind !== 'ok') {
            throw new Error(`Failed to read ${rel}: ${read.kind === 'error' ? read.code : read.kind}`);
        }
        const next = read.utf8Clean ? removeGrokWorkspacePaths(read.text, isGonePath) : null;
        if (next === null) return;
        const written = await fs.writeTextAtomic(rel, withBom(next, read.hadBom), { expectedRevision: read.revision });
        if (written.kind === 'ok') return;
        if (written.kind !== 'conflict') {
            throw new Error(`Failed to write ${rel}: ${written.kind === 'error' ? written.code : written.kind}`);
        }
    }
    throw new Error(`${rel} kept changing while removing workspace paths`);
}

/**
 * 消したセッションのデータベースの行と、ワークスペースの一覧のパスを消し、更新できなかったファイルのパスを返す。
 * データベースを扱えない環境では、データベースの行を残す。
 */
export async function removeGrokHostRecords(
    context: GrokCleanupContext,
    roots: readonly GrokHostRoot[],
    removal: GrokHostRecordRemoval
): Promise<string[]> {
    const { probe, store, fs, env } = context;
    const failed: string[] = [];
    if ((await store.availability()).kind === 'available') {
        const databases: { path: string; plan: (reader: SqlReader) => Promise<SqlStatement[]> }[] = [
            ...roots.flatMap(root => [
                {
                    path: probe.join(root.path, DATA_DB),
                    plan: (reader: SqlReader) => planDataRemoval(reader, removal.ids),
                },
                {
                    path: probe.join(root.path, DRAFTS_DB),
                    plan: (reader: SqlReader) => planDraftRemoval(reader, removal.ids),
                },
            ]),
            ...(await searchDatabases(probe)).map(path => ({
                path,
                plan: (reader: SqlReader) => planSearchRemoval(reader, removal),
            })),
        ];
        const existing = await store.existingDatabaseFiles(databases.map(({ path }) => path));
        for (const { path, plan } of databases.filter(database => existing.has(database.path))) {
            try {
                await store.write(path, async reader => ({ statements: await plan(reader), result: undefined }), {
                    lock: 'after-plan',
                    busyTimeoutMs: DB_BUSY_TIMEOUT_MS,
                });
            } catch (error) {
                console.error(`Failed to clean the Grok database ${path} (${JSON.stringify(env)}):`, error);
                failed.push(path);
            }
        }
    }
    for (const root of roots) {
        for (const name of WORKSPACE_LIST_FILES) {
            try {
                await removeWorkspacePaths(fs, `${GROK_DIR}/${root.rel}/${name}`, removal.isGonePath);
            } catch (error) {
                console.error(`Failed to update ${root.rel}/${name} (${JSON.stringify(env)}):`, error);
                failed.push(probe.join(root.path, name));
            }
        }
    }
    return failed;
}
