import { AGY_CLI_DIR } from '../../../shared/agents/agy/constants';
import { createCleanupProbe, type CleanupProbe } from '../common/cleanup/CleanupProbe';
import type { CleanupHandler } from '../common/cleanup/handledCleanup';
import { homePath } from '../common/cleanup/resolvedCleanup';
import type { WslDetector } from '../common/wsl/WslDetector';

/** 会話要約のデータベースのファイル名。 */
export const AGY_SUMMARIES_DB = 'conversation_summaries.db';
// 本体に付随するファイルの名前の末尾。
const SIDE_FILE_SUFFIXES = ['-wal', '-shm'];

/** 会話要約のデータベースの絶対パス。 */
export function agySummariesPath(probe: CleanupProbe): Promise<string> {
    return homePath(probe, `${AGY_CLI_DIR}/${AGY_SUMMARIES_DB}`);
}

/**
 * 会話要約のデータベースを、本体と付随するファイル（-wal と -shm）を合わせた 1 つの子要素として扱うハンドラー。
 * 本体を消せたときだけ、付随するファイルを消す。
 */
export function createAgySummariesHandler(detector: WslDetector): CleanupHandler {
    const names = new Set([AGY_SUMMARIES_DB, ...SIDE_FILE_SUFFIXES.map(suffix => `${AGY_SUMMARIES_DB}${suffix}`)]);
    const listFiles = async (probe: CleanupProbe) =>
        (await probe.list(await homePath(probe, AGY_CLI_DIR), name => names.has(name))).filter(
            entry => entry.type !== 'dir'
        );
    return {
        async listChildren(env) {
            const files = await listFiles(createCleanupProbe(env, detector));
            if (files.length === 0) return [];
            return [
                {
                    name: AGY_SUMMARIES_DB,
                    size: files.reduce((sum, file) => sum + file.size, 0),
                    fileCount: files.reduce((sum, file) => sum + file.fileCount, 0),
                },
            ];
        },
        async remove(env, selected, _approved, failedPaths = []) {
            const unknown = selected === 'all' ? [] : selected.filter(name => name !== AGY_SUMMARIES_DB);
            if (selected !== 'all' && !selected.includes(AGY_SUMMARIES_DB)) return unknown;
            const probe = createCleanupProbe(env, detector);
            const files = await listFiles(probe);
            const removeFiles = async (isMain: boolean): Promise<boolean> => {
                const left = await probe.removeReporting(
                    files
                        .filter(file => (file.name === AGY_SUMMARIES_DB) === isMain)
                        .map(file => ({ path: file.path, type: file.type === 'file' ? 'file' : 'link' }))
                );
                failedPaths.push(...left.flat());
                return left.every(paths => paths.length === 0);
            };
            const removed = (await removeFiles(true)) && (await removeFiles(false));
            return removed ? unknown : [...unknown, AGY_SUMMARIES_DB];
        },
    };
}
