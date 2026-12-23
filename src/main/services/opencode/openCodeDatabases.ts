import { OPENCODE_DATABASE_REL } from '../../../shared/agents/opencode/constants';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { createCleanupProbe, type CleanupProbe } from '../common/cleanup/CleanupProbe';
import { homePath } from '../common/cleanup/resolvedCleanup';
import { createSqliteStore } from '../common/sqlite/createSqliteStore';
import type { CompactionDatabase } from '../common/sqlite/databaseCompaction';
import type { SqliteStore } from '../common/sqlite/sqliteStore';
import type { WslDetector } from '../common/wsl/WslDetector';

// データベースと、セッションに付随するファイルを置くフォルダー。
export const OPENCODE_DATA_REL = '.local/share/opencode';
// OpenCode が opencode.db へセッションを取り込む元にする、別のデータベース。
export const NEXT_DATABASE_NAME = 'opencode-next.db';
// データベースのファイル名。opencode.db のほかに、リリースのチャンネル名の付いたものがある。
const DATABASE_NAME = /^opencode(-[A-Za-z0-9._-]+)?\.db$/;

/** データベース 1 つと、その環境のファイルとデータベースを扱う手段。 */
export interface OpenCodeDatabase {
    probe: CleanupProbe;
    store: SqliteStore;
    dbPath: string;
}

/** OpenCode 2 の正式リリースが使うデータベース。無ければ null。 */
export async function findOpenCodeDatabase(
    env: AgentEnvironment,
    detector: WslDetector
): Promise<OpenCodeDatabase | null> {
    const probe = createCleanupProbe(env, detector);
    const store = createSqliteStore(env, detector);
    const dbPath = await homePath(probe, OPENCODE_DATABASE_REL);
    return (await store.existingDatabaseFiles([dbPath])).has(dbPath) ? { probe, store, dbPath } : null;
}

/** データのフォルダーにあるすべてのデータベース（名前順）。リンクは含めない。 */
export async function listOpenCodeDatabases(probe: CleanupProbe): Promise<CompactionDatabase[]> {
    const entries = await probe.list(await homePath(probe, OPENCODE_DATA_REL), name => DATABASE_NAME.test(name));
    return entries
        .filter(entry => entry.type === 'file')
        .map(({ name, path }) => ({ name, path }))
        .sort((a, b) => (a.name < b.name ? -1 : 1));
}
