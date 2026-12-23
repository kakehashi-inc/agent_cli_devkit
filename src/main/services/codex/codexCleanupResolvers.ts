import {
    CODEX_DAEMON_PACKAGE_REL,
    CODEX_DIR,
    CODEX_PLUGINS_SYNC_TEMP_REL,
    CODEX_RESOLVED_CLEANUP_KEYS,
    CODEX_SANDBOX_BIN_REL,
    CODEX_SANDBOX_DIR_REL,
    CODEX_STANDALONE_REL,
    CODEX_TMP_REL,
} from '../../../shared/agents/codex/constants';
import type { CleanupProbe, ProbeEntryType } from '../common/cleanup/CleanupProbe';
import {
    entriesResolver,
    homePath,
    inHomeDirs,
    inTempDirs,
    type CleanupResolver,
    type ResolvedChild,
} from '../common/cleanup/resolvedCleanup';
import { resolveThreadLeftovers } from './codexThreadFiles';
import { compareCodexVersions } from './codexVersion';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const VERSION = '\\d+\\.\\d+\\.\\d+(?:-(?:alpha|beta|rc)(?:\\.\\d+)*)?';

// tempfile が付ける 6 文字の英数字までを含めた名前
const ARG0_DIR = /^codex-arg0[A-Za-z0-9]{6}$/;
// tmp/arg0 と、OS ごとに分かれた tmp/arg0-<OS>
const ARG0_ROOT = /^arg0(?:-[a-z0-9]+)?$/;
const PLUGINS_SYNC_DIR = /^plugins-(?:backup|clone)-[A-Za-z0-9]{6}$/;
const CURATED_PLUGINS = new Set(['plugins', 'plugins.sha']);
const RUNNER_EXE = new RegExp(`^codex-command-runner-(${VERSION})\\.exe$`);
const SANDBOX_COPY_EXE = 'codex.exe';
const SANDBOX_LOG = /^sandbox\.\d{4}-\d{2}-\d{2}\.log$/;
// セットアップごとに作られる、日付の付かないログ
const SANDBOX_SETUP_LOG = /^sandbox-[0-9a-f]{16}\.log$/;
// 常駐サーバーと更新処理の標準エラー出力。app-server で始まるものは CLI と本体を共用する構成のもの。
const DAEMON_LOG = /^(?:daemon|app-server)(?:-updater)?\.stderr\.log(?:\.previous(?:\.tmp)?)?$/;
// リリースのフォルダ。<version>-<target> と、手元の実行ファイルから作られた local-<内容のハッシュ>-<target>。
const RELEASE_DIR = new RegExp(`^(?:(${VERSION})|local-[0-9a-f]{64})-[A-Za-z0-9_]+-[A-Za-z0-9_.-]+$`);
const RUNTIME_OLD_DIR = new RegExp(`^codex-[a-z0-9-]+\\.previous-${UUID}$`);
const ATTACHMENT = new RegExp(`^(?:${UUID}|pasted-text-attachments\\.json)$`);
const VOICE_HISTORY = new Set(['dictation-history', 'transcription-history.jsonl']);
const USAGE_COUNTS = new Set(['slash_command_usage.json', 'mention_usage.json']);
const RUN_RECORDS = new Set(['process_manager', 'node_repl']);
const CLIPBOARD_FILE = /^codex-clipboard-[A-Za-z0-9-]+(?:\.[^.]+)?$/;
const GLOBAL_STATE_TEMP = new RegExp(`^\\.\\.codex-global-state\\.json\\.tmp-\\d+-${UUID}$`);
const SANDBOX_CWD_LINK = /^[0-9a-f]{1,16}$/;
const DB_BACKUP = /^sqlite-\d+-\d+$/;
const INSTALLER_TEMP = /^codex-install-[0-9a-f]{32}$/;

// パッケージ領域の、導入と切り替えの途中のもの
const RELEASE_TEMP_DIR = /^\.(?:staging|retired)\../;
const SELECTION_TEMP = /^(?:(?:selection-history|auto-update-version)\.tmp\.\d+|\.tmp[A-Za-z0-9]{6})$/;
// プラグインとマーケットプレイスの、導入の途中のもの
const PLUGIN_TEMP_DIR = /^\.plugin-(?:install|backup)-[A-Za-z0-9]{6}$/;
const PLUGIN_SOURCE_TEMP_DIR = /^marketplace-plugin-source-[A-Za-z0-9]{6}$/;
const MARKETPLACE_TEMP_DIR = /^marketplace-[a-z0-9]+-[A-Za-z0-9]{6}$/;
const PLUGIN_CACHE_REL = `${CODEX_DIR}/plugins/cache`;

// 現在のバージョンを指すリンクと、切り替え予定のバージョン名のファイル
const CURRENT_LINK = 'current';
const AUTO_UPDATE_FILE = 'auto-update-version';
const AUTO_UPDATE_MAX_BYTES = 1024;

/** 子要素の共通項目をエントリから写す。 */
function child(
    entry: { name: string; path: string; size: number; fileCount: number },
    type: ResolvedChild['type'],
    name = entry.name
): ResolvedChild {
    return { name, path: entry.path, type, size: entry.size, fileCount: entry.fileCount };
}

/** ホーム相対のフォルダ 1 つと、その直下で対象にする名前と種別。 */
interface HomeSource {
    dir: string;
    matches: RegExp;
    type: Exclude<ProbeEntryType, 'other'>;
}

/** 各フォルダの直下の対象を、~/.codex からの相対パス（その外は ~/ からのパス）を名前にして集める。 */
async function listSources(probe: CleanupProbe, sources: readonly HomeSource[]): Promise<ResolvedChild[]> {
    const children: ResolvedChild[] = [];
    for (const { dir, matches, type } of sources) {
        const base = dir.startsWith(`${CODEX_DIR}/`) ? dir.slice(CODEX_DIR.length + 1) : `~/${dir}`;
        for (const entry of await probe.list(await homePath(probe, dir), name => matches.test(name))) {
            if (entry.type === type && entry.ownedBySelf) children.push(child(entry, type, `${base}/${entry.name}`));
        }
    }
    return children;
}

/** tmp/arg0 と tmp/arg0-<OS> の codex-arg0XXXXXX。 */
const resolveArg0Temp: CleanupResolver = async probe => {
    const roots = (await probe.listNested(await homePath(probe, CODEX_TMP_REL), 1)).filter(
        entry => entry.type === 'dir' && entry.ownedBySelf && ARG0_ROOT.test(entry.rel)
    );
    return listSources(
        probe,
        roots.map(entry => ({ dir: `${CODEX_TMP_REL}/${entry.rel}`, matches: ARG0_DIR, type: 'dir' as const }))
    );
};

/** プラグインとマーケットプレイスの導入の途中で残ったフォルダ。 */
const resolvePluginInstallTemp: CleanupResolver = async probe => {
    const marketplaces = (await probe.listNested(await homePath(probe, PLUGIN_CACHE_REL), 1)).filter(
        entry => entry.type === 'dir' && !PLUGIN_TEMP_DIR.test(entry.rel)
    );
    return listSources(probe, [
        ...[
            PLUGIN_CACHE_REL,
            ...marketplaces.map(entry => `${PLUGIN_CACHE_REL}/${entry.rel}`),
            `${CODEX_DIR}/plugins/.remote-plugin-install-staging`,
        ].map(dir => ({ dir, matches: PLUGIN_TEMP_DIR, type: 'dir' as const })),
        {
            dir: `${CODEX_DIR}/plugins/.marketplace-plugin-source-staging`,
            matches: PLUGIN_SOURCE_TEMP_DIR,
            type: 'dir',
        },
        { dir: `${CODEX_DIR}/.tmp/marketplaces/.staging`, matches: MARKETPLACE_TEMP_DIR, type: 'dir' },
    ]);
};

/** Codex 本体の導入と切り替えの途中で残ったもの。 */
const resolvePackageInstallTemp: CleanupResolver = async probe => {
    const roots = [CODEX_STANDALONE_REL, CODEX_DAEMON_PACKAGE_REL];
    return [
        ...(await listSources(probe, [
            ...roots.map(root => ({
                dir: `${root}/releases`,
                matches: RELEASE_TEMP_DIR,
                type: 'dir' as const,
            })),
            ...roots.map(root => ({ dir: root, matches: SELECTION_TEMP, type: 'file' as const })),
        ])),
        ...(await entriesResolver(inTempDirs, name => INSTALLER_TEMP.test(name))(probe)),
    ];
};

/**
 * パッケージ領域の古いリリース。current が指す現在のもの、auto-update-version が示す切り替え予定のもの、
 * 最新のバージョンを除いたものを対象にする。現在のものを特定できなければ何も対象にしない。
 */
function oldReleasesResolver(packageRel: string): CleanupResolver {
    return async probe => {
        const root = await homePath(probe, packageRel);
        const releases = (await probe.list(probe.join(root, 'releases'), name => RELEASE_DIR.test(name))).filter(
            entry => entry.type === 'dir' && entry.ownedBySelf
        );
        if (releases.length <= 1) return [];
        const [target] = await probe.realPaths([probe.join(root, CURRENT_LINK)]);
        const current = target?.split(/[\\/]/).pop();
        if (!releases.some(release => release.name === current)) return [];
        const [scheduled] = await probe.readHeads([probe.join(root, AUTO_UPDATE_FILE)], AUTO_UPDATE_MAX_BYTES);
        const versionOf = (name: string) => RELEASE_DIR.exec(name)?.[1] ?? null;
        const newest = newestVersion(releases.map(release => versionOf(release.name)));
        const kept = new Set([current, scheduled?.toString('utf8').trim()]);
        return releases
            .filter(({ name }) => !kept.has(name) && (newest === null || versionOf(name) !== newest))
            .map(release => child(release, 'dir'));
    };
}

/** 最も新しいバージョン。1 つも無ければ null。 */
function newestVersion(versions: readonly (string | null)[]): string | null {
    return versions.reduce<string | null>(
        (best, version) =>
            version !== null && (best === null || compareCodexVersions(version, best) > 0) ? version : best,
        null
    );
}

/** 壊れた DB を作り直すときに Codex が退避したもの。DB のフォルダの中と、フォルダの場所をふさいだファイルの隣に置かれる。 */
const resolveDbBackups: CleanupResolver = async probe => {
    const dirs = [`${CODEX_DIR}/db-backups`, `${CODEX_DIR}/sqlite/db-backups`, `${CODEX_DIR}/sqlite.db-backups`];
    return listSources(
        probe,
        [...dirs, `${CODEX_DIR}.db-backups`].map(dir => ({ dir, matches: DB_BACKUP, type: 'dir' as const }))
    );
};

/** .sandbox/cwd の、作業フォルダを指すリンク。リンクでないものは対象にしない。 */
const resolveSandboxCwd: CleanupResolver = async probe =>
    (
        await entriesResolver(inHomeDirs(`${CODEX_SANDBOX_DIR_REL}/cwd`), name => SANDBOX_CWD_LINK.test(name))(probe)
    ).filter(entry => entry.type === 'link');

/**
 * Windows のサンドボックス用のログ。.sandbox と ~/.codex 直下の日別ログと、.sandbox のセットアップごとのログ。
 */
const resolveSandboxLogs: CleanupResolver = async probe =>
    probe.os === 'win32'
        ? listSources(probe, [
              { dir: CODEX_SANDBOX_DIR_REL, matches: SANDBOX_LOG, type: 'file' },
              { dir: CODEX_SANDBOX_DIR_REL, matches: SANDBOX_SETUP_LOG, type: 'file' },
              { dir: CODEX_DIR, matches: SANDBOX_LOG, type: 'file' },
          ])
        : [];

/**
 * Windows のサンドボックス用にコピーされた実行ファイル（.sandbox-bin）。最新バージョンの codex-command-runner を除く。
 * ディレクトリ自体とそれ以外のファイルには触れない。
 */
const resolveSandboxBin: CleanupResolver = async probe => {
    if (probe.os !== 'win32') return [];
    const files = (
        await probe.list(
            await homePath(probe, CODEX_SANDBOX_BIN_REL),
            name => RUNNER_EXE.test(name) || name === SANDBOX_COPY_EXE
        )
    ).filter(entry => entry.type === 'file');
    const versionOf = (name: string) => RUNNER_EXE.exec(name)?.[1] ?? null;
    const newest = newestVersion(files.map(file => versionOf(file.name)));
    return files
        .filter(file => file.name === SANDBOX_COPY_EXE || versionOf(file.name) !== newest)
        .map(file => child(file, 'file'));
};

/** Codex クリーンアップの特別候補のリゾルバ（候補キー → リゾルバ）。 */
export const CODEX_CLEANUP_RESOLVERS: Record<string, CleanupResolver> = {
    [CODEX_RESOLVED_CLEANUP_KEYS.ATTACHMENTS]: entriesResolver(inHomeDirs(`${CODEX_DIR}/attachments`), name =>
        ATTACHMENT.test(name)
    ),
    [CODEX_RESOLVED_CLEANUP_KEYS.VOICE_HISTORY]: entriesResolver(inHomeDirs(CODEX_DIR), name =>
        VOICE_HISTORY.has(name)
    ),
    [CODEX_RESOLVED_CLEANUP_KEYS.USAGE_COUNTS]: entriesResolver(inHomeDirs(CODEX_DIR), name => USAGE_COUNTS.has(name)),
    [CODEX_RESOLVED_CLEANUP_KEYS.RUN_RECORDS]: entriesResolver(inHomeDirs(CODEX_DIR), name => RUN_RECORDS.has(name)),
    [CODEX_RESOLVED_CLEANUP_KEYS.THREAD_LEFTOVERS]: resolveThreadLeftovers,
    [CODEX_RESOLVED_CLEANUP_KEYS.ARG0_TEMP]: resolveArg0Temp,
    [CODEX_RESOLVED_CLEANUP_KEYS.PLUGINS_SYNC_TEMP]: entriesResolver(inHomeDirs(CODEX_PLUGINS_SYNC_TEMP_REL), name =>
        PLUGINS_SYNC_DIR.test(name)
    ),
    [CODEX_RESOLVED_CLEANUP_KEYS.CURATED_PLUGINS]: entriesResolver(inHomeDirs(CODEX_PLUGINS_SYNC_TEMP_REL), name =>
        CURATED_PLUGINS.has(name)
    ),
    [CODEX_RESOLVED_CLEANUP_KEYS.PACKAGE_INSTALL_TEMP]: resolvePackageInstallTemp,
    [CODEX_RESOLVED_CLEANUP_KEYS.PLUGIN_INSTALL_TEMP]: resolvePluginInstallTemp,
    [CODEX_RESOLVED_CLEANUP_KEYS.CLIPBOARD_TEMP]: entriesResolver(inTempDirs, name => CLIPBOARD_FILE.test(name)),
    [CODEX_RESOLVED_CLEANUP_KEYS.GLOBAL_STATE_TEMP]: entriesResolver(inHomeDirs(CODEX_DIR), name =>
        GLOBAL_STATE_TEMP.test(name)
    ),
    [CODEX_RESOLVED_CLEANUP_KEYS.SANDBOX_CWD]: resolveSandboxCwd,
    [CODEX_RESOLVED_CLEANUP_KEYS.DAEMON_LOGS]: entriesResolver(inHomeDirs(`${CODEX_DIR}/app-server-daemon`), name =>
        DAEMON_LOG.test(name)
    ),
    [CODEX_RESOLVED_CLEANUP_KEYS.SANDBOX_LOGS]: resolveSandboxLogs,
    [CODEX_RESOLVED_CLEANUP_KEYS.DB_BACKUPS]: resolveDbBackups,
    [CODEX_RESOLVED_CLEANUP_KEYS.SANDBOX_BIN_OLD]: resolveSandboxBin,
    [CODEX_RESOLVED_CLEANUP_KEYS.STANDALONE_OLD_RELEASES]: oldReleasesResolver(CODEX_STANDALONE_REL),
    [CODEX_RESOLVED_CLEANUP_KEYS.DAEMON_OLD_RELEASES]: oldReleasesResolver(CODEX_DAEMON_PACKAGE_REL),
    [CODEX_RESOLVED_CLEANUP_KEYS.RUNTIME_OLD_RELEASES]: entriesResolver(inHomeDirs('.cache/codex-runtimes'), name =>
        RUNTIME_OLD_DIR.test(name)
    ),
};
