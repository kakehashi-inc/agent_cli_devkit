import {
    inBatches,
    inPlaceholders,
    readTableColumns,
    type SqlStatement,
    type SqliteStore,
} from '../common/sqlite/sqliteStore';

// CLI の DB のファイル名（~/.codex と、CODEX_SQLITE_HOME の置き場所の ~/.codex/sqlite に同じ名前で置かれる）。
const STATE_DB = 'state_5.sqlite';
const THREAD_HISTORY_DB = 'thread_history_1.sqlite';
const LOGS_DB = 'logs_2.sqlite';
const QUEUE_DB = 'queue_1.sqlite';
const MEMORIES_DB = 'memories_1.sqlite';
const MEMORIES_V2_DB = 'memories_v2_1.sqlite';
const GOALS_DB = 'goals_1.sqlite';
const TURN_METADATA_DB = 'turn_metadata_1.sqlite';
// エージェント同士の掲示板の DB。message_board_<名前>_1.sqlite は用途ごとに名前が付く。
const MESSAGE_BOARD_DB = /^(?:agent_message_board|message_board_[a-z0-9_-]+)_1\.sqlite$/;
// セッションに含まれる画像の DB（~/.codex/rollout-images に置かれる）。
const ROLLOUT_IMAGES_DB = 'images_1.sqlite';
// CLI の DB のファイル名。数字は表の構成の版。
const CLI_DB =
    /^(?:state|thread_history|logs|queue|memories|memories_v2|goals|turn_metadata|agent_message_board|message_board_[a-z0-9_-]+)_\d+\.sqlite$/;
// 秒で保存された日時とミリ秒で保存された日時の境（2020-01-01 のミリ秒）。
const MILLIS_THRESHOLD = 1_577_836_800_000;
const JOB_KIND_MEMORY_STAGE1 = 'memory_stage1';
const THREADS_TABLE = 'threads';
const SPAWN_EDGES_TABLE = 'thread_spawn_edges';

/** ID で行を消す表 1 つ。ids は ID と照合する列で、columns のうち存在する列ごとに消す。 */
interface TableDelete {
    table: string;
    columns: string[];
    // 追加の条件（列と値）。列が無ければこの表を飛ばす。
    where?: { column: string; value: string };
}

/** DB 1 つと、その DB から行を消す表（消す順）。 */
interface DbDeleteSpec {
    file: string;
    tables: TableDelete[];
}

/** 行を消す DB の絶対パスと、その DB から行を消す表（消す順）。 */
export interface DbDeleteTarget {
    path: string;
    tables: TableDelete[];
}

const byThreadId = (table: string): TableDelete => ({ table, columns: ['thread_id'] });
const memoryTables: TableDelete[] = [
    byThreadId('stage1_outputs'),
    { table: 'jobs', columns: ['job_key'], where: { column: 'kind', value: JOB_KIND_MEMORY_STAGE1 } },
];

/** thread_history_1 と turn_metadata_1 の行（ロールアウト ID でも記録されている）。 */
export const THREAD_HISTORY_DELETES: DbDeleteSpec[] = [
    {
        file: THREAD_HISTORY_DB,
        tables: [
            byThreadId('thread_items'),
            byThreadId('thread_realtime_items'),
            byThreadId('thread_turns'),
            byThreadId('thread_history_projection_state'),
        ],
    },
    // facts の行は外部キーの CASCADE で消える。
    { file: TURN_METADATA_DB, tables: [{ table: 'turns', columns: ['rollout'] }] },
];

/** threads の行の前に消す、スレッド単位の行。 */
export const THREAD_DATA_DELETES: DbDeleteSpec[] = [
    { file: LOGS_DB, tables: [byThreadId('logs')] },
    // queued_items の行を消すトリガーが queued_thread_revisions に行を足すので、この順に消す。
    { file: QUEUE_DB, tables: [byThreadId('queued_items'), byThreadId('queued_thread_revisions')] },
    { file: MEMORIES_DB, tables: memoryTables },
    { file: MEMORIES_V2_DB, tables: memoryTables },
    { file: GOALS_DB, tables: [byThreadId('thread_goals')] },
];

/** 掲示板の DB の行。board は掲示板を持つ最初のスレッドの ID。 */
export const MESSAGE_BOARD_TABLES: TableDelete[] = [
    'subscriptions',
    'subscription_opt_outs',
    'posts',
    'channels',
    'board_templates',
].map(table => ({ table, columns: ['board'] }));

/** 画像の DB の行。どのスレッドも使わなくなった画像の本体は、DB のトリガーが消す。 */
export const ROLLOUT_IMAGES_DELETES: DbDeleteSpec[] = [
    { file: ROLLOUT_IMAGES_DB, tables: [byThreadId('image_owners')] },
];

/** state_5 の行。threads の行を最後に消す（子の表の一部は外部キーの CASCADE で消える）。 */
export const THREAD_STATE_DELETES: DbDeleteSpec[] = [
    {
        file: STATE_DB,
        tables: [
            { table: 'session_model_ids', columns: ['session_id'] },
            byThreadId('thread_dynamic_tools'),
            { table: SPAWN_EDGES_TABLE, columns: ['parent_thread_id', 'child_thread_id'] },
            byThreadId('thread_read_receipts'),
            { table: THREADS_TABLE, columns: ['id'] },
        ],
    },
];

/** threads の 1 行のうち、この機能が使う値。 */
export interface StateThreadRow {
    id: string;
    cwd: string;
    // 最終更新日時（エポックミリ秒。不明なら 0）
    updatedMs: number;
    attachedParentId: string | null;
    // スレッドの種類（通常のセッションやサイドチャットなど）
    threadSource: string | null;
}

/** 親のスレッドと、そこから作られたスレッド。 */
export interface ThreadLink {
    parent: string;
    child: string;
}

/** DB 1 つの threads と、サブエージェントの親子関係の読み取り結果。 */
export type StateThreadsRead =
    | { kind: 'absent' }
    | { kind: 'rows'; rows: StateThreadRow[]; spawned: ThreadLink[] }
    // threads に id か cwd が無い
    | { kind: 'unusable' };

/** DB ごとの行の削除の失敗。 */
export interface DbDeleteFailure {
    path: string;
    error: unknown;
}

/** セッションの行を持つ CLI の DB のファイル名の一覧。 */
export const CODEX_DB_FILES: readonly string[] = [
    STATE_DB,
    THREAD_HISTORY_DB,
    LOGS_DB,
    QUEUE_DB,
    MEMORIES_DB,
    MEMORIES_V2_DB,
    GOALS_DB,
    TURN_METADATA_DB,
];

/** 名前が CLI の DB か（画像の DB は含まない）。 */
export const isCodexDatabaseName = (name: string): boolean => CLI_DB.test(name);

/** 名前がエージェント同士の掲示板の DB か。 */
export const isMessageBoardName = (name: string): boolean => MESSAGE_BOARD_DB.test(name);

/** 秒かミリ秒で保存された日時をエポックミリ秒にする。 */
function toEpochMs(value: unknown): number {
    const number = typeof value === 'bigint' ? Number(value) : typeof value === 'number' ? value : 0;
    if (!Number.isFinite(number) || number <= 0) return 0;
    return number < MILLIS_THRESHOLD ? number * 1000 : number;
}

/** 空でない文字列ならそのまま、それ以外は null。 */
function textOrNull(value: unknown): string | null {
    return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * <dbDir>/state_5.sqlite の threads と thread_spawn_edges を読む。-wal にしかない行も読め、元のファイルは変更しない。
 * 通常ファイルが無ければ absent。開けない・読めない場合は例外を投げる。
 */
export async function readStateThreads(store: SqliteStore, dbDir: string): Promise<StateThreadsRead> {
    const source = store.join(dbDir, STATE_DB);
    if (!(await store.existingDatabaseFiles([source])).has(source)) return { kind: 'absent' };
    return store.read(source, async reader => {
        const columnsOf = await readTableColumns(reader, [THREADS_TABLE, SPAWN_EDGES_TABLE]);
        const columns = columnsOf.get(THREADS_TABLE) as Set<string>;
        const edgeColumns = columnsOf.get(SPAWN_EDGES_TABLE) as Set<string>;
        if (columns.size === 0) return { kind: 'absent' };
        if (!columns.has('id') || !columns.has('cwd')) return { kind: 'unusable' };
        const timeColumn = ['updated_at_ms', 'updated_at'].find(column => columns.has(column));
        const columnOr = (name: string, fallback: string) => (columns.has(name) ? name : fallback);
        const [selected, edges = []] = await reader.queryAll([
            {
                sql:
                    `SELECT id, cwd, ${timeColumn ?? '0'} AS updated, ${columnOr('attached_thread_parent_id', 'NULL')} AS parent, ` +
                    `${columnOr('thread_source', 'NULL')} AS source FROM ${THREADS_TABLE}`,
            },
            ...(edgeColumns.has('parent_thread_id') && edgeColumns.has('child_thread_id')
                ? [{ sql: `SELECT parent_thread_id AS parent, child_thread_id AS child FROM ${SPAWN_EDGES_TABLE}` }]
                : []),
        ]);
        const rows: StateThreadRow[] = [];
        for (const row of selected) {
            if (typeof row.id !== 'string' || typeof row.cwd !== 'string') continue;
            rows.push({
                id: row.id,
                cwd: row.cwd,
                updatedMs: toEpochMs(row.updated),
                attachedParentId: textOrNull(row.parent),
                threadSource: textOrNull(row.source),
            });
        }
        const spawned: ThreadLink[] = [];
        for (const edge of edges) {
            const [parent, child] = [textOrNull(edge.parent), textOrNull(edge.child)];
            if (parent && child) spawned.push({ parent, child });
        }
        return { kind: 'rows', rows, spawned };
    });
}

/** 存在する表と列について、ids の行を消す文を作る。 */
function deleteStatements(
    tables: readonly TableDelete[],
    columnsOf: ReadonlyMap<string, ReadonlySet<string>>,
    ids: readonly string[]
): SqlStatement[] {
    const statements: SqlStatement[] = [];
    for (const { table, columns, where } of tables) {
        const existing = columnsOf.get(table) as ReadonlySet<string>;
        if (where && !existing.has(where.column)) continue;
        for (const column of columns) {
            if (!existing.has(column)) continue;
            const condition = where ? `"${where.column}" = ? AND ` : '';
            for (const batch of inBatches(ids)) {
                statements.push({
                    sql: `DELETE FROM "${table}" WHERE ${condition}"${column}" IN (${inPlaceholders(batch)})`,
                    params: [...(where ? [where.value] : []), ...batch],
                });
            }
        }
    }
    return statements;
}

/** 各 DB フォルダの各 DB を、行を消す対象にする。 */
export function deleteTargetsIn(
    store: SqliteStore,
    dbDirs: readonly string[],
    specs: readonly DbDeleteSpec[]
): DbDeleteTarget[] {
    return dbDirs.flatMap(dbDir => specs.map(({ file, tables }) => ({ path: store.join(dbDir, file), tables })));
}

/**
 * 各 DB から ids の行を、DB ごとのトランザクションで消す。外部キーを有効にして実ファイルを開くので、
 * ほかの接続が書き込み中なら待たずに失敗する。表と列のうち存在するものだけを扱い、通常ファイルでない DB は飛ばし、
 * 消す表が無い DB はロックを取らない。失敗した DB を返す（失敗しても残りの DB は処理する）。
 */
export async function deleteThreadRows(
    store: SqliteStore,
    targets: readonly DbDeleteTarget[],
    ids: readonly string[]
): Promise<DbDeleteFailure[]> {
    const failures: DbDeleteFailure[] = [];
    if (ids.length === 0) return failures;
    let existing: Set<string>;
    try {
        existing = await store.existingDatabaseFiles(targets.map(target => target.path));
    } catch (error) {
        return targets.map(({ path }) => ({ path, error }));
    }
    for (const { path, tables } of targets) {
        if (!existing.has(path)) continue;
        try {
            await store.write(
                path,
                async reader => {
                    const columnsOf = await readTableColumns(
                        reader,
                        tables.map(({ table }) => table)
                    );
                    return { statements: deleteStatements(tables, columnsOf, ids), result: undefined };
                },
                { lock: 'after-plan' }
            );
        } catch (error) {
            failures.push({ path, error });
        }
    }
    return failures;
}
