import {
    AGY_ANNOTATIONS_CLEANUP_KEY,
    AGY_BROWSER_RECORDINGS_CLEANUP_KEY,
    AGY_CHAPTER_TITLES_CLEANUP_KEY,
    AGY_CLI_DIR,
    AGY_CONVERSATIONS_CLEANUP_KEY,
    AGY_OLD_BINARIES_KEY,
    AGY_PRECOMPACT_CLEANUP_KEY,
    AGY_PRESENCE_CLEANUP_KEY,
    AGY_PROJECTS_CLEANUP_KEY,
    AGY_SUMMARIES_CLEANUP_KEY,
    AGY_TEMP_FILES_CLEANUP_KEY,
    AGY_TRUSTED_WORKSPACES_CLEANUP_KEY,
    AGY_VOICE_CHATS_CLEANUP_KEY,
    AGY_WSL_CLI_TEST,
    CLEANUP_CANDIDATES,
} from '../../../shared/agents/agy/constants';
import { AgentCleanupManager } from '../common/cleanup/AgentCleanupManager';
import type { CleanupProbe } from '../common/cleanup/CleanupProbe';
import type { CleanupResolver } from '../common/cleanup/resolvedCleanup';
import { WslDetector } from '../common/wsl/WslDetector';
import {
    AGY_COMPANION_ANNOTATIONS,
    AGY_COMPANION_BROWSER_RECORDINGS,
    AGY_COMPANION_CHAPTER_TITLES,
    AGY_COMPANION_PRECOMPACT,
    AGY_COMPANION_PRESENCE,
    AGY_COMPANION_VOICE_CHATS,
    createAgyConversationAfterDelete,
    createAgyConversationNotice,
    resolveAgyOrphans,
} from './agyConversationArtifacts';
import { createAgyProjectHandler } from './agyProjectCleanup';
import { AGY_SUMMARIES_DB, agySummariesPath, createAgySummariesHandler } from './agySummariesDatabase';
import { resolveAgyTempFiles } from './agyTempFiles';
import { createAgyTrustedWorkspacesHandler } from './agyTrustedWorkspaces';

// 実行ファイルの先頭バイト（PE、ELF、64 ビットの Mach-O、複数アーキテクチャの Mach-O）
const PE_MAGIC = Buffer.from('MZ', 'ascii');
const ELF_MAGIC = Buffer.from([0x7f, 0x45, 0x4c, 0x46]);
const MACH_O_64_MAGIC = Buffer.from([0xcf, 0xfa, 0xed, 0xfe]);
const MACH_O_FAT_MAGIC = Buffer.from([0xca, 0xfe, 0xba, 0xbe]);

interface BinaryLayout {
    dir: string;
    current: string;
    pattern: RegExp;
    magics: Buffer[];
}

/** 環境ごとの agy 実行ファイルの置き場所と、退避された旧実行ファイルの名前。 */
async function binaryLayout(probe: CleanupProbe): Promise<BinaryLayout> {
    if (probe.os === 'win32') {
        const localAppData =
            (await probe.envVar('LOCALAPPDATA')) || probe.join(await probe.homeDir(), 'AppData', 'Local');
        return {
            dir: probe.join(localAppData, 'agy', 'bin'),
            current: 'agy.exe',
            pattern: /^agy\.exe\.\d{16,19}\.old$/,
            magics: [PE_MAGIC],
        };
    }
    return {
        dir: probe.join(await probe.homeDir(), '.local', 'bin'),
        current: 'agy',
        pattern: /^agy\.\d{16,19}\.old$/,
        magics: [ELF_MAGIC, MACH_O_64_MAGIC, MACH_O_FAT_MAGIC],
    };
}

/**
 * 自動更新で退避された旧実行ファイル（名前の数字は退避時刻の Unix ナノ秒）。
 * 同じ場所に現行の agy があり、先頭バイトが実行ファイルのものを対象にする。現行の agy / agy.exe は対象にしない。
 */
const resolveOldBinaries: CleanupResolver = async probe => {
    const layout = await binaryLayout(probe);
    const entries = await probe.list(layout.dir, name => name === layout.current || layout.pattern.test(name));
    if (!entries.some(entry => entry.name === layout.current && entry.type !== 'dir')) return [];
    const olds = entries.filter(entry => entry.name !== layout.current && entry.type === 'file' && entry.ownedBySelf);
    const heads = await probe.readHeads(
        olds.map(entry => entry.path),
        Math.max(...layout.magics.map(magic => magic.length))
    );
    return olds
        .filter((_, i) => {
            const head = heads[i];
            return head && layout.magics.some(magic => head.subarray(0, magic.length).equals(magic));
        })
        .map(({ name, path, size, fileCount }) => ({ name, path, type: 'file', size, fileCount }));
};

export class AgyCleanupManager extends AgentCleanupManager {
    constructor(detector: WslDetector) {
        super(detector, {
            baseRel: AGY_CLI_DIR,
            wslTest: AGY_WSL_CLI_TEST,
            candidates: CLEANUP_CANDIDATES,
            resolvers: {
                [AGY_OLD_BINARIES_KEY]: resolveOldBinaries,
                [AGY_ANNOTATIONS_CLEANUP_KEY]: probe => resolveAgyOrphans(probe, AGY_COMPANION_ANNOTATIONS),
                [AGY_CHAPTER_TITLES_CLEANUP_KEY]: probe => resolveAgyOrphans(probe, AGY_COMPANION_CHAPTER_TITLES),
                [AGY_VOICE_CHATS_CLEANUP_KEY]: probe => resolveAgyOrphans(probe, AGY_COMPANION_VOICE_CHATS),
                [AGY_BROWSER_RECORDINGS_CLEANUP_KEY]: probe =>
                    resolveAgyOrphans(probe, AGY_COMPANION_BROWSER_RECORDINGS),
                [AGY_PRECOMPACT_CLEANUP_KEY]: probe => resolveAgyOrphans(probe, AGY_COMPANION_PRECOMPACT),
                [AGY_PRESENCE_CLEANUP_KEY]: probe => resolveAgyOrphans(probe, AGY_COMPANION_PRESENCE),
                [AGY_TEMP_FILES_CLEANUP_KEY]: resolveAgyTempFiles,
            },
            handlers: {
                [AGY_PROJECTS_CLEANUP_KEY]: createAgyProjectHandler(detector),
                [AGY_TRUSTED_WORKSPACES_CLEANUP_KEY]: createAgyTrustedWorkspacesHandler(detector),
                [AGY_SUMMARIES_CLEANUP_KEY]: createAgySummariesHandler(detector),
            },
            afterDelete: { [AGY_CONVERSATIONS_CLEANUP_KEY]: createAgyConversationAfterDelete(detector) },
            notices: { [AGY_CONVERSATIONS_CLEANUP_KEY]: createAgyConversationNotice(detector) },
            databases: async probe => [{ name: AGY_SUMMARIES_DB, path: await agySummariesPath(probe) }],
        });
    }
}
