import { CLAUDE_DIR, CLAUDE_NAMED_CLEANUP_KEYS } from '../../../shared/agents/claude/constants';
import { compareVersions } from '../../../shared/cliUpdate/version';
import type { CleanupProbe, ProbeEntry } from '../common/cleanup/CleanupProbe';
import {
    entriesResolver,
    homePath,
    inHomeDirs,
    type CleanupDirs,
    type CleanupResolver,
    type ResolvedChild,
} from '../common/cleanup/resolvedCleanup';
import { isAbsolutePathOn } from './claudeProjectPaths';
import { claudeTempBases, claudeTempRoots } from './claudeTempRoots';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

// ~/.claude 直下のログ（daemon.log と、番号付きの以前の分）
const DAEMON_LOG = /^daemon\.log(?:\.\d+)?$/;

// 取得し直せる写し。~/.claude 直下と ~/.claude/plugins 直下のもの。
const FETCHED_CACHE =
    /^(?:remote-settings\.json|policy-limits\.json(?:\.stamp\.json)?|mcp-needs-auth-cache\.json|plugin-catalog-cache\.json|plugin-directory-cache(?:-v\d+)?\.json|install-counts-cache\.json|skill-text-index\.json|gh-pr-status-cache\.json)$/;

// /doctor が設定を直す前に残した控え（~/.claude 直下）
const SETTINGS_BACKUP = /^settings\.json\.doctor-backup-/;

// プラグインの導入記録の控え（~/.claude/plugins 直下）と、退避した保存データ（~/.claude/plugins/data 直下）
const PLUGIN_SET_ASIDE = /^(?:installed_plugins\.(?:set-aside|unreadable)\..+|\.set-aside)$/;

// /heapdump が書き出す <セッション ID>.heapsnapshot と <セッション ID>-diagnostics.json
const HEAP_DUMP = new RegExp(`^${UUID}(?:\\.heapsnapshot|-diagnostics\\.json)$`, 'i');

// 一時フォルダと一時ルートの直下に作る一時物の名前
const TEMP_FILES: readonly RegExp[] = [
    /^claude-(?:pdf|upload)-[A-Za-z0-9]{6}$/,
    /^claude-paste-[0-9a-f]{32}$/,
    /^cc-history-prefetch-(?:[A-Za-z0-9]{6}|\d+)$/,
    /^claude-runner-fetch-[0-9a-f-]{36}$/,
    /^claude-seed-index-\d+-/,
    /^claude-seed-admin-\d+-[0-9a-z]*-/,
    /^claude-ssh-config-/,
    /^claude-pwd-ps-/,
    /^claude-(?:chrome-screenshots|plugin-temp|runner-prep|seed-attrs|seed-stage|resume|prompt|settings|audio)-/,
    /^claude-[\w-]+-cwd$/,
];

// 一時ルートの直下だけで対象にする、Claude Code の名前が付かない一時物。サンドボックスとプラグインのツールの作業場所。
const TEMP_ROOT_FILE = /^(?:srt-.+|plugin-tool-staging)$/;

// npm で ~/.claude に導入された版の本体を置くフォルダ
const NPM_LOCAL_DIR = 'local';

// versions 直下の版の本体、実行ファイル、入れ替えで残った以前の実行ファイルの名前
const VERSION_NAME = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const LAUNCHER_NAME = /^claude(?:\.exe)?$/;
const OLD_LAUNCHER_NAME = /^claude\.exe\.old\./;

/** Claude Code の一時物の名前か（一時フォルダと一時ルートの直下のもの）。 */
export function isClaudeTempFileName(name: string): boolean {
    return TEMP_FILES.some(pattern => pattern.test(name));
}

/** ヒープダンプか、一緒に書き出される診断情報の名前か。 */
export function isHeapDumpName(name: string): boolean {
    return HEAP_DUMP.test(name);
}

/** 取得し直せる写しのファイル名か。 */
export function isFetchedCacheName(name: string): boolean {
    return FETCHED_CACHE.test(name);
}

/** 一時ルートの直下にあるときだけ Claude Code の一時物とみなす名前か。 */
export function isClaudeTempRootFileName(name: string): boolean {
    return TEMP_ROOT_FILE.test(name);
}

/** /doctor が残した設定の控えの名前か。 */
export function isSettingsBackupName(name: string): boolean {
    return SETTINGS_BACKUP.test(name);
}

/** 読み戻されないプラグインの控えの名前か。 */
export function isPluginSetAsideName(name: string): boolean {
    return PLUGIN_SET_ASIDE.test(name);
}

/** 版の本体 1 件（versions 直下のエントリ）。 */
export interface InstalledVersion {
    // 版（エントリの名前）
    name: string;
    size: number;
    // リンクをたどった実体のパス。分からなければ null
    realPath: string | null;
}

/** 起動に使う実行ファイル。 */
export interface VersionLauncher {
    // リンクなら指す先のパス、リンクでなければ自身のパス
    realPath: string | null;
    // 本体の複製のときの大きさ。リンクなら null
    copySize: number | null;
}

/** path が dir 自身か、その中のものか。 */
function isInside(path: string, dir: string): boolean {
    return path === dir || path.startsWith(`${dir}/`) || path.startsWith(`${dir}\\`);
}

/**
 * 残す版の名前を返す。最も新しい版と、実行ファイルの実体の版（リンクの指す先か、大きさの同じ複製の元）。
 */
export function currentVersions(
    versions: readonly InstalledVersion[],
    launchers: readonly VersionLauncher[]
): Set<string> {
    const keep = new Set<string>();
    if (versions.length === 0) return keep;
    keep.add(versions.reduce((a, b) => (compareVersions(a.name, b.name) >= 0 ? a : b)).name);
    for (const version of versions) {
        const isCurrent = launchers.some(
            launcher =>
                launcher.copySize === version.size ||
                (launcher.realPath !== null &&
                    version.realPath !== null &&
                    isInside(launcher.realPath, version.realPath))
        );
        if (isCurrent) keep.add(version.name);
    }
    return keep;
}

/** XDG の環境変数が指すフォルダ。無ければホーム相対の既定のフォルダ。 */
async function xdgDir(probe: CleanupProbe, variable: string, fallback: string): Promise<string> {
    const value = (await probe.envVar(variable)).trim();
    return value && isAbsolutePathOn(probe.os, value) ? value : homePath(probe, fallback);
}

function toChild(entry: ProbeEntry): ResolvedChild {
    return {
        name: entry.name,
        path: entry.path,
        type: entry.type === 'other' ? 'link' : entry.type,
        size: entry.size,
        fileCount: entry.fileCount,
    };
}

/**
 * npm で ~/.claude/local に導入された本体。起動に使う実行ファイル（launchers）があり、そのどれもこの中を指さない
 * ときだけ返す。指す先が分からなければ返さない。
 */
async function unusedNpmInstall(probe: CleanupProbe, launchers: readonly ProbeEntry[]): Promise<ResolvedChild[]> {
    if (launchers.length === 0) return [];
    const [local] = await probe.list(await homePath(probe, CLAUDE_DIR), name => name === NPM_LOCAL_DIR);
    if (!local || local.type !== 'dir' || !local.ownedBySelf) return [];
    const [dir, ...targets] = await probe.realPaths([local.path, ...launchers.map(entry => entry.path)]);
    if (dir === null || targets.some(target => target === null || isInside(target, dir))) return [];
    return [{ ...toChild(local), displayName: `~/${CLAUDE_DIR}/${NPM_LOCAL_DIR}` }];
}

/**
 * 以前の版の本体（versions 直下の今の版以外、入れ替えで残った実行ファイル、起動に使わない npm 版）と、更新の途中の
 * ファイルを子要素にする。
 */
const oldVersions: CleanupResolver = async probe => {
    const versionsDir = probe.join(await xdgDir(probe, 'XDG_DATA_HOME', '.local/share'), 'claude', 'versions');
    const stagingDir = probe.join(await xdgDir(probe, 'XDG_CACHE_HOME', '.cache'), 'claude', 'staging');
    const binDir = await homePath(probe, '.local/bin');
    const versions = await probe.list(versionsDir, name => VERSION_NAME.test(name));
    const binaries = await probe.list(binDir, name => LAUNCHER_NAME.test(name) || OLD_LAUNCHER_NAME.test(name));
    const staging = await probe.list(stagingDir, () => true);

    const launchers = binaries.filter(entry => LAUNCHER_NAME.test(entry.name));
    const real = await probe.realPaths([...versions, ...launchers].map(entry => entry.path));
    const keep = currentVersions(
        versions.map((entry, i) => ({ name: entry.name, size: entry.size, realPath: real[i] ?? null })),
        launchers.map((entry, i) => ({
            realPath: real[versions.length + i] ?? null,
            copySize: entry.type === 'file' ? entry.size : null,
        }))
    );

    const leftovers = [
        ...versions.filter(entry => !keep.has(entry.name)),
        ...binaries.filter(entry => OLD_LAUNCHER_NAME.test(entry.name)),
        ...staging,
    ];
    return [
        ...leftovers.filter(entry => entry.ownedBySelf).map(toChild),
        ...(versions.length > 0 ? await unusedNpmInstall(probe, launchers) : []),
    ];
};

/** ヒープダンプの書き出し先。デスクトップと、Linux ではデスクトップが無いときに使うホーム直下。 */
const inHeapDumpDirs: CleanupDirs = async probe => {
    const desktop = await homePath(probe, 'Desktop');
    return probe.os === 'linux' ? [desktop, await probe.homeDir()] : [desktop];
};

/** 一時フォルダと一時ルートの直下にある、Claude Code の一時物。 */
const tempFiles: CleanupResolver = async probe => {
    const bases = await claudeTempBases(probe, await homePath(probe, CLAUDE_DIR));
    const roots = await claudeTempRoots(probe, bases);
    return [
        ...(await entriesResolver(async () => [...bases, ...roots], isClaudeTempFileName)(probe)),
        ...(await entriesResolver(async () => roots, isClaudeTempRootFileName)(probe)),
    ];
};

/** 名前や版で特定したものを子要素にする候補のリゾルバ（候補キー → リゾルバ）。 */
export const claudeNamedResolvers: Record<string, CleanupResolver> = {
    [CLAUDE_NAMED_CLEANUP_KEYS.OLD_VERSIONS]: oldVersions,
    [CLAUDE_NAMED_CLEANUP_KEYS.DAEMON_LOG]: entriesResolver(inHomeDirs(CLAUDE_DIR), name => DAEMON_LOG.test(name)),
    [CLAUDE_NAMED_CLEANUP_KEYS.FETCHED_CACHES]: entriesResolver(
        inHomeDirs(CLAUDE_DIR, `${CLAUDE_DIR}/plugins`),
        isFetchedCacheName
    ),
    [CLAUDE_NAMED_CLEANUP_KEYS.PLUGIN_SET_ASIDE]: entriesResolver(
        inHomeDirs(`${CLAUDE_DIR}/plugins`, `${CLAUDE_DIR}/plugins/data`),
        isPluginSetAsideName
    ),
    [CLAUDE_NAMED_CLEANUP_KEYS.SETTINGS_BACKUPS]: entriesResolver(inHomeDirs(CLAUDE_DIR), isSettingsBackupName),
    [CLAUDE_NAMED_CLEANUP_KEYS.HEAP_DUMPS]: entriesResolver(inHeapDumpDirs, isHeapDumpName),
    [CLAUDE_NAMED_CLEANUP_KEYS.TEMP_FILES]: tempFiles,
};
