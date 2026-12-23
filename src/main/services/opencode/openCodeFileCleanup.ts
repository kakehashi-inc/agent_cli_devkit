import { createCleanupProbe, type CleanupProbe, type ProbeEntry } from '../common/cleanup/CleanupProbe';
import type { CleanupHandler } from '../common/cleanup/handledCleanup';
import {
    entriesResolver,
    homePath,
    inTempDirs,
    type CleanupResolver,
    type ResolvedChild,
} from '../common/cleanup/resolvedCleanup';
import type { WslDetector } from '../common/wsl/WslDetector';
import { NEXT_DATABASE_NAME, OPENCODE_DATA_REL } from './openCodeDatabases';

const STATE_REL = '.local/state/opencode';
// 画面の状態を置く、チャンネルごとのフォルダーの中のフォルダー名。
const TUI_STATE_DIR = 'tui';
// 取り込み元のデータベースのファイル。先頭が本体で、続けて付随するファイル。
const NEXT_DATABASE_FILES = [NEXT_DATABASE_NAME, `${NEXT_DATABASE_NAME}-wal`, `${NEXT_DATABASE_NAME}-shm`];
// OS の一時フォルダの直下に残るもの（開発者ツールの書き出しと、差分を調べるための一時的なファイル）。
const TEMP_NAME = /^opencode-(?:debug|untracked)-/;
// OpenCode がエージェントの作業用に使う、OS の一時フォルダの中のフォルダー名。生成した画像と動画もここに置かれる。
const WORK_DIR = 'opencode';

const looseTempFiles = entriesResolver(inTempDirs, name => TEMP_NAME.test(name));
const workFiles = entriesResolver(
    async probe => (await probe.tempDirs()).map(dir => probe.join(dir, WORK_DIR)),
    () => true
);

/** OS の一時フォルダに残った OpenCode のファイルと、作業用のフォルダーの中身。作業用のフォルダー自体は残す。 */
export const tempFilesResolver: CleanupResolver = async probe => {
    const [loose, work] = await Promise.all([looseTempFiles(probe), workFiles(probe)]);
    return [
        ...loose,
        ...work.map(child => ({
            ...child,
            name: child.name === child.path ? child.path : `${WORK_DIR}/${child.name}`,
        })),
    ];
};

/** ターミナル UI の画面の状態を、チャンネルごとに 1 件にする。ファイルの無いフォルダーは出さない。 */
export const tuiStateResolver: CleanupResolver = async probe => {
    const channels = await probe.listNested(await homePath(probe, STATE_REL), 1);
    const children: ResolvedChild[] = [];
    for (const channel of channels.filter(entry => entry.type === 'dir')) {
        for (const entry of await probe.list(channel.path, name => name === TUI_STATE_DIR)) {
            if (entry.type !== 'dir' || entry.fileCount === 0) continue;
            children.push({
                name: channel.rel,
                path: entry.path,
                type: 'dir',
                size: entry.size,
                fileCount: entry.fileCount,
            });
        }
    }
    return children;
};

/** 取り込み元のデータベースのうち、実在するファイル（本体が先）。 */
async function nextDatabaseFiles(probe: CleanupProbe): Promise<ProbeEntry[]> {
    const entries = await probe.list(await homePath(probe, OPENCODE_DATA_REL), name =>
        NEXT_DATABASE_FILES.includes(name)
    );
    return entries
        .filter(entry => entry.type === 'file')
        .sort((a, b) => NEXT_DATABASE_FILES.indexOf(a.name) - NEXT_DATABASE_FILES.indexOf(b.name));
}

/**
 * opencode-next.db を、-wal と -shm を含めて 1 件として消す候補。
 * 本体を消せなければ、データベースが壊れないように付随するファイルを残す。
 */
export function createNextDatabaseCleanup(detector: WslDetector): CleanupHandler {
    return {
        async listChildren(env) {
            const files = await nextDatabaseFiles(createCleanupProbe(env, detector));
            if (files.length === 0) return [];
            return [
                {
                    name: NEXT_DATABASE_NAME,
                    size: files.reduce((sum, file) => sum + file.size, 0),
                    fileCount: files.length,
                },
            ];
        },
        async remove(env, names, _approved, failedPaths = []) {
            if (names !== 'all' && !names.includes(NEXT_DATABASE_NAME)) return [...names];
            const probe = createCleanupProbe(env, detector);
            const left: string[] = [];
            for (const file of await nextDatabaseFiles(probe)) {
                left.push(...(await probe.removeReporting([{ path: file.path, type: 'file' }])).flat());
                if (left.length > 0) break;
            }
            if (left.length === 0) return [];
            console.error(`Failed to remove ${NEXT_DATABASE_NAME}:`, left);
            failedPaths.push(...left);
            return [NEXT_DATABASE_NAME];
        },
    };
}
