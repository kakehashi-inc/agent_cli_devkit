import { GROK_DIR, GROK_LEFTOVER_CLEANUP_KEYS } from '../../../shared/agents/grok/constants';
import type { CleanupProbe, ProbeEntry } from '../common/cleanup/CleanupProbe';
import { entriesResolver, homePath, inHomeDirs } from '../common/cleanup/resolvedCleanup';
import {
    removeTargetOf,
    resolverCleanup,
    targetRowCleanup,
    type GrokRowCleanup,
    type GrokTargetRow,
} from './grokCleanupRows';
import { grokHostDirs, listGrokHostRoots } from './grokHostStore';

const DAEMON_LOG_DIRS = ['daemon-logs', 'daemon-exits'];
const DAEMON_LOCK = /^daemon-\d+\.sock\.lock$/;
const SANDBOX_BLOCKED = /^sandbox-blocked(?:-dir)?\.\d+$/;
const LEGACY_BLOBS = 'blobs.sqlite';
const LEGACY_BLOB_FILE = /^blobs\.sqlite(?:-(?:wal|shm|journal))?$/;
// 保存先の直下にある、バックグラウンドサービスの作業フォルダー・ロック・取得したデータの控え。
const SERVICE_FILE = /^(?:repl|daemon-cwd|remote-control\.lock|models_cache\.json(?:\.lock)?|statsig-.+\.json)$/;
// ~/.grok 直下にある、起動したプロセスの記録のフォルダー。
const PROCESS_RECORDS = 'process-records';
// 退避された検索の索引。-wal などの付随物は .corrupt.<日時> の前か後に付く。
const SEARCH_CORRUPT = /^session_search.*\.corrupt\./;

const resolveDaemonLogs = entriesResolver(
    async probe => (await Promise.all(DAEMON_LOG_DIRS.map(name => grokHostDirs(probe, name)))).flat(),
    () => true
);

/** バックグラウンドサービスの作業用のもの。名前は ~/.grok からの相対パス。 */
async function listServiceFiles(probe: CleanupProbe): Promise<GrokTargetRow[]> {
    const row = (name: string, entry: ProbeEntry): GrokTargetRow => ({
        source: { name, size: entry.size, fileCount: entry.fileCount },
        targets: [removeTargetOf(entry)],
    });
    const rows: GrokTargetRow[] = [];
    for (const root of await listGrokHostRoots(probe)) {
        const entries = await probe.list(root.path, name => SERVICE_FILE.test(name));
        rows.push(...entries.map(entry => row(`${root.rel}/${entry.name}`, entry)));
    }
    const records = await probe.list(await homePath(probe, GROK_DIR), name => name === PROCESS_RECORDS);
    return [...rows, ...records.map(entry => row(entry.name, entry))];
}

const resolveDaemonLocks = entriesResolver(
    async probe => (await listGrokHostRoots(probe)).map(root => root.path),
    name => DAEMON_LOCK.test(name)
);

/** Grok のプロセスが残すファイルの候補の行の解決と削除（候補キー → 処理）。 */
export const GROK_LEFTOVER_CLEANUPS: Record<string, GrokRowCleanup> = {
    [GROK_LEFTOVER_CLEANUP_KEYS.DAEMON_LOGS]: resolverCleanup(
        GROK_LEFTOVER_CLEANUP_KEYS.DAEMON_LOGS,
        resolveDaemonLogs
    ),
    [GROK_LEFTOVER_CLEANUP_KEYS.DAEMON_LOCKS]: resolverCleanup(
        GROK_LEFTOVER_CLEANUP_KEYS.DAEMON_LOCKS,
        resolveDaemonLocks
    ),
    [GROK_LEFTOVER_CLEANUP_KEYS.SANDBOX_BLOCKED]: resolverCleanup(
        GROK_LEFTOVER_CLEANUP_KEYS.SANDBOX_BLOCKED,
        entriesResolver(inHomeDirs(GROK_DIR), name => SANDBOX_BLOCKED.test(name))
    ),
    [GROK_LEFTOVER_CLEANUP_KEYS.SERVICE_FILES]: targetRowCleanup('service files', ({ probe }) =>
        listServiceFiles(probe)
    ),
    [GROK_LEFTOVER_CLEANUP_KEYS.SEARCH_CORRUPT]: resolverCleanup(
        GROK_LEFTOVER_CLEANUP_KEYS.SEARCH_CORRUPT,
        entriesResolver(inHomeDirs(`${GROK_DIR}/sessions`), name => SEARCH_CORRUPT.test(name))
    ),
    [GROK_LEFTOVER_CLEANUP_KEYS.LEGACY_BLOBS]: targetRowCleanup('legacy blobs', async ({ probe }) => {
        const rows = [];
        for (const root of await listGrokHostRoots(probe)) {
            const files = await probe.list(root.path, name => LEGACY_BLOB_FILE.test(name));
            if (files.length === 0) continue;
            rows.push({
                source: {
                    name: `${root.rel}/${LEGACY_BLOBS}`,
                    size: files.reduce((sum, file) => sum + file.size, 0),
                    fileCount: files.length,
                },
                targets: files.map(removeTargetOf),
            });
        }
        return rows;
    }),
};
