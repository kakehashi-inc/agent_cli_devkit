import type { AgentEnvironment } from '../../../shared/agents/types';
import type { CleanupBlock, CleanupHandler, HandledChild } from '../common/cleanup/handledCleanup';
import { createCleanupProbe } from '../common/cleanup/CleanupProbe';
import { createSqliteStore } from '../common/sqlite/createSqliteStore';
import type { CompactionDatabase } from '../common/sqlite/databaseCompaction';
import { sqliteBlockedNotice } from '../common/sqlite/sqliteNotices';
import { readTableColumns, type SqlReader } from '../common/sqlite/sqliteStore';
import type { WslDetector } from '../common/wsl/WslDetector';
import { listOpenCodeDatabases, NEXT_DATABASE_NAME } from './openCodeDatabases';

// OpenCode 1.x のセッションの表。参照する側から順に並べる。
const LEGACY_TABLES = ['session_share', 'todo', 'part', 'message', 'session'];
// OpenCode 2 のセッションの表。
const CURRENT_TABLE = 'session_v2';
// ほかのプロセスの書き込みの終わりを待つ時間。
const BUSY_TIMEOUT_MS = 5_000;

/**
 * データベースに残る 1.x のセッションの表を返す。無ければ空。
 * OpenCode 2 のセッションの表がまだ無いデータベースでは、session が現在のセッションの表なので空にする。
 */
async function legacyTables(reader: SqlReader): Promise<string[]> {
    const columnsOf = await readTableColumns(reader, [CURRENT_TABLE, ...LEGACY_TABLES]);
    const exists = (table: string) => (columnsOf.get(table)?.size ?? 0) > 0;
    return exists(CURRENT_TABLE) && exists('session') ? LEGACY_TABLES.filter(exists) : [];
}

/**
 * OpenCode 1.x のセッションを、データベースごとに消すクリーンアップ候補。表は残して行だけを消すので、1.x も 2 もそのまま動く。
 * WSL は distro の sqlite3 で扱い、データベースがあるのに使えなければ、行と注記だけを出して削除しない。
 */
export class OpenCodeLegacySessionCleanup implements CleanupHandler {
    constructor(private readonly detector: WslDetector) {}

    /** 1.x のセッションが残り得るデータベース。 */
    private async databases(env: AgentEnvironment): Promise<CompactionDatabase[]> {
        const databases = await listOpenCodeDatabases(createCleanupProbe(env, this.detector));
        return databases.filter(({ name }) => name !== NEXT_DATABASE_NAME);
    }

    async blocked(env: AgentEnvironment): Promise<CleanupBlock | null> {
        const block = sqliteBlockedNotice(await createSqliteStore(env, this.detector).availability());
        return block && (await this.databases(env)).length > 0 ? block : null;
    }

    async listChildren(env: AgentEnvironment): Promise<HandledChild[]> {
        const store = createSqliteStore(env, this.detector);
        const children: HandledChild[] = [];
        for (const { name, path } of await this.databases(env)) {
            try {
                const counts = await store.read(path, async reader => {
                    const tables = await legacyTables(reader);
                    const rows = await reader.queryAll(
                        tables.map(table => ({ sql: `SELECT COUNT(*) AS total FROM ${table}` }))
                    );
                    return new Map(tables.map((table, index) => [table, Number(rows[index][0]?.total ?? 0)]));
                });
                if (![...counts.values()].some(count => count > 0)) continue;
                children.push({
                    name,
                    badges: [{ key: 'sessions', count: counts.get('session') ?? 0 }],
                    size: 0,
                    fileCount: 1,
                    sizeUnknown: true,
                });
            } catch (error) {
                console.error(`Failed to read the OpenCode 1.x sessions in ${name}:`, error);
            }
        }
        return children;
    }

    /** 選択されたデータベースの 1.x のセッションを消し、消せなかった名前を返す。見つからない名前は消せなかったものとして返す。 */
    async remove(env: AgentEnvironment, names: 'all' | string[]): Promise<string[]> {
        if (await this.blocked(env)) throw new Error('sqlite3 is not usable in this distro');
        const store = createSqliteStore(env, this.detector);
        const databases = await this.databases(env);
        const failed = names === 'all' ? [] : names.filter(name => !databases.some(database => database.name === name));
        for (const { name, path } of databases) {
            if (names !== 'all' && !names.includes(name)) continue;
            try {
                await store.write(
                    path,
                    async reader => ({
                        statements: (await legacyTables(reader)).map(table => ({ sql: `DELETE FROM ${table}` })),
                        result: undefined,
                    }),
                    { lock: 'before-plan', busyTimeoutMs: BUSY_TIMEOUT_MS }
                );
            } catch (error) {
                console.error(`Failed to remove the OpenCode 1.x sessions in ${name}:`, error);
                failed.push(name);
            }
        }
        return failed;
    }
}
