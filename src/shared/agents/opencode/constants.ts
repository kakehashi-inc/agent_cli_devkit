import { databaseCompactionCandidate } from '../databaseCompaction';
import type { CleanupCandidateSpec, PluginCapabilities, SettingsFieldSpec } from '../types';
import { wslCliTest } from '../wsl';

// 対象は opencode --version が 2.x を返す OpenCode 2。
export const OPENCODE_CONFIG_DIR = '.config/opencode';
export const OPENCODE_CONFIG_SCHEMA_URL = 'https://opencode.ai/config.json';
// グローバル設定ファイルの候補。OpenCode は両方を読み込み、同じ値は opencode.jsonc が優先する。
// MCP とプラグインは両方を読み書きし、新しい内容の追加先は `opencode mcp add --global` / `opencode plugin add` と
// 同じく存在する最初の候補とする。設定画面の編集対象は OpenCode が値を優先する、存在する最後の候補とし、
// どちらも無ければ先頭を作成する。
export const OPENCODE_CONFIG_CANDIDATES_REL = [
    `${OPENCODE_CONFIG_DIR}/opencode.json`,
    `${OPENCODE_CONFIG_DIR}/opencode.jsonc`,
] as const;
// 設定ファイル内で MCP サーバーを並べるオブジェクトの位置（mcp.servers.<name>）。
export const OPENCODE_MCP_SERVERS_PATH = ['mcp', 'servers'];
// 無効化した MCP はエントリごと sidecar ファイルへ退避する（他 agent と同じ方式）。
// 命名は「<設定ファイル名>-disabled-mcp.<ext>」、中身は設定ファイルと同じ { mcp: { servers: {...} } } と、
// 有効化で元のファイルへ戻すための { origins: { <名前>: { file, shadowed? } } }。
export const OPENCODE_DISABLED_MCP_REL = `${OPENCODE_CONFIG_DIR}/opencode-disabled-mcp.json`;
export const OPENCODE_AGENTS_REL = `${OPENCODE_CONFIG_DIR}/agents`;
// CLI がエージェントを読む他のルート。mode と modes は直下だけを読み、mode を primary に固定する。
export const OPENCODE_LEGACY_AGENT_REL = `${OPENCODE_CONFIG_DIR}/agent`;
export const OPENCODE_LEGACY_MODE_REL = `${OPENCODE_CONFIG_DIR}/mode`;
export const OPENCODE_LEGACY_MODES_REL = `${OPENCODE_CONFIG_DIR}/modes`;
export const OPENCODE_SKILLS_REL = `${OPENCODE_CONFIG_DIR}/skills`;
// ローカルプラグインの配置先。OpenCode は直下の .ts / .js ファイルとプラグインパッケージのフォルダーを読み込む。
export const OPENCODE_PLUGINS_DIR = 'plugins';
// 無効化したローカルプラグインの退避先（OpenCode は読み込まない）。
export const OPENCODE_DISABLED_PLUGINS_DIR = 'plugins-disabled';
// 無効化した plugins 配列の要素の退避先。中身は設定ファイルと同じ { plugins: [...] } と、
// 有効化で元のファイルの元の位置へ戻すための記録 { positions: { <指定子>: { origins: [{ file, items, order }] } } }。
// 記録の値が配列なら、元のファイルが分からない無効化した時点の並びとして扱う。
export const OPENCODE_DISABLED_PLUGINS_REL = `${OPENCODE_CONFIG_DIR}/opencode-disabled-plugins.json`;
// ターミナル UI の設定。`opencode plugin add` は TUI 専用のプラグインをこのファイルの plugins へ追加する。
export const OPENCODE_CLI_CONFIG_REL = `${OPENCODE_CONFIG_DIR}/cli.json`;

// 全 OS でバージョン確認と各操作に使うコマンド名。
export const OPENCODE_CLI_COMMAND = 'opencode';
// アプリが起動する opencode に付ける環境変数。OpenCode は起動のたびに共有のログファイルへ INFO の行を
// 追記するため、最低レベルを ERROR にして、バージョン確認やセッションの取得で行が増えないようにする
// （ログファイルを開くことは止められないため、ファイル自体は作られる場合がある）。
export const OPENCODE_CLI_ENVIRONMENT: Readonly<Record<string, string>> = { OPENCODE_LOG_LEVEL: 'ERROR' };
// WSL の候補は Windows 側のドライブを除いて opencode を解決し、導入判定でバージョンを確認する。
export const OPENCODE_WSL_CLI_TEST = wslCliTest(OPENCODE_CLI_COMMAND);
export const OPENCODE_MCP_CHANNELS = {
    GET_ENVIRONMENTS: 'opencode-mcp:get-environments',
    GET_MCP_SERVERS: 'opencode-mcp:get-mcp-servers',
    ENABLE: 'opencode-mcp:enable-mcp-server',
    DISABLE: 'opencode-mcp:disable-mcp-server',
    REORDER: 'opencode-mcp:reorder-mcp-servers',
    REORDER_DISABLED: 'opencode-mcp:reorder-disabled-mcp-servers',
} as const;

export const OPENCODE_ASSET_CHANNELS = {
    GET_ENVIRONMENTS: 'opencode-asset:get-environments',
    LIST: 'opencode-asset:list',
    READ_ENTRY: 'opencode-asset:read-entry',
    REVEAL_ENTRY: 'opencode-asset:reveal-entry',
    DOWNLOAD: 'opencode-asset:download',
    INSPECT_UPLOAD: 'opencode-asset:inspect-upload',
    UPLOAD: 'opencode-asset:upload',
    UPLOAD_FILE: 'opencode-asset:upload-file',
    DELETE: 'opencode-asset:delete',
} as const;

export const OPENCODE_CLEANUP_CHANNELS = {
    GET_ENVIRONMENTS: 'opencode-cleanup:get-environments',
    SCAN: 'opencode-cleanup:scan',
    DELETE: 'opencode-cleanup:delete',
} as const;

export const OPENCODE_SETTINGS_CHANNELS = {
    GET_ENVIRONMENTS: 'opencode-settings:get-environments',
    READ: 'opencode-settings:read',
    READ_RAW: 'opencode-settings:read-raw',
    WRITE: 'opencode-settings:write',
    WRITE_RAW: 'opencode-settings:write-raw',
} as const;

export const OPENCODE_PLUGIN_CHANNELS = {
    GET_ENVIRONMENTS: 'opencode-plugin:get-environments',
    LIST: 'opencode-plugin:list',
    CATALOG: 'opencode-plugin:catalog',
    INSTALL: 'opencode-plugin:install',
    INSTALL_SOURCE: 'opencode-plugin:install-source',
    UNINSTALL: 'opencode-plugin:uninstall',
    SET_ENABLED: 'opencode-plugin:set-enabled',
    ADD_MARKETPLACE: 'opencode-plugin:add-marketplace',
    REMOVE_MARKETPLACE: 'opencode-plugin:remove-marketplace',
} as const;

export const OPENCODE_PLUGIN_CAPABILITIES: PluginCapabilities = {
    directInstall: true,
    marketplaceRemoteUrl: false,
    catalog: false,
    marketplaceManagement: false,
    packageSource: true,
};

// 対象は OpenCode が作るデータのうち、再生成されるもの、履歴、残された一時ファイル。
// セッションは CLI（session delete）で消し（sessions）、ワークスペースのパスごとの記録はデータベースから直接消す（projects）。
// 次のものは対象にしない。
// - opencode.db とチャンネル別のデータベースのファイル（資格情報と保存済みの権限を含むため、中の行だけを消す）
// - 資格情報（auth.json、mcp-auth.json）と、サービスの設定と登録（service.json）
// - git のワークツリー（worktree）の実フォルダー
// - 永続ターミナル（pty）と、OpenCode が古いものを自動で回収するロック（locks）と入力欄の添付（prompt-media）
// - ターミナル UI で選んだモデルとピン留めしたセッション（model.json、session.json）
// - 設定ファイルと、エージェント・スキル・コマンド・プラグイン
export const CLEANUP_CANDIDATES: CleanupCandidateSpec[] = [
    { key: 'cache', path: '.cache/opencode', location: '~/.cache/opencode', defaultChecked: false },
    { key: 'logs', path: '.local/share/opencode/log', location: '~/.local/share/opencode/log', defaultChecked: false },
    {
        key: 'tool-output',
        path: '.local/share/opencode/tool-output',
        location: '~/.local/share/opencode/tool-output',
        defaultChecked: false,
    },
    {
        key: 'shell-output',
        path: '.local/share/opencode/shell',
        location: '~/.local/share/opencode/shell',
        defaultChecked: false,
    },
    {
        key: 'snapshot',
        path: '.local/share/opencode/snapshot',
        location: '~/.local/share/opencode/snapshot',
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
    },
    {
        key: 'repos',
        path: '.local/share/opencode/repos',
        location: '~/.local/share/opencode/repos',
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
    },
    {
        key: 'prompt-history',
        path: '.local/state/opencode/prompt-history.jsonl',
        location: '~/.local/state/opencode/prompt-history.jsonl',
        kind: 'file',
        defaultChecked: false,
    },
    {
        key: 'prompt-stash',
        path: '.local/state/opencode/prompt-stash.jsonl',
        location: '~/.local/state/opencode/prompt-stash.jsonl',
        kind: 'file',
        defaultChecked: false,
    },
    {
        key: 'frecency',
        path: '.local/state/opencode/frecency.jsonl',
        location: '~/.local/state/opencode/frecency.jsonl',
        kind: 'file',
        defaultChecked: false,
    },
    // チャンネル（latest など）ごとのフォルダー（子要素 = チャンネル）。
    {
        key: 'tui-state',
        location: '~/.local/state/opencode/*/tui',
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
    },
    {
        key: 'plans',
        path: '.opencode/plan',
        location: '~/.opencode/plan',
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
    },
    {
        key: 'temp-files',
        location: '{temp}opencode/*, {temp}opencode-debug-*, {temp}opencode-untracked-*',
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
    },
    // セッション履歴。CLI で一覧・削除する（子要素 = 親なしのセッション）。
    {
        key: 'sessions',
        location: '~/.local/share/opencode/opencode.db',
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
    },
    // 1.x のセッションの行（子要素 = 行が残るデータベース）。
    {
        key: 'legacy-sessions',
        location: '~/.local/share/opencode/opencode*.db',
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
    },
    // -wal と -shm を含めて 1 件にする。
    {
        key: 'next-database',
        location: '~/.local/share/opencode/opencode-next.db',
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
    },
    // ワークスペースのパスごとの行。データベースから一覧・削除する（子要素 = パス）。
    {
        key: 'projects',
        location: '~/.local/share/opencode/opencode.db',
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        confirmWarningKey: 'opencode.cleanup.confirmWarning.projects',
    },
    databaseCompactionCandidate('~/.local/share/opencode/opencode*.db'),
];

// セッション履歴を保存するデータベース（XDG データ領域の opencode.db。OpenCode 2 の正式リリースが使う名前）。
// これが無い環境ではセッション履歴が無いため、セッション用のコマンドを実行せずに候補を出さない。
export const OPENCODE_DATABASE_REL = '.local/share/opencode/opencode.db';

// model の文字列形式（provider/model#variant。variant は省略可）。OpenCode の設定スキーマと同じパターン。
export const OPENCODE_MODEL_PATTERN = '^[^/#]+/[^#]+(?:#[^#]+)?$';

// OpenCode 2 のグローバル設定ファイル（opencode.json / opencode.jsonc）のキー。
// 単一スカラーと model はテーブル編集、配列・マップ・オブジェクトとそのほかの union 型は直接編集。
// enterprise（組織管理）、受け付けるだけで動作に使われないキー（share / username / lsp）、
// TUI 専用の cli.json とバックグラウンドサービスの service.json は対象外。
export const SETTINGS_FIELDS: SettingsFieldSpec[] = [
    // model は provider/model#variant 形式の文字列と { providerID, model, variant } オブジェクトの union。
    // 表では文字列として編集し、オブジェクト形式は文字列表記で示す（変更して保存したときだけ文字列で上書きする）。
    {
        key: 'model',
        path: 'model',
        group: 'model',
        type: 'string',
        pattern: OPENCODE_MODEL_PATTERN,
    },
    {
        key: 'defaultAgent',
        path: 'default_agent',
        group: 'model',
        type: 'string',
        choices: ['build', 'plan'],
        allowCustom: true,
        defaultValue: 'build',
    },
    { key: 'agents', path: 'agents', group: 'model', type: 'directEdit' },
    { key: 'providers', path: 'providers', group: 'model', type: 'directEdit' },
    { key: 'shell', path: 'shell', group: 'behavior', type: 'directEdit', linkTab: 'externalCommands' },
    {
        key: 'update',
        path: 'update',
        group: 'behavior',
        type: 'string',
        choices: ['disable', 'notify', 'auto'],
        defaultValue: 'notify',
    },
    { key: 'snapshots', path: 'snapshots', group: 'behavior', type: 'boolean', defaultOn: true },
    // 未設定時はサーバーのローカルのタイムゾーンを使うため既定値を宣言しない。
    { key: 'timezone', path: 'timezone', group: 'behavior', type: 'string' },
    // 未設定時はサーバーのデータディレクトリ配下（worktree/<プロジェクト ID の先頭 6 文字>/<名前>）を使うため既定値を宣言しない。
    { key: 'worktreeDirectory', path: 'worktree.directory', group: 'behavior', type: 'string' },
    { key: 'websearch', path: 'websearch', group: 'behavior', type: 'directEdit' },
    { key: 'warming', path: 'warming', group: 'behavior', type: 'directEdit' },
    { key: 'formatter', path: 'formatter', group: 'behavior', type: 'directEdit', linkTab: 'externalCommands' },
    { key: 'watcherIgnore', path: 'watcher.ignore', group: 'behavior', type: 'directEdit' },
    { key: 'permissions', path: 'permissions', group: 'permissions', type: 'directEdit', linkTab: 'permissions' },
    { key: 'policies', path: 'policies', group: 'permissions', type: 'directEdit', linkTab: 'permissions' },
    {
        key: 'mcpTimeoutStartup',
        path: 'mcp.timeout.startup',
        group: 'mcp',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 30000,
    },
    {
        key: 'mcpTimeoutCatalog',
        path: 'mcp.timeout.catalog',
        group: 'mcp',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 30000,
    },
    {
        key: 'mcpTimeoutExecution',
        path: 'mcp.timeout.execution',
        group: 'mcp',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 43200000,
    },
    { key: 'mcpServers', path: 'mcp.servers', group: 'mcp', type: 'directEdit' },
    {
        key: 'mediaImageAutoResize',
        path: 'media.image.auto_resize',
        group: 'media',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'mediaImageMaxWidth',
        path: 'media.image.max_width',
        group: 'media',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 2000,
    },
    {
        key: 'mediaImageMaxHeight',
        path: 'media.image.max_height',
        group: 'media',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 2000,
    },
    {
        key: 'mediaImageMaxBase64Bytes',
        path: 'media.image.max_base64_bytes',
        group: 'media',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 5242880,
    },
    {
        key: 'toolOutputMaxLines',
        path: 'tool_output.max_lines',
        group: 'toolOutput',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 2000,
    },
    {
        key: 'toolOutputMaxBytes',
        path: 'tool_output.max_bytes',
        group: 'toolOutput',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 51200,
    },
    { key: 'compactionAuto', path: 'compaction.auto', group: 'compaction', type: 'boolean', defaultOn: true },
    {
        key: 'compactionKeepTokens',
        path: 'compaction.keep.tokens',
        group: 'compaction',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 15000,
    },
    // compaction.buffer は割合の文字列（"20%" など）とトークン数の union。
    { key: 'compactionBuffer', path: 'compaction.buffer', group: 'compaction', type: 'directEdit' },
    { key: 'skills', path: 'skills', group: 'extensions', type: 'directEdit' },
    { key: 'instructions', path: 'instructions', group: 'extensions', type: 'directEdit', linkTab: 'instructions' },
    {
        key: 'commands',
        path: 'commands',
        group: 'extensions',
        type: 'directEdit',
        linkRoute: '/opencode/agent-skill?tab=commands',
    },
    { key: 'references', path: 'references', group: 'extensions', type: 'directEdit' },
    { key: 'plugins', path: 'plugins', group: 'extensions', type: 'directEdit' },
    {
        key: 'experimentalSubagentDepth',
        path: 'experimental.subagent_depth',
        group: 'experimental',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 1,
    },
    { key: 'experimentalTodo', path: 'experimental.todo', group: 'experimental', type: 'boolean', defaultOn: false },
    {
        key: 'experimentalBackgroundCompaction',
        path: 'experimental.background_compaction',
        group: 'experimental',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'experimentalMediaBlob',
        path: 'experimental.media_blob',
        group: 'experimental',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'experimentalSchedules',
        path: 'experimental.schedules',
        group: 'experimental',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'experimentalArtifacts',
        path: 'experimental.artifacts',
        group: 'experimental',
        type: 'boolean',
        defaultOn: false,
    },
    // image_generate は boolean と { model } の union、location_idle_timeout は期間の文字列と false の union。
    {
        key: 'experimentalImageGenerate',
        path: 'experimental.image_generate',
        group: 'experimental',
        type: 'directEdit',
    },
    {
        key: 'experimentalLocationIdleTimeout',
        path: 'experimental.location_idle_timeout',
        group: 'experimental',
        type: 'directEdit',
    },
];
