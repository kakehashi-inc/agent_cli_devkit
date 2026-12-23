import type { CleanupCandidateSpec, PluginCapabilities, SettingsFieldSpec } from '../types';
import { wslCliTest } from '../wsl';

// pi coding agent のエージェントディレクトリ。pi の既定の場所に固定し、PI_CODING_AGENT_DIR や --agent-dir で
// 指定した別の場所は扱わない。
export const PI_AGENT_DIR = '.pi/agent';
// pi の全体設定。設定の項目のほか、パッケージ（packages）、リソースの読み込みの指定（extensions・skills・prompts の
// 配列。extensions の PI_MCP_BUILTIN_EXTENSION への指定は MCP の機能を止める）、セッションの保存先などを持つ。
// pi はこのファイルを厳密な JSON（先頭の BOM は除く）として読み、空のファイルを空の設定として扱う。
// 読めなければファイル全体を使わない。
export const PI_SETTINGS_REL = `${PI_AGENT_DIR}/settings.json`;
// 独自のプロバイダーとモデルの定義。API キーやヘッダーを含み得る。pi は `//` の行コメントと末尾のカンマを許して読む。
export const PI_MODELS_REL = `${PI_AGENT_DIR}/models.json`;
// スキル。SKILL.md のあるフォルダーと、直下の <name>.md を 1 件として読む。
export const PI_SKILLS_REL = `${PI_AGENT_DIR}/skills`;
// プロンプトテンプレート（コマンド）。直下の <name>.md を /<name> として読む。
export const PI_PROMPTS_REL = `${PI_AGENT_DIR}/prompts`;
// ユーザー単位の MCP サーバーの定義。サーバーはルートの mcpServers に並ぶ。
export const PI_MCP_CONFIG_REL = `${PI_AGENT_DIR}/mcp.json`;
export const PI_MCP_SERVERS_KEY = 'mcpServers';
// 無効化した MCP サーバーをエントリごと退避するアプリ専用の sidecar ファイル（pi は読まない）。
export const PI_DISABLED_MCP_REL = `${PI_AGENT_DIR}/mcp-disabled.json`;
// MCP サーバーのエントリの中で、pi 自身の接続の有効・無効を表すキー（false で接続しない）。
export const PI_MCP_ENTRY_ENABLED_KEY = 'enabled';
// pi のパッケージ（settings.json の packages 配列。要素はソースの文字列か { source, ... }）。
export const PI_PACKAGES_KEY = 'packages';
// 無効化したパッケージの要素の退避先（アプリ専用。pi は読まない）。中身は { packages: [...] } と、有効化で元の位置へ
// 戻すための記録 { positions: { <パッケージの同一性>: <無効化した時点の packages の並び> } }。
export const PI_DISABLED_PACKAGES_REL = `${PI_AGENT_DIR}/settings-disabled-packages.json`;
// ローカルの拡張の配置先（エージェントディレクトリの直下の名前）。pi は直下の .ts / .js ファイルと、入口のあるフォルダーを読む。
export const PI_EXTENSIONS_DIR = 'extensions';
// 無効化したローカルの拡張の退避先（アプリ専用。pi は読まない）。
export const PI_DISABLED_EXTENSIONS_DIR = 'extensions-disabled';
// pi の組み込みの MCP の機能の拡張名。settings.json の extensions 配列でこの名前を止める指定（`-builtin:mcp`、
// 一致する `!` のパターン）があり、`+builtin:mcp` で戻していなければ、pi は MCP の機能を読み込まない。
export const PI_MCP_BUILTIN_EXTENSION = 'builtin:mcp';

export const PI_CLI_COMMAND = 'pi';
// アプリが起動する pi に付ける環境変数。pi のパッケージ操作が起動する git が資格情報やホスト鍵の確認を
// 端末で待たずに失敗し、出力に色の制御文字が入らないようにする（値に二重引用符を含めない）。
export const PI_CLI_ENVIRONMENT: Readonly<Record<string, string>> = {
    GIT_TERMINAL_PROMPT: '0',
    GIT_SSH_COMMAND: 'ssh -o BatchMode=yes',
    FORCE_COLOR: '0',
};
// WSL distro の検出は、pi コマンドが見つかり、かつエージェントディレクトリがあることで行う（pi は実行しない）。
export const PI_WSL_CLI_TEST = `${wslCliTest(PI_CLI_COMMAND)} && test -d ~/${PI_AGENT_DIR}`;

export const PI_MCP_CHANNELS = {
    GET_ENVIRONMENTS: 'pi-mcp:get-environments',
    GET_MCP_SERVERS: 'pi-mcp:get-mcp-servers',
    ENABLE: 'pi-mcp:enable-mcp-server',
    DISABLE: 'pi-mcp:disable-mcp-server',
    REORDER: 'pi-mcp:reorder-mcp-servers',
    REORDER_DISABLED: 'pi-mcp:reorder-disabled-mcp-servers',
} as const;

export const PI_SETTINGS_CHANNELS = {
    GET_ENVIRONMENTS: 'pi-settings:get-environments',
    READ: 'pi-settings:read',
    READ_RAW: 'pi-settings:read-raw',
    WRITE: 'pi-settings:write',
    WRITE_RAW: 'pi-settings:write-raw',
} as const;

export const PI_PLUGIN_CHANNELS = {
    GET_ENVIRONMENTS: 'pi-plugin:get-environments',
    LIST: 'pi-plugin:list',
    CATALOG: 'pi-plugin:catalog',
    INSTALL: 'pi-plugin:install',
    INSTALL_SOURCE: 'pi-plugin:install-source',
    UNINSTALL: 'pi-plugin:uninstall',
    SET_ENABLED: 'pi-plugin:set-enabled',
    ADD_MARKETPLACE: 'pi-plugin:add-marketplace',
    REMOVE_MARKETPLACE: 'pi-plugin:remove-marketplace',
} as const;

// pi にカタログとマーケットプレイスは無く、パッケージは `pi install <source>` で直接導入する。
export const PI_PLUGIN_CAPABILITIES: PluginCapabilities = {
    directInstall: true,
    marketplaceRemoteUrl: false,
    catalog: false,
    marketplaceManagement: false,
    packageSource: true,
    sourceHelpKey: 'pi.plugins.sourceHelp',
    sourceFormatsKey: 'pi.plugins.sourceFormats',
};

export const PI_ASSET_CHANNELS = {
    GET_ENVIRONMENTS: 'pi-asset:get-environments',
    LIST: 'pi-asset:list',
    READ_ENTRY: 'pi-asset:read-entry',
    REVEAL_ENTRY: 'pi-asset:reveal-entry',
    DOWNLOAD: 'pi-asset:download',
    INSPECT_UPLOAD: 'pi-asset:inspect-upload',
    UPLOAD: 'pi-asset:upload',
    UPLOAD_FILE: 'pi-asset:upload-file',
    DELETE: 'pi-asset:delete',
} as const;

export const PI_CLEANUP_CHANNELS = {
    GET_ENVIRONMENTS: 'pi-cleanup:get-environments',
    SCAN: 'pi-cleanup:scan',
    DELETE: 'pi-cleanup:delete',
} as const;

// セッションの既定の保存先。直下の --<符号化した作業ディレクトリ>-- のフォルダーに、セッションごとの
// <日時>_<セッション ID>.jsonl を置く。settings.json の sessionDir などで指定した別の場所は扱わない。
export const PI_SESSIONS_REL = `${PI_AGENT_DIR}/sessions`;
// settings.json の、セッションを保存する場所のキー。pi は空の文字列を指定なしとして扱う。
export const PI_SESSION_DIR_KEY = 'sessionDir';
// プロジェクトのフォルダーの信頼の記録。キーは実パスに解決したフォルダーの絶対パス、値は true（信頼する）、
// false（信頼しない）、null（判断なし）。pi は先頭の BOM を除いた厳密な JSON として読み、値が 3 種類以外なら読み込めない。
export const PI_TRUST_REL = `${PI_AGENT_DIR}/trust.json`;
// インストーラーで導入した pi 本体の置き場所。releases/<版> に各版を置き、current-version が使っている版の番号を持つ。
// staging は更新が新しい版を組み立てる場所。
export const PI_INSTALL_REL = `${PI_AGENT_DIR}/install`;

// 子要素をハンドラーかリゾルバで特定する候補のキー。
export const PI_SESSIONS_CLEANUP_KEY = 'sessions';
export const PI_TRUST_RECORDS_CLEANUP_KEY = 'trust-records';
export const PI_OLD_RELEASES_CLEANUP_KEY = 'old-releases';
export const PI_UPDATE_STAGING_CLEANUP_KEY = 'update-staging';
export const PI_TEMP_FILES_CLEANUP_KEY = 'temp-files';

// エージェントディレクトリと OS の一時フォルダのうち、消しても pi が作り直すか使わなくなるだけのものを対象にする。
// location は ~/.pi/agent からの相対パスで、OS の一時フォルダは {temp}... で書く。
// セッション（sessions）は作業ディレクトリのパスごとの行、信頼の記録（trust.json）はキーごとの行として、
// それぞれハンドラーで一覧・削除する。ログとクラッシュの記録は削除だけを行い、中身を表示しない。
// 設定（settings.json・keybindings.json）、資格情報（auth.json・mcp-auth.json・oauth.json.migrated）、
// models.json・mcp.json、スキル・プロンプトテンプレート・拡張・テーマ、npm と Git で導入したパッケージ（npm・git）、
// 使っている版の本体と導入の記録（install の current-version・managed-install.json）、pi が導入する補助ツール（bin）、
// pi が起動時に移すか警告する旧配置（hooks・tools・commands と直下の *.jsonl）、pi のロック（*.lock）、
// アプリ専用の退避先（mcp-disabled.json・settings-disabled-packages.json・extensions-disabled）は対象にしない。
export const CLEANUP_CANDIDATES: CleanupCandidateSpec[] = [
    {
        key: PI_SESSIONS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        confirmWarningKey: 'pi.cleanup.confirmWarning.sessions',
    },
    {
        key: PI_TRUST_RECORDS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        confirmWarningKey: 'pi.cleanup.confirmWarning.trustRecords',
        location: 'trust.json',
    },
    // -e で指定した一時パッケージのキャッシュ。直下は npm（全パッケージで共有する 1 つの npm プロジェクト）と git-<ホスト>。
    { key: 'tmp-extensions', path: 'tmp/extensions', defaultChecked: false, expandable: true, childKind: 'dir' },
    // pi.dev などから取得したプロバイダーごとのモデルの一覧の保存（次の取得で作り直す）。
    { key: 'models-store', path: 'models-store.json', kind: 'file', defaultChecked: false },
    // MCP サーバーのログと、5 MB を超えたときに移した 1 世代前のログ。
    { key: 'mcp-log', path: 'mcp.log', kind: 'file', defaultChecked: false },
    { key: 'mcp-log-old', path: 'mcp.log.1', kind: 'file', defaultChecked: false },
    // /debug の出力（描画行と現在のセッションの全メッセージ）。
    { key: 'debug-log', path: 'pi-debug.log', kind: 'file', defaultChecked: false },
    // 描画の幅を超えた行があったときの全描画行と、PI_TUI_DEBUG_REDRAW=1 のときの再描画の記録。
    { key: 'tui-crash-log', path: 'pi-tui-crash.log', kind: 'file', defaultChecked: false },
    { key: 'tui-debug-log', path: 'pi-tui-debug.log', kind: 'file', defaultChecked: false },
    // 直近 5 件のクラッシュの記録（スタック・作業ディレクトリ・セッションファイルのパスを含む）。
    { key: 'crashes', path: 'crashes.json', kind: 'file', defaultChecked: false },
    // 使っている版（current-version）以外の版の本体。
    {
        key: PI_OLD_RELEASES_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'install/releases',
    },
    {
        key: PI_UPDATE_STAGING_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'install/staging/update-*',
    },
    {
        key: PI_TEMP_FILES_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '{temp}pi-*',
    },
];

// settings.json の項目のうち表で編集できるタイムアウト。pi は数値のほかに "disabled"（0 と同じ）と数字の文字列を受け付ける。
export const PI_TIMEOUT_SETTING_KEYS = ['httpIdleTimeoutMs', 'websocketConnectTimeoutMs'] as const;

// pi 1.8.0 の settings.json（~/.pi/agent/settings.json）のキー。docs/settings.md の表と schemas/settings.schema.json、
// 既定値は pi の SettingsManager の実装に合わせる。単一のスカラーは表で編集し、配列・オブジェクト・型の混在する
// fullscreenWheelScrollLines は直接編集とする。外部コマンドのタブで編集する項目はそのタブへのリンク行にする。
// pi が自分で記録するキー（$schema、lastChangelogVersion、extensionChangelogVersions、trackingId、deviceId）と、
// pi が新しいキーへ移す旧キー（queueMode、websockets、showCacheMissNotices、retry.maxDelayMs）は対象外。
// 既定値が環境変数で変わる項目（showHardwareCursor、terminal.clearOnShrink）と、既定値を持たない項目は既定値を宣言しない。
export const SETTINGS_FIELDS: SettingsFieldSpec[] = [
    { key: 'defaultProvider', path: 'defaultProvider', group: 'model', type: 'string' },
    { key: 'defaultModel', path: 'defaultModel', group: 'model', type: 'string' },
    {
        key: 'defaultThinkingLevel',
        path: 'defaultThinkingLevel',
        group: 'model',
        type: 'string',
        choices: ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
        defaultValue: 'medium',
    },
    { key: 'modelThinkingLevels', path: 'modelThinkingLevels', group: 'model', type: 'directEdit' },
    { key: 'thinkingBudgets', path: 'thinkingBudgets', group: 'model', type: 'directEdit' },
    { key: 'enabledModels', path: 'enabledModels', group: 'model', type: 'directEdit' },
    { key: 'hideThinkingBlock', path: 'hideThinkingBlock', group: 'model', type: 'boolean', defaultOn: false },
    { key: 'noticesCacheMisses', path: 'notices.cacheMisses', group: 'model', type: 'boolean', defaultOn: false },
    { key: 'noticesCacheWarming', path: 'notices.cacheWarming', group: 'model', type: 'boolean', defaultOn: false },
    {
        key: 'noticesCompactionCosts',
        path: 'notices.compactionCosts',
        group: 'model',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'noticesReasoningDrops',
        path: 'notices.reasoningDrops',
        group: 'model',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'cacheWarming',
        path: 'cacheWarming',
        group: 'model',
        type: 'string',
        choices: ['off', 'streaming', 'idle'],
        defaultValue: 'idle',
    },
    {
        key: 'steeringMode',
        path: 'steeringMode',
        group: 'interaction',
        type: 'string',
        choices: ['all', 'one-at-a-time'],
        defaultValue: 'one-at-a-time',
    },
    {
        key: 'followUpMode',
        path: 'followUpMode',
        group: 'interaction',
        type: 'string',
        choices: ['all', 'one-at-a-time'],
        defaultValue: 'one-at-a-time',
    },
    {
        key: 'externalEditor',
        path: 'externalEditor',
        group: 'interaction',
        type: 'directEdit',
        linkTab: 'externalCommands',
    },
    {
        key: 'doubleEscapeAction',
        path: 'doubleEscapeAction',
        group: 'interaction',
        type: 'string',
        choices: ['tree', 'fork', 'none'],
        defaultValue: 'tree',
    },
    {
        key: 'treeFilterMode',
        path: 'treeFilterMode',
        group: 'interaction',
        type: 'string',
        choices: ['default', 'no-tools', 'user-only', 'labeled-only', 'all'],
        defaultValue: 'default',
    },
    {
        key: 'defaultProjectTrust',
        path: 'defaultProjectTrust',
        group: 'interaction',
        type: 'string',
        choices: ['ask', 'always', 'never'],
        defaultValue: 'ask',
    },
    { key: 'defaultTools', path: 'defaultTools', group: 'tools', type: 'directEdit' },
    {
        key: 'codemodeMode',
        path: 'codemode.mode',
        group: 'tools',
        type: 'string',
        choices: ['on', 'only'],
        defaultValue: 'on',
    },
    {
        key: 'codemodeInlineBudget',
        path: 'codemode.inlineBudget',
        group: 'tools',
        type: 'number',
        min: 0,
        defaultValue: 3000,
    },
    // pi はこの場所へセッションを保存する。アプリはこの指定に従わず、~/.pi/agent の既定の場所だけを扱う。
    { key: 'sessionDir', path: 'sessionDir', group: 'sessions', type: 'string' },
    {
        key: 'sessionShareDestination',
        path: 'sessionShareDestination',
        group: 'sessions',
        type: 'string',
        choices: ['auto', 'gist', 'radius'],
        defaultValue: 'auto',
    },
    { key: 'compactionEnabled', path: 'compaction.enabled', group: 'compaction', type: 'boolean', defaultOn: true },
    {
        key: 'compactionReserveTokens',
        path: 'compaction.reserveTokens',
        group: 'compaction',
        type: 'number',
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        integer: true,
        defaultValue: 16384,
    },
    {
        key: 'compactionKeepRecentTokens',
        path: 'compaction.keepRecentTokens',
        group: 'compaction',
        type: 'number',
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        integer: true,
        defaultValue: 20000,
    },
    { key: 'compactionModelOverrides', path: 'compaction.modelOverrides', group: 'compaction', type: 'directEdit' },
    {
        key: 'branchSummaryReserveTokens',
        path: 'branchSummary.reserveTokens',
        group: 'branchSummary',
        type: 'number',
        defaultValue: 16384,
    },
    {
        key: 'branchSummarySkipPrompt',
        path: 'branchSummary.skipPrompt',
        group: 'branchSummary',
        type: 'boolean',
        defaultOn: false,
    },
    // 組み込みのテーマのほか、独自のテーマの名前と「ライト/ダーク」の組を受け付ける。
    {
        key: 'theme',
        path: 'theme',
        group: 'display',
        type: 'string',
        choices: ['system', 'dark', 'light'],
        allowCustom: true,
        defaultValue: 'system',
    },
    {
        key: 'quietStartup',
        path: 'quietStartup',
        group: 'display',
        type: 'enum',
        enumChoices: [
            { value: false, labelKey: 'false' },
            { value: 'header', labelKey: 'header' },
            { value: true, labelKey: 'true' },
        ],
    },
    {
        key: 'tuiMode',
        path: 'tuiMode',
        group: 'display',
        type: 'string',
        choices: ['regular', 'fullscreen'],
        defaultValue: 'fullscreen',
    },
    {
        key: 'fullscreenExitOutput',
        path: 'fullscreenExitOutput',
        group: 'display',
        type: 'string',
        choices: ['transcript', 'resume-hint'],
        defaultValue: 'transcript',
    },
    {
        key: 'fullscreenScrollbar',
        path: 'fullscreenScrollbar',
        group: 'display',
        type: 'string',
        choices: ['auto', 'always', 'hidden'],
        defaultValue: 'auto',
    },
    {
        key: 'fullscreenCopyOnSelect',
        path: 'fullscreenCopyOnSelect',
        group: 'display',
        type: 'boolean',
        defaultOn: true,
    },
    // "auto" と 1 から 100 の数値の混在。
    { key: 'fullscreenWheelScrollLines', path: 'fullscreenWheelScrollLines', group: 'display', type: 'directEdit' },
    {
        key: 'editorPaddingX',
        path: 'editorPaddingX',
        group: 'display',
        type: 'number',
        min: 0,
        max: 3,
        integer: true,
        defaultValue: 0,
    },
    {
        key: 'outputPad',
        path: 'outputPad',
        group: 'display',
        type: 'enum',
        enumChoices: [
            { value: 0, labelKey: 'zero' },
            { value: 1, labelKey: 'one' },
        ],
        defaultValue: 1,
    },
    {
        key: 'autocompleteMaxVisible',
        path: 'autocompleteMaxVisible',
        group: 'display',
        type: 'number',
        min: 3,
        max: 20,
        integer: true,
        defaultValue: 5,
    },
    { key: 'showHardwareCursor', path: 'showHardwareCursor', group: 'display', type: 'boolean' },
    { key: 'terminalShowImages', path: 'terminal.showImages', group: 'display', type: 'boolean', defaultOn: true },
    {
        key: 'terminalImageWidthCells',
        path: 'terminal.imageWidthCells',
        group: 'display',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 60,
    },
    { key: 'terminalClearOnShrink', path: 'terminal.clearOnShrink', group: 'display', type: 'boolean' },
    {
        key: 'terminalShowTerminalProgress',
        path: 'terminal.showTerminalProgress',
        group: 'display',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'terminalHyperlinks',
        path: 'terminal.hyperlinks',
        group: 'display',
        type: 'enum',
        enumChoices: [
            { value: 'auto', labelKey: 'auto' },
            { value: true, labelKey: 'true' },
            { value: false, labelKey: 'false' },
        ],
        defaultValue: 'auto',
    },
    {
        key: 'terminalImages',
        path: 'terminal.images',
        group: 'display',
        type: 'enum',
        enumChoices: [
            { value: 'auto', labelKey: 'auto' },
            { value: 'kitty', labelKey: 'kitty' },
            { value: 'iterm2', labelKey: 'iterm2' },
            { value: false, labelKey: 'false' },
        ],
        defaultValue: 'auto',
    },
    {
        key: 'terminalTrueColor',
        path: 'terminal.trueColor',
        group: 'display',
        type: 'enum',
        enumChoices: [
            { value: 'auto', labelKey: 'auto' },
            { value: true, labelKey: 'true' },
            { value: false, labelKey: 'false' },
        ],
        defaultValue: 'auto',
    },
    { key: 'imagesAutoResize', path: 'images.autoResize', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'imagesBlockImages', path: 'images.blockImages', group: 'display', type: 'boolean', defaultOn: false },
    // 既定値は空白 2 文字で、表の既定値の表示では見分けられないため宣言しない。
    { key: 'markdownCodeBlockIndent', path: 'markdown.codeBlockIndent', group: 'display', type: 'string' },
    {
        key: 'markdownMermaid',
        path: 'markdown.mermaid',
        group: 'display',
        type: 'string',
        choices: ['off', 'final', 'streaming'],
        defaultValue: 'streaming',
    },
    {
        key: 'transport',
        path: 'transport',
        group: 'network',
        type: 'string',
        choices: ['auto', 'sse', 'websocket', 'websocket-cached'],
        defaultValue: 'auto',
    },
    { key: 'httpProxy', path: 'httpProxy', group: 'network', type: 'string' },
    {
        key: 'httpIdleTimeoutMs',
        path: 'httpIdleTimeoutMs',
        group: 'network',
        type: 'number',
        min: 0,
        defaultValue: 300000,
    },
    {
        key: 'websocketConnectTimeoutMs',
        path: 'websocketConnectTimeoutMs',
        group: 'network',
        type: 'number',
        min: 0,
        defaultValue: 15000,
    },
    { key: 'retryEnabled', path: 'retry.enabled', group: 'network', type: 'boolean', defaultOn: true },
    { key: 'retryMaxRetries', path: 'retry.maxRetries', group: 'network', type: 'number', defaultValue: 3 },
    { key: 'retryBaseDelayMs', path: 'retry.baseDelayMs', group: 'network', type: 'number', defaultValue: 2000 },
    {
        key: 'retryMaxAgentDelayMs',
        path: 'retry.maxAgentDelayMs',
        group: 'network',
        type: 'number',
        defaultValue: 60000,
    },
    // 未設定時は httpIdleTimeoutMs の値を使うため既定値を宣言しない。
    { key: 'retryProviderTimeoutMs', path: 'retry.provider.timeoutMs', group: 'network', type: 'number' },
    {
        key: 'retryProviderMaxRetries',
        path: 'retry.provider.maxRetries',
        group: 'network',
        type: 'number',
        defaultValue: 0,
    },
    {
        key: 'retryProviderMaxRetryDelayMs',
        path: 'retry.provider.maxRetryDelayMs',
        group: 'network',
        type: 'number',
        defaultValue: 60000,
    },
    { key: 'shellPath', path: 'shellPath', group: 'shell', type: 'directEdit', linkTab: 'externalCommands' },
    {
        key: 'shellCommandPrefix',
        path: 'shellCommandPrefix',
        group: 'shell',
        type: 'directEdit',
        linkTab: 'externalCommands',
    },
    { key: 'npmCommand', path: 'npmCommand', group: 'shell', type: 'directEdit', linkTab: 'externalCommands' },
    {
        key: 'selfUpdateCommand',
        path: 'selfUpdateCommand',
        group: 'shell',
        type: 'directEdit',
        linkTab: 'externalCommands',
    },
    { key: 'packages', path: 'packages', group: 'resources', type: 'directEdit' },
    { key: 'extensions', path: 'extensions', group: 'resources', type: 'directEdit' },
    // 文字列の配列だけを扱う（オブジェクトの形は pi が配列へ移す旧形式）。
    { key: 'skills', path: 'skills', group: 'resources', type: 'directEdit' },
    { key: 'prompts', path: 'prompts', group: 'resources', type: 'directEdit' },
    { key: 'themes', path: 'themes', group: 'resources', type: 'directEdit' },
    {
        key: 'enableSkillCommands',
        path: 'enableSkillCommands',
        group: 'resources',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'collapseChangelog', path: 'collapseChangelog', group: 'updates', type: 'boolean', defaultOn: false },
    { key: 'enableAnalytics', path: 'enableAnalytics', group: 'updates', type: 'boolean', defaultOn: false },
    {
        key: 'warningsAnthropicExtraUsage',
        path: 'warnings.anthropicExtraUsage',
        group: 'updates',
        type: 'boolean',
        defaultOn: true,
    },
];
