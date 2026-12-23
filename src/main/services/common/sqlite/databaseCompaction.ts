import { DATABASE_COMPACTION_CLEANUP_KEY } from '../../../../shared/agents/databaseCompaction';
import type { AgentEnvironment, CleanupSelection } from '../../../../shared/agents/types';
import type { CleanupHandler, HandledChild } from '../cleanup/handledCleanup';
import { removeHandled } from '../cleanup/handledCleanup';
import { sqliteBlockedNotice } from './sqliteNotices';
import type { SqlRow, SqlStatement, SqliteStore } from './sqliteStore';

// これより小さい空き領域は、詰め直しても効果が無いため対象にしない。
const MIN_FREE_BYTES = 64 * 1024;

// データベースの中の、行を消した後に使われていないページの数と、1 ページの大きさ。
const FREE_SPACE_QUERY: SqlStatement = {
    sql: 'SELECT freelist_count AS free, page_size AS size FROM pragma_freelist_count, pragma_page_size',
};

/** 詰め直しの対象にするデータベース。 */
export interface CompactionDatabase {
    // 画面に表示する、候補の中で一意の名前
    name: string;
    // 環境の中の絶対パス
    path: string;
}

/** 詰め直しの対象の一覧と、読み書きの手段を環境から求める方法。 */
export interface CompactionSource {
    store(env: AgentEnvironment): SqliteStore;
    /** 対象になり得るデータベース。存在しないものを含んでよい。 */
    databases(env: AgentEnvironment): Promise<CompactionDatabase[]>;
}

/** 空き領域のバイト数。読めなかったデータベースは 0。 */
export function freeBytesOf(rows: SqlRow[][] | null): number {
    const row = rows?.[0]?.[0];
    return row ? Number(row.free) * Number(row.size) : 0;
}

/**
 * データベースの空き領域を回収する候補。空き領域が MIN_FREE_BYTES 以上あるデータベースを子要素にし、
 * サイズには回収できる大きさを入れる。回収できたデータベースは次の走査で子要素から外れる。
 * 使用中で詰め直せなかったデータベースは、消せなかった子要素として返す。
 */
export function createDatabaseCompactionHandler(source: CompactionSource): CleanupHandler {
    const existing = async (env: AgentEnvironment): Promise<CompactionDatabase[]> => {
        const databases = await source.databases(env);
        const found = await source.store(env).existingDatabaseFiles(databases.map(({ path }) => path));
        return databases.filter(({ path }) => found.has(path));
    };
    const reclaimable = async (env: AgentEnvironment): Promise<(CompactionDatabase & { free: number })[]> => {
        const databases = await existing(env);
        if (databases.length === 0) return [];
        const reads = await source.store(env).readEach(
            databases.map(({ path }) => path),
            [FREE_SPACE_QUERY]
        );
        return databases
            .map((database, index) => ({ ...database, free: freeBytesOf(reads[index]) }))
            .filter(({ free }) => free >= MIN_FREE_BYTES);
    };
    return {
        blocked: async env => {
            const block = sqliteBlockedNotice(await source.store(env).availability());
            return block && (await existing(env)).length > 0 ? block : null;
        },
        listChildren: async (env): Promise<HandledChild[]> => {
            const store = source.store(env);
            if ((await store.availability()).kind !== 'available') return [];
            return (await reclaimable(env)).map(({ name, free }) => ({ name, size: free, fileCount: 1 }));
        },
        remove: async (env, names) => {
            const store = source.store(env);
            const failed: string[] = [];
            for (const { name, path } of await reclaimable(env)) {
                if (names !== 'all' && !names.includes(name)) continue;
                try {
                    await store.compact(path);
                } catch (error) {
                    console.error(`Failed to compact the database ${name} (${JSON.stringify(env)}):`, error);
                    failed.push(name);
                }
            }
            return failed;
        },
    };
}

/**
 * 選択されていれば空き領域を回収し、回収できなかった子要素名を返す。
 * 削除で増えた空き領域も回収できるよう、ほかの候補の削除がすべて終わった後に呼ぶ。
 */
export async function compactSelectedDatabases(
    handler: CleanupHandler,
    env: AgentEnvironment,
    selection: CleanupSelection
): Promise<string[]> {
    const whole = selection.dirs.includes(DATABASE_COMPACTION_CLEANUP_KEY);
    const names = whole ? 'all' : (selection.childSelections?.[DATABASE_COMPACTION_CLEANUP_KEY] ?? []);
    if (names !== 'all' && names.length === 0) return [];
    return removeHandled(handler, DATABASE_COMPACTION_CLEANUP_KEY, env, names, []);
}
