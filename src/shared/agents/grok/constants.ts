// ============================================================
// Grok 固有の定数・IPC チャンネル・レジストリ
// ------------------------------------------------------------
// Grok CLI (Grok Build, @xai-official/grok) を対象とする。
// 対象は ~/.grok 配下のみ（共有の ~/.agents/skills や、Grok が互換読み込みする
// ~/.claude 系の設定には一切触れない）。
// ============================================================
import type {
    AssetKind,
    CleanupCandidateSpec,
    OtherCleanupItem,
    PluginCapabilities,
    SettingsFieldSpec,
} from '../types';
import { databaseCompactionCandidate } from '../databaseCompaction';

// ============================================================
// Grok のパス（すべて HOME 相対、区切りは '/'）
// ============================================================

// Grok CLI のデータディレクトリ（~/.grok）
export const GROK_DIR = '.grok';
// Grok 設定ファイル（~/.grok/config.toml）
export const GROK_CONFIG_REL = `${GROK_DIR}/config.toml`;
// 無効化した MCP の退避先（~/.grok/config-disabled-mcp.toml）。無効化した TOML ブロックを保持する。
export const GROK_DISABLED_MCP_REL = `${GROK_DIR}/config-disabled-mcp.toml`;
// カスタムエージェントのディレクトリ（~/.grok/agents、直下の *.md のみ・非再帰）
export const GROK_AGENTS_REL = `${GROK_DIR}/agents`;
// ユーザースキルのディレクトリ（~/.grok/skills、<skill>/SKILL.md）
export const GROK_SKILLS_REL = `${GROK_DIR}/skills`;
// AssetKind → 親ディレクトリ（HOME 相対）
export const ASSET_PARENT_REL: Record<AssetKind, string> = {
    agents: GROK_AGENTS_REL,
    skills: GROK_SKILLS_REL,
};

// WSL distro に Grok CLI が導入されているかの判定コマンド（bash -lc で実行）。
export const GROK_WSL_CLI_TEST = `test -d ~/${GROK_DIR}`;

// ============================================================
// IPC チャンネル
// ============================================================

// Grok MCP 管理用
export const GROK_MCP_CHANNELS = {
    GET_ENVIRONMENTS: 'grok-mcp:get-environments',
    GET_MCP_SERVERS: 'grok-mcp:get-mcp-servers',
    ENABLE: 'grok-mcp:enable-mcp-server',
    DISABLE: 'grok-mcp:disable-mcp-server',
    REORDER: 'grok-mcp:reorder-mcp-servers',
    REORDER_DISABLED: 'grok-mcp:reorder-disabled-mcp-servers',
} as const;

// Grok Agent・Skill 管理用
export const GROK_ASSET_CHANNELS = {
    GET_ENVIRONMENTS: 'grok-asset:get-environments',
    LIST: 'grok-asset:list',
    READ_ENTRY: 'grok-asset:read-entry',
    REVEAL_ENTRY: 'grok-asset:reveal-entry',
    DOWNLOAD: 'grok-asset:download',
    INSPECT_UPLOAD: 'grok-asset:inspect-upload',
    UPLOAD: 'grok-asset:upload',
    UPLOAD_MD: 'grok-asset:upload-md',
    DELETE: 'grok-asset:delete',
} as const;

// Grok クリーンアップ用
export const GROK_CLEANUP_CHANNELS = {
    GET_ENVIRONMENTS: 'grok-cleanup:get-environments',
    SCAN: 'grok-cleanup:scan',
    DELETE: 'grok-cleanup:delete',
    GET_OTHER_ENVIRONMENTS: 'grok-cleanup:get-other-environments',
    SCAN_OTHER: 'grok-cleanup:scan-other',
    DELETE_OTHER: 'grok-cleanup:delete-other',
} as const;

// Grok 設定（config.toml）管理用
export const GROK_CONFIG_CHANNELS = {
    GET_ENVIRONMENTS: 'grok-config:get-environments',
    READ: 'grok-config:read',
    READ_RAW: 'grok-config:read-raw',
    WRITE: 'grok-config:write',
    WRITE_RAW: 'grok-config:write-raw',
} as const;

// Grok プラグイン管理用
export const GROK_PLUGIN_CHANNELS = {
    GET_ENVIRONMENTS: 'grok-plugin:get-environments',
    LIST: 'grok-plugin:list',
    CATALOG: 'grok-plugin:catalog',
    INSTALL: 'grok-plugin:install',
    INSTALL_FROM_SOURCE: 'grok-plugin:install-from-source',
    UNINSTALL: 'grok-plugin:uninstall',
    SET_ENABLED: 'grok-plugin:set-enabled',
    ADD_MARKETPLACE: 'grok-plugin:add-marketplace',
    REMOVE_MARKETPLACE: 'grok-plugin:remove-marketplace',
} as const;

// ============================================================
// プラグイン管理
// ============================================================

// ヘッドレス実行する CLI コマンド名
export const GROK_CLI_COMMAND = 'grok';

// 組み込みマーケットプレイス（初回起動時に自動登録される。削除ボタンを無効化する）
export const GROK_BUILTIN_MARKETPLACES = ['xAI Official'];

// マーケットプレイスの Git キャッシュ（~/.grok/marketplace-cache/<hash>/。Grok が必要時に再取得する）
export const GROK_MARKETPLACE_CACHE_REL = `${GROK_DIR}/marketplace-cache`;

// マーケットプレイスのインデックス（カタログ）ファイル。Grok が読む優先順に並べる。
export const GROK_MARKETPLACE_INDEX_FILES = [
    '.grok-plugin/marketplace.json',
    '.grok-plugin/plugin.json',
    '.claude-plugin/marketplace.json',
    '.claude-plugin/plugin.json',
];

// Claude 由来の外部マーケットプレイスのうち、プラグイン追加ダイアログで
// インストール元として選択を許可するもの（公式のみ）。ユーザーが Claude 用に追加した
// 外部マーケットは Grok のインストール元として提示しない。
export const GROK_SELECTABLE_EXTERNAL_MARKETPLACES = ['claude-plugins-official'];

// GUI の機能出し分け。
// - directInstall=true: `grok plugin install <git URL | owner/repo | ローカルパス>` で
//   個別リポジトリから 1 コマンドで直接インストールできる（@ref / #subdir 対応）。
// - marketplaceRemoteUrl=false: marketplace.json への直接 URL 指定は非対応。
export const GROK_PLUGIN_CAPABILITIES: PluginCapabilities = {
    directInstall: true,
    sourceHelpKey: 'pluginManager.sourceHelpDirect',
    marketplaceRemoteUrl: false,
    catalog: true,
    marketplaceManagement: true,
    packageSource: false,
};

// ============================================================
// クリーンアップ候補
// ============================================================

// セッションの候補キー。新しい保存先（~/.grok/agent-host と ~/.grok/daemon/run/<プロファイル>）と ~/.grok/sessions のセッションを、
// ワークスペースのパスごとにまとめた子要素にする。
export const GROK_SESSIONS_CLEANUP_KEY = 'sessions';
// プロジェクト記録の候補キー。~/.grok/trusted_folders.toml の [folders.<key>] をパスごとにまとめた子要素にする。
export const GROK_PROJECT_RECORDS_CLEANUP_KEY = 'project-records';
// プロジェクト別の許可の候補キー。~/.grok/sessions/<符号化したパス> の permission*.toml と sandbox_grants.toml を
// パスごとにまとめた子要素にする。
export const GROK_PROJECT_GRANTS_CLEANUP_KEY = 'project-grants';
// プロジェクトメモリの候補キー。~/.grok/memory-v2/workspaces/<スコープ> と同名の ~/.grok/memory/<スコープ> を
// スコープごとの子要素にする。
export const GROK_PROJECT_MEMORY_CLEANUP_KEY = 'project-memory';

// 旧バージョンの候補キー。どれも現行版を確実に見分けられるときだけ、現行版以外を子要素にする。
// - BIN: ~/.grok/bin の grok-<version> 形式のうち最新以外のファイルと、更新時に退避された実行ファイル
//   （名前に .old か .stale が付くものと、.rollback.bak で終わるもの）。起動用の grok / grok.exe とその参照先は残す。
// - RUNTIME: ~/.grok/runtime/<sha256> のうち、現行の実行ファイルに埋め込まれていない sha256 のフォルダーと付随物。
// - DOWNLOADS: ~/.grok/downloads の実行ファイル。bin のリンクの実体は残す。Windows の bin は複製なので、すべてが対象になる。
// - GIT: Windows の %LOCALAPPDATA%\grok\git/<version> のうち最新以外。
export const GROK_OLD_VERSION_CLEANUP_KEYS = {
    BIN: 'bin-old-versions',
    RUNTIME: 'runtime-old-versions',
    DOWNLOADS: 'downloads',
    GIT: 'git-old-versions',
} as const;

// ~/.grok に Grok のプロセスが残す、名前で見分けるファイルの候補キー。
// - DAEMON_LOGS: 新しい保存先の daemon-logs の中のログと、daemon-exits の中の終了の記録。
// - DAEMON_LOCKS: 新しい保存先の daemon-<PID>.sock.lock。
// - SANDBOX_BLOCKED: ~/.grok 直下の sandbox-blocked.<PID>。
// - LEGACY_BLOBS: 新しい保存先の blobs.sqlite と付随物。
// - SERVICE_FILES: バックグラウンドサービスの作業フォルダー・ロック・取得したデータの控えと、~/.grok/process-records。
// - SEARCH_CORRUPT: ~/.grok/sessions の session_search*.corrupt.*。Grok が退避した、壊れた検索の索引。
export const GROK_LEFTOVER_CLEANUP_KEYS = {
    DAEMON_LOGS: 'daemon-logs',
    DAEMON_LOCKS: 'daemon-locks',
    SANDBOX_BLOCKED: 'sandbox-blocked',
    LEGACY_BLOBS: 'legacy-blobs',
    SERVICE_FILES: 'service-files',
    SEARCH_CORRUPT: 'search-index-corrupt',
} as const;

// OS の一時フォルダ（Windows は %TEMP%、Linux・WSL は /tmp と $TMPDIR）直下の、実行ユーザー所有の Grok 一時物だけを
// 扱う特別候補のキー（子要素は候補ごとのリゾルバで特定する）。
// - GOAL_SCRATCH: ゴールモードの作業フォルダ grok-goal-<12 桁 hex>。
// - SNAPSHOT_INDEX: スナップショット用の一時 Git インデックス grok-snapshot-index-<pid>-<ns>-<seq>（.lock を含む）。
// - VIDEO_FRAMES: 動画フレーム抽出用フォルダ grok-video-<pid>-<ns>。
// - EDITOR_FILES: 外部エディタ・トランスクリプト表示用の grok-prompt-<uuid>.md / grok-transcript-<uuid>.md|.ansi。
// - EDIT_FILES: ファイル編集のツールが書き出した grok-edit-*。
// - GIT_WORK: Git の取得に使う作業フォルダ grok-git-*。
// - WORKSPACES: 一時的な作業場所 grok-workspace-ephemeral-* と grok-thin-*。
// - SEARCH_FILES: 検索のツールが書き出した grok-cursor-rg-*。
// cursor-bash-state-*、cursor-hooks-*、cursorignore-utf8-* は、Cursor が作ったものと見分けられないため対象外。
export const GROK_TEMP_CLEANUP_KEYS = {
    GOAL_SCRATCH: 'temp-goal-scratch',
    SNAPSHOT_INDEX: 'temp-snapshot-index',
    VIDEO_FRAMES: 'temp-video-frames',
    EDITOR_FILES: 'temp-editor-files',
    EDIT_FILES: 'temp-edit-files',
    GIT_WORK: 'temp-git-work',
    WORKSPACES: 'temp-workspaces',
    SEARCH_FILES: 'temp-search-files',
} as const;

// クリーンアップ候補（~/.grok 配下、%LOCALAPPDATA%\grok と OS の一時フォルダ）。
// 対象は履歴／メモリ／ログ／診断データ／キャッシュ／旧バージョンの実行ファイル／一時ファイルのみ。
// 次は設定・資産・実行中の作業領域のため対象外:
// config.toml / config-disabled-mcp.toml / auth.json / settings.json / agents / skills / hooks / hooks-paths /
// rules / personas / roles / commands / workflows / plugins / installed-plugins / plugin-data /
// bundled・bundles・managed-skills（Grok が管理する同梱資産）/ worktrees / worktree_pool / worktrees.db の行
// （セッションの git ワークツリー）/ upload_queue / 現行版の実行ファイルと実行環境 /
// 各種状態ファイル（version.json / agent_id / active_sessions.json / ~/.grok 直下の *.lock など）。
// location は ~/.grok からの相対パスで書き、別の場所だけを ~/ か {temp} から始める。
// sessions、プロジェクト記録、プロジェクト別の許可の子要素はワークスペースのパスごと、プロジェクトメモリの子要素は
// スコープごとの行にする。
// デフォルトはすべてチェック OFF（ユーザーが明示的に選択する）。
export const CLEANUP_CANDIDATES: CleanupCandidateSpec[] = [
    {
        key: GROK_SESSIONS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'agent-host, daemon/run, sessions',
        confirmWarningKey: 'grok.cleanup.confirmWarning.sessions',
    },
    {
        key: GROK_PROJECT_RECORDS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'trusted_folders.toml',
        confirmWarningKey: 'grok.cleanup.confirmWarning.projectRecords',
    },
    {
        key: GROK_PROJECT_GRANTS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'sessions/*/permission*.toml, sandbox_grants.toml',
        confirmWarningKey: 'grok.cleanup.confirmWarning.projectGrants',
    },
    {
        key: GROK_PROJECT_MEMORY_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'memory-v2/workspaces',
        confirmWarningKey: 'grok.cleanup.confirmWarning.projectMemory',
    },
    { key: 'memory-v2', defaultChecked: false },
    { key: 'memory', defaultChecked: false },
    { key: 'plans', defaultChecked: false },
    { key: 'dashboard', defaultChecked: false },
    { key: 'last-copy', defaultChecked: false, kind: 'file', path: 'last-copy.txt' },
    { key: 'ai-tracking', defaultChecked: false },
    { key: 'sandbox-events', defaultChecked: false, kind: 'file', path: 'sessions/sandbox-events.jsonl' },
    { key: 'logs', defaultChecked: false },
    { key: 'debug', defaultChecked: false },
    {
        key: GROK_LEFTOVER_CLEANUP_KEYS.DAEMON_LOGS,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'agent-host/daemon-logs, agent-host/daemon-exits, daemon/run',
    },
    { key: 'leader-log', defaultChecked: false, kind: 'file', path: 'leader.log' },
    { key: 'leader-log-rotated', defaultChecked: false, kind: 'file', path: 'leader.log.1' },
    { key: 'memtrace', defaultChecked: false },
    { key: 'crash', defaultChecked: false },
    { key: 'trace-exports', defaultChecked: false },
    { key: 'marketplace-cache', defaultChecked: false },
    { key: 'docs', defaultChecked: false },
    { key: 'indexes', defaultChecked: false },
    { key: 'vendor', defaultChecked: false },
    {
        key: GROK_LEFTOVER_CLEANUP_KEYS.SEARCH_CORRUPT,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'sessions/session_search*.corrupt.*',
    },
    {
        key: GROK_LEFTOVER_CLEANUP_KEYS.LEGACY_BLOBS,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'agent-host/blobs.sqlite, daemon/run',
    },
    {
        key: GROK_LEFTOVER_CLEANUP_KEYS.DAEMON_LOCKS,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'agent-host/daemon-*.sock.lock, daemon/run',
    },
    {
        key: GROK_LEFTOVER_CLEANUP_KEYS.SERVICE_FILES,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'agent-host, daemon/run, process-records',
    },
    {
        key: GROK_LEFTOVER_CLEANUP_KEYS.SANDBOX_BLOCKED,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'sandbox-blocked.*',
    },
    {
        key: 'active-sessions-corrupt',
        defaultChecked: false,
        kind: 'file',
        path: 'active_sessions.json.corrupt',
    },
    {
        key: GROK_OLD_VERSION_CLEANUP_KEYS.BIN,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        path: 'bin',
    },
    {
        key: GROK_OLD_VERSION_CLEANUP_KEYS.RUNTIME,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'runtime',
    },
    { key: GROK_OLD_VERSION_CLEANUP_KEYS.DOWNLOADS, defaultChecked: false, expandable: true, childKind: 'file' },
    {
        key: GROK_OLD_VERSION_CLEANUP_KEYS.GIT,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '~/AppData/Local/grok/git',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.GOAL_SCRATCH,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '{temp}grok-goal-*',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.SNAPSHOT_INDEX,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '{temp}grok-snapshot-index-*',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.VIDEO_FRAMES,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '{temp}grok-video-*',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.EDITOR_FILES,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '{temp}grok-prompt-*, grok-transcript-*',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.EDIT_FILES,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '{temp}grok-edit-*',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.GIT_WORK,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '{temp}grok-git-*',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.WORKSPACES,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '{temp}grok-workspace-ephemeral-*, grok-thin-*',
    },
    {
        key: GROK_TEMP_CLEANUP_KEYS.SEARCH_FILES,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '{temp}grok-cursor-rg-*',
    },
    databaseCompactionCandidate('agent-host, daemon/run, sessions, worktrees.db'),
];

// 「その他のツール」クリーンアップ項目の registry（~/.grok 配下ではないもの）。
// targetPath / requiresPath はすべて HOME 相対。
export const OTHER_CLEANUP_ITEMS: OtherCleanupItem[] = [
    {
        key: 'serena-projects',
        action: 'yaml-list-clear',
        targetPath: '.serena/serena_config.yml',
        yamlKey: 'projects',
        metricKind: 'count',
        requiresPath: '.serena/serena_config.yml',
        defaultChecked: false,
        group: 'serena',
    },
    {
        key: 'serena-logs',
        action: 'dir-delete',
        targetPath: '.serena/logs',
        metricKind: 'size',
        requiresPath: '.serena/logs',
        defaultChecked: false,
        group: 'serena',
    },
];

// ============================================================
// Grok 設定（config.toml）編集レジストリ
// ============================================================

// モデル ID の候補（公式ドキュメントに載る ID。リモートカタログやカスタムモデルの ID も入力できる）。
const MODEL_CHOICES = ['grok-4.7', 'grok-4.6', 'grok-4.5', 'grok-build'];
// 組み込みカラーテーマ（ui.theme / ui.auto_*_theme の候補）。
const THEME_CHOICES = ['groknight', 'grokday', 'tokyonight', 'rosepine-moon', 'oscura-midnight', 'terminal'];
// 外部 OpenTelemetry の送信プロトコル / 出力先。
const OTEL_PROTOCOL_CHOICES = ['http/protobuf', 'grpc'];
const OTEL_EXPORTER_CHOICES = ['otlp', 'console', 'none'];

// config.toml の設定項目 registry。公式の設定リファレンス（docs.x.ai/build/settings/reference と
// 26-config-reference.md）、公式ソース、公式 changelog（x.ai/changelog/build）に準拠する。
// path はドット区切りキー（ネストは該当 [table] に書き込む）。配列・マップ・動的テーブル・型混在値は
// directEdit として一覧へ表示するだけでテーブル保存から除外する。
export const SETTINGS_FIELDS: SettingsFieldSpec[] = [
    // === モデル ===
    {
        key: 'modelsDefault',
        path: 'models.default',
        group: 'model',
        type: 'string',
        choices: MODEL_CHOICES,
        allowCustom: true,
    },
    {
        key: 'modelsWebSearch',
        path: 'models.web_search',
        group: 'model',
        type: 'string',
        choices: MODEL_CHOICES,
        allowCustom: true,
    },
    {
        key: 'modelsDefaultReasoningEffort',
        path: 'models.default_reasoning_effort',
        group: 'model',
        type: 'string',
        choices: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
        allowCustom: true,
    },
    {
        key: 'modelsSessionSummary',
        path: 'models.session_summary',
        group: 'model',
        type: 'string',
        choices: MODEL_CHOICES,
        allowCustom: true,
    },
    {
        key: 'modelsImageDescription',
        path: 'models.image_description',
        group: 'model',
        type: 'string',
        choices: MODEL_CHOICES,
        allowCustom: true,
    },
    {
        key: 'modelsPromptSuggestion',
        path: 'models.prompt_suggestion',
        group: 'model',
        type: 'string',
        choices: MODEL_CHOICES,
        allowCustom: true,
    },
    { key: 'modelsAgentType', path: 'models.agent_type', group: 'model', type: 'string' },
    { key: 'modelsTemperature', path: 'models.temperature', group: 'model', type: 'number', min: 0, max: 2 },
    { key: 'modelsTopP', path: 'models.top_p', group: 'model', type: 'number', min: 0, max: 1 },
    {
        key: 'modelsMaxCompletionTokens',
        path: 'models.max_completion_tokens',
        group: 'model',
        type: 'number',
        min: 1,
        integer: true,
    },
    { key: 'modelsMaxRetries', path: 'models.max_retries', group: 'model', type: 'number', min: 0, integer: true },
    {
        key: 'modelsRateLimitRetryThreshold',
        path: 'models.rate_limit_retry_threshold',
        group: 'model',
        type: 'number',
        min: 1,
        integer: true,
    },
    {
        key: 'modelsSubagentRateLimitMaxAttempts',
        path: 'models.subagent_rate_limit_max_attempts',
        group: 'model',
        type: 'number',
        min: 0,
        max: 32,
        integer: true,
        defaultValue: 8,
    },
    {
        key: 'modelsInferenceIdleTimeoutSecs',
        path: 'models.inference_idle_timeout_secs',
        group: 'model',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 600,
    },
    { key: 'modelsStreamToolCalls', path: 'models.stream_tool_calls', group: 'model', type: 'boolean' },
    { key: 'agentName', path: 'agent.name', group: 'model', type: 'string' },
    { key: 'agentDefinition', path: 'agent.definition', group: 'model', type: 'string' },
    { key: 'agentSystemPromptLabel', path: 'agent.system_prompt_label', group: 'model', type: 'string' },
    {
        key: 'promptSuggestionsMaxOutputTokens',
        path: 'prompt_suggestions.max_output_tokens',
        group: 'model',
        type: 'number',
        min: 16,
        max: 256,
        integer: true,
        defaultValue: 64,
    },
    {
        key: 'promptSuggestionsTemperature',
        path: 'prompt_suggestions.temperature',
        group: 'model',
        type: 'number',
        min: 0,
        defaultValue: 0.2,
    },
    {
        key: 'promptSuggestionsReasoningEffort',
        path: 'prompt_suggestions.reasoning_effort',
        group: 'model',
        type: 'string',
        choices: ['none', 'minimal', 'low', 'medium', 'high'],
    },
    {
        key: 'longReasoningReminderEnabled',
        path: 'long_reasoning_reminder.enabled',
        group: 'model',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'longReasoningReminderTokens',
        path: 'long_reasoning_reminder.tokens',
        group: 'model',
        type: 'number',
        min: 100,
        max: 200000,
        integer: true,
        defaultValue: 1000,
    },
    {
        key: 'longReasoningReminderDelay',
        path: 'long_reasoning_reminder.delay',
        group: 'model',
        type: 'number',
        min: 0,
        max: 10,
        integer: true,
        defaultValue: 1,
    },
    { key: 'modelsExtraHeaders', path: 'models.extra_headers', group: 'model', type: 'directEdit' },
    { key: 'modelsAllowedModels', path: 'models.allowed_models', group: 'model', type: 'directEdit' },
    { key: 'modelsHiddenModels', path: 'models.hidden_models', group: 'model', type: 'directEdit' },
    { key: 'modelsDisabledModels', path: 'models.disabled_models', group: 'model', type: 'directEdit' },
    { key: 'customModels', path: 'model.<id>', group: 'model', type: 'directEdit' },
    { key: 'modelProviders', path: 'model_providers.<name>', group: 'model', type: 'directEdit' },

    // === セキュリティ・動作 ===
    // sandbox.profile はカスタムプロファイル名も指定できる。
    {
        key: 'sandboxProfile',
        path: 'sandbox.profile',
        group: 'security',
        type: 'string',
        choices: ['off', 'workspace', 'devbox', 'read-only', 'strict'],
        allowCustom: true,
        defaultValue: 'off',
    },
    {
        key: 'sandboxAutoAllowBash',
        path: 'sandbox.auto_allow_bash',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'toolsRespectGitignore',
        path: 'tools.respect_gitignore',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'toolsDisableZdrIncompatibleTools',
        path: 'tools.disable_zdr_incompatible_tools',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'toolsetFileToolset',
        path: 'toolset.file_toolset',
        group: 'security',
        type: 'string',
        choices: ['standard', 'hashline'],
        defaultValue: 'standard',
    },
    {
        key: 'toolsetBashTimeoutSecs',
        path: 'toolset.bash.timeout_secs',
        group: 'security',
        type: 'number',
        min: 0,
        exclusiveMin: true,
        defaultValue: 120,
    },
    {
        key: 'toolsetBashOutputByteLimit',
        path: 'toolset.bash.output_byte_limit',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 20000,
    },
    {
        key: 'toolsetBashMaxTimeoutSecs',
        path: 'toolset.bash.max_timeout_secs',
        group: 'security',
        type: 'number',
        min: 0,
        exclusiveMin: true,
        defaultValue: 36000,
    },
    {
        key: 'toolsetBashAutoBackground',
        path: 'toolset.bash.auto_background_on_timeout',
        group: 'security',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'toolsetBashLoginShellCapture',
        path: 'toolset.bash.login_shell_capture',
        group: 'security',
        type: 'boolean',
    },
    {
        key: 'toolsetWebFetchProxyEndpoint',
        path: 'toolset.web_fetch.proxy_endpoint',
        group: 'security',
        type: 'string',
    },
    // 26-config-reference の表にはないが、05-configuration に記載があり本体が読むキー。
    {
        key: 'toolsetWebFetchAllowLocal',
        path: 'toolset.web_fetch.allow_local',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    // 26-config-reference の表にはないが、05-configuration に記載があり本体が読むキー。
    {
        key: 'toolsetAskUserQuestionTimeoutEnabled',
        path: 'toolset.ask_user_question.timeout_enabled',
        group: 'security',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'toolsetAskUserQuestionTimeoutSecs',
        path: 'toolset.ask_user_question.timeout_secs',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 1800,
    },
    {
        key: 'toolsMediaGenMaxParallelImageGenCalls',
        path: 'tools.media_gen.max_parallel_image_gen_calls',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 8,
    },
    {
        key: 'toolsMediaGenMaxParallelVideoGenCalls',
        path: 'tools.media_gen.max_parallel_video_gen_calls',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 4,
    },
    { key: 'disableWebSearch', path: 'disable_web_search', group: 'security', type: 'boolean' },
    {
        key: 'sessionAutoCompactThreshold',
        path: 'session.auto_compact_threshold_percent',
        group: 'security',
        type: 'number',
        min: 0,
        max: 100,
        integer: true,
        defaultValue: 85,
    },
    { key: 'sessionLoadEnvrc', path: 'session.load_envrc', group: 'security', type: 'boolean', defaultOn: true },
    {
        key: 'storageCleanupTtlDays',
        path: 'storage.cleanup_ttl_days',
        group: 'security',
        type: 'number',
        min: 0,
        integer: true,
    },
    { key: 'autoModeEnabled', path: 'auto_mode.enabled', group: 'security', type: 'boolean' },
    { key: 'defaultAutoMode', path: 'default_auto_mode', group: 'security', type: 'boolean', defaultOn: false },
    {
        key: 'doomLoopRecoveryEnabled',
        path: 'doom_loop_recovery.enabled',
        group: 'security',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'pathNotFoundHints', path: 'path_not_found_hints', group: 'security', type: 'boolean', defaultOn: false },
    {
        key: 'harnessDisableWorkspaceTeleport',
        path: 'harness.disable_workspace_teleport',
        group: 'security',
        type: 'boolean',
    },
    { key: 'subagentsEnabled', path: 'subagents.enabled', group: 'security', type: 'boolean', defaultOn: true },
    {
        key: 'subagentsLimitBehavior',
        path: 'subagents.limit_behavior',
        group: 'security',
        type: 'string',
        choices: ['queue', 'fail'],
        defaultValue: 'queue',
    },
    {
        key: 'subagentsMaxConcurrent',
        path: 'subagents.max_concurrent',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 32,
    },
    {
        key: 'subagentsMaxDepth',
        path: 'subagents.max_depth',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 1,
    },
    // 26-config-reference の表にはないが、05-configuration に記載があり本体が読むキー。
    {
        key: 'subagentsSamplingLimit',
        path: 'subagents.sampling_limit',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
    },
    {
        key: 'mcpMaxOutputBytes',
        path: 'mcp.max_output_bytes',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
    },
    {
        key: 'shellEnvPolicyInherit',
        path: 'shell_environment_policy.inherit',
        group: 'security',
        type: 'string',
        choices: ['all', 'core', 'none'],
        defaultValue: 'all',
    },
    {
        key: 'shellEnvPolicyIgnoreDefaultExcludes',
        path: 'shell_environment_policy.ignore_default_excludes',
        group: 'security',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'toolsetWebFetchAllowedDomains',
        path: 'toolset.web_fetch.allowed_domains',
        group: 'security',
        type: 'directEdit',
    },
    {
        key: 'toolsetWebSearchAllowedDomains',
        path: 'toolset.web_search.allowed_domains',
        group: 'security',
        type: 'directEdit',
    },
    {
        key: 'toolsetWebSearchExcludedDomains',
        path: 'toolset.web_search.excluded_domains',
        group: 'security',
        type: 'directEdit',
    },
    { key: 'toolsZdrVideoOutputS3', path: 'tools.zdr_video_output_s3', group: 'security', type: 'directEdit' },
    { key: 'mcpServers', path: 'mcp_servers.<name>', group: 'security', type: 'directEdit' },
    { key: 'disabledMcpServers', path: 'disabled_mcp_servers', group: 'security', type: 'directEdit' },
    { key: 'disabledMcpTools', path: 'disabled_mcp_tools', group: 'security', type: 'directEdit' },
    { key: 'permission', path: 'permission', group: 'security', type: 'directEdit', linkTab: 'permissions' },
    { key: 'hooks', path: 'hooks.<event>', group: 'security', type: 'directEdit', linkTab: 'hooks' },
    {
        key: 'shellEnvPolicyExclude',
        path: 'shell_environment_policy.exclude',
        group: 'security',
        type: 'directEdit',
    },
    {
        key: 'shellEnvPolicyIncludeOnly',
        path: 'shell_environment_policy.include_only',
        group: 'security',
        type: 'directEdit',
    },
    { key: 'shellEnvPolicySet', path: 'shell_environment_policy.set', group: 'security', type: 'directEdit' },
    { key: 'subagentsToggle', path: 'subagents.toggle', group: 'security', type: 'directEdit' },
    { key: 'subagentsModels', path: 'subagents.models', group: 'security', type: 'directEdit' },
    // 26-config-reference の表にはないが、16-subagents に記載があり本体が読むキー。
    { key: 'subagentsRoles', path: 'subagents.roles', group: 'security', type: 'directEdit' },
    { key: 'subagentsPersonas', path: 'subagents.personas', group: 'security', type: 'directEdit' },

    // === メモリ ===
    { key: 'memoryEnabled', path: 'memory.enabled', group: 'memory', type: 'boolean', defaultOn: false },
    { key: 'memoryV2Enabled', path: 'memory_v2.enabled', group: 'memory', type: 'boolean', defaultOn: false },
    {
        key: 'memoryV2BatchDreamEnabled',
        path: 'memory_v2.batch_dream_enabled',
        group: 'memory',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'memoryV2BatchDreamMaxRunSecs',
        path: 'memory_v2.batch_dream_max_run_secs',
        group: 'memory',
        type: 'number',
        min: 60,
        max: 3600,
        integer: true,
        defaultValue: 1800,
    },
    {
        key: 'memoryV2BatchDreamMaxCallsPerBatch',
        path: 'memory_v2.batch_dream_max_calls_per_batch',
        group: 'memory',
        type: 'number',
        min: 2,
        max: 16,
        integer: true,
        defaultValue: 6,
    },
    {
        key: 'memoryV2BatchDreamMaxBatchNoteBytes',
        path: 'memory_v2.batch_dream_max_batch_note_bytes',
        group: 'memory',
        type: 'number',
        min: 16384,
        max: 262144,
        integer: true,
        defaultValue: 98304,
    },
    {
        key: 'memoryV2ArchivedRetentionDays',
        path: 'memory_v2.archived_retention_days',
        group: 'memory',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 30,
    },
    {
        key: 'memoryV2JobRetentionDays',
        path: 'memory_v2.job_retention_days',
        group: 'memory',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 14,
    },

    // === 表示・CLI ===
    { key: 'cliAutoUpdate', path: 'cli.auto_update', group: 'cli', type: 'boolean', defaultOn: true },
    {
        key: 'cliChannel',
        path: 'cli.channel',
        group: 'cli',
        type: 'string',
        choices: ['stable', 'alpha', 'enterprise'],
        allowCustom: true,
        defaultValue: 'stable',
    },
    { key: 'cliShowTips', path: 'cli.show_tips', group: 'cli', type: 'boolean', defaultOn: true },
    { key: 'cliUseLeader', path: 'cli.use_leader', group: 'cli', type: 'boolean' },
    { key: 'cliNpmRegistry', path: 'cli.npm_registry', group: 'cli', type: 'string' },
    { key: 'cliMinimumVersion', path: 'cli.minimum_version', group: 'cli', type: 'string' },
    { key: 'cliMaximumVersion', path: 'cli.maximum_version', group: 'cli', type: 'string' },
    { key: 'cliRequiredMinimumVersion', path: 'cli.required_minimum_version', group: 'cli', type: 'string' },
    { key: 'cliRequiredMaximumVersion', path: 'cli.required_maximum_version', group: 'cli', type: 'string' },
    // cli.worktree_type は Grove 用の綴り（grove / copy など）も受け付ける。
    {
        key: 'cliWorktreeType',
        path: 'cli.worktree_type',
        group: 'cli',
        type: 'string',
        choices: ['linked', 'standalone', 'git'],
        allowCustom: true,
    },
    { key: 'cliSessionPickerGrouped', path: 'cli.session_picker_grouped', group: 'cli', type: 'boolean' },
    { key: 'cliSessionRegistry', path: 'cli.session_registry', group: 'cli', type: 'boolean' },
    {
        key: 'hintsNewSessionWorktreeMode',
        path: 'hints.new_session_worktree_mode',
        group: 'cli',
        type: 'string',
        choices: ['ask', 'always', 'never'],
        defaultValue: 'never',
    },
    {
        key: 'hintsForkWorktreeMode',
        path: 'hints.fork_worktree_mode',
        group: 'cli',
        type: 'string',
        choices: ['ask', 'always', 'never'],
        defaultValue: 'ask',
    },
    // 26-config-reference の表にはないが、05-configuration に記載があり本体が読むキー。
    {
        key: 'hintsMemoryModalFullscreen',
        path: 'hints.memory_modal_fullscreen',
        group: 'cli',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'dashboardEnabled', path: 'dashboard.enabled', group: 'cli', type: 'boolean', defaultOn: true },
    {
        key: 'dashboardGrouping',
        path: 'dashboard.grouping',
        group: 'cli',
        type: 'string',
        choices: ['state', 'directory'],
        defaultValue: 'state',
    },
    { key: 'uiCompactMode', path: 'ui.compact_mode', group: 'cli', type: 'boolean', defaultOn: false },
    {
        key: 'uiScreenMode',
        path: 'ui.screen_mode',
        group: 'cli',
        type: 'string',
        choices: ['fullscreen', 'minimal'],
        defaultValue: 'fullscreen',
    },
    {
        key: 'uiTimestamps',
        path: 'ui.timestamps',
        group: 'cli',
        type: 'string',
        choices: ['off', 'minimal', 'on'],
        defaultValue: 'on',
    },
    { key: 'uiShowTimeline', path: 'ui.show_timeline', group: 'cli', type: 'boolean', defaultOn: false },
    {
        key: 'uiToolCallDensity',
        path: 'ui.tool_call_density',
        group: 'cli',
        type: 'string',
        choices: ['detailed', 'compact-shells', 'compact-ungrouped', 'compact-grouped', 'compact-all-grouped'],
        defaultValue: 'compact-all-grouped',
    },
    {
        key: 'uiTheme',
        path: 'ui.theme',
        group: 'cli',
        type: 'string',
        choices: ['auto', ...THEME_CHOICES],
        allowCustom: true,
        defaultValue: 'groknight',
    },
    {
        key: 'uiAutoDarkTheme',
        path: 'ui.auto_dark_theme',
        group: 'cli',
        type: 'string',
        choices: THEME_CHOICES,
        allowCustom: true,
        defaultValue: 'groknight',
    },
    {
        key: 'uiAutoLightTheme',
        path: 'ui.auto_light_theme',
        group: 'cli',
        type: 'string',
        choices: THEME_CHOICES,
        allowCustom: true,
        defaultValue: 'grokday',
    },
    {
        key: 'uiRenderMermaid',
        path: 'ui.render_mermaid',
        group: 'cli',
        type: 'string',
        choices: ['auto', 'on', 'off'],
        defaultValue: 'auto',
    },
    {
        key: 'uiRememberToolApprovals',
        path: 'ui.remember_tool_approvals',
        group: 'cli',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'uiShowThinkingBlocks', path: 'ui.show_thinking_blocks', group: 'cli', type: 'boolean', defaultOn: true },
    { key: 'uiPromptSuggestions', path: 'ui.prompt_suggestions', group: 'cli', type: 'boolean', defaultOn: true },
    {
        key: 'uiScrollSpeed',
        path: 'ui.scroll_speed',
        group: 'cli',
        type: 'number',
        min: 1,
        max: 100,
        integer: true,
        defaultValue: 50,
    },
    {
        key: 'uiScrollMode',
        path: 'ui.scroll_mode',
        group: 'cli',
        type: 'string',
        choices: ['auto', 'wheel', 'trackpad'],
        defaultValue: 'auto',
    },
    { key: 'uiScrollLines', path: 'ui.scroll_lines', group: 'cli', type: 'number', min: 1, max: 10, integer: true },
    { key: 'uiInvertScroll', path: 'ui.invert_scroll', group: 'cli', type: 'boolean', defaultOn: false },
    {
        key: 'uiKeepTextSelection',
        path: 'ui.keep_text_selection',
        group: 'cli',
        type: 'string',
        choices: ['flash', 'hold', 'word_select'],
        defaultValue: 'flash',
    },
    {
        key: 'uiMaxThoughtsWidth',
        path: 'ui.max_thoughts_width',
        group: 'cli',
        type: 'number',
        min: 40,
        max: 500,
        integer: true,
        defaultValue: 120,
    },
    { key: 'uiForkSecondaryModel', path: 'ui.fork_secondary_model', group: 'cli', type: 'string' },
    { key: 'uiYolo', path: 'ui.yolo', group: 'cli', type: 'boolean', defaultOn: false },
    {
        key: 'uiPermissionMode',
        path: 'ui.permission_mode',
        group: 'cli',
        type: 'string',
        choices: ['default', 'ask', 'auto', 'always-approve'],
        defaultValue: 'ask',
    },
    {
        key: 'uiDefaultSelectedPermission',
        path: 'ui.default_selected_permission',
        group: 'cli',
        type: 'string',
        choices: ['always_allow_all_sessions', 'allow_command_always', 'allow_once', 'reject'],
        defaultValue: 'allow_once',
    },
    { key: 'uiPageFlipOnSend', path: 'ui.page_flip_on_send', group: 'cli', type: 'boolean', defaultOn: true },
    {
        key: 'uiConfirmBeforeRewind',
        path: 'ui.confirm_before_rewind',
        group: 'cli',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'uiDashboardPreview', path: 'ui.dashboard_preview', group: 'cli', type: 'boolean', defaultOn: true },
    {
        key: 'uiFollowUpBehavior',
        path: 'ui.follow_up_behavior',
        group: 'cli',
        type: 'string',
        choices: ['queue', 'steer'],
        defaultValue: 'queue',
    },
    {
        key: 'keysVim',
        path: 'keys.vim',
        group: 'cli',
        type: 'string',
        choices: ['off', 'nav'],
        defaultValue: 'off',
    },
    {
        key: 'uiHunkTrackerMode',
        path: 'ui.hunk_tracker_mode',
        group: 'cli',
        type: 'string',
        choices: ['agent_only', 'all_dirty', 'off'],
        defaultValue: 'agent_only',
    },
    {
        key: 'uiVoiceCaptureMode',
        path: 'ui.voice_capture_mode',
        group: 'cli',
        type: 'string',
        choices: ['toggle', 'hold'],
        defaultValue: 'hold',
    },
    { key: 'uiVoiceKeybindEnabled', path: 'ui.voice_keybind_enabled', group: 'cli', type: 'boolean', defaultOn: true },
    { key: 'uiVoiceSttLanguage', path: 'ui.voice_stt_language', group: 'cli', type: 'string' },
    {
        key: 'uiMouseReportingToggle',
        path: 'ui.mouse_reporting_toggle',
        group: 'cli',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'uiCancelSubagentsOnTurnCancel',
        path: 'ui.cancel_subagents_on_turn_cancel',
        group: 'cli',
        type: 'string',
        choices: ['ask', 'always_stop', 'always_continue'],
        defaultValue: 'ask',
    },
    { key: 'uiCursorBlink', path: 'ui.cursor_blink', group: 'cli', type: 'boolean' },
    {
        key: 'uiCombineQueuedPrompts',
        path: 'ui.combine_queued_prompts',
        group: 'cli',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'uiStatusLineType', path: 'ui.status_line.type', group: 'cli', type: 'directEdit', linkTab: 'statusLine' },
    { key: 'uiStatusLineItems', path: 'ui.status_line.items', group: 'cli', type: 'directEdit', linkTab: 'statusLine' },
    {
        key: 'uiStatusLineCommand',
        path: 'ui.status_line.command',
        group: 'cli',
        type: 'directEdit',
        linkTab: 'statusLine',
    },
    {
        key: 'uiStatusLinePadding',
        path: 'ui.status_line.padding',
        group: 'cli',
        type: 'directEdit',
        linkTab: 'statusLine',
    },
    {
        key: 'uiStatusLineRefreshInterval',
        path: 'ui.status_line.refresh_interval',
        group: 'cli',
        type: 'directEdit',
        linkTab: 'statusLine',
    },
    { key: 'voiceLanguage', path: 'voice.language', group: 'cli', type: 'string' },
    { key: 'voiceApiBase', path: 'voice.api_base', group: 'cli', type: 'string' },
    { key: 'voiceSampleRate', path: 'voice.sample_rate', group: 'cli', type: 'number', min: 1, integer: true },
    { key: 'uiContextualHints', path: 'ui.contextual_hints', group: 'cli', type: 'directEdit' },
    { key: 'uiDisplayRefresh', path: 'ui.display_refresh', group: 'cli', type: 'directEdit' },
    // 26-config-reference の表にはないが、05-configuration に記載があり本体が読むキー。
    { key: 'uiNotifications', path: 'ui.notifications', group: 'cli', type: 'directEdit', linkTab: 'externalCommands' },
    { key: 'cliGrove', path: 'cli.grove', group: 'cli', type: 'directEdit' },
    { key: 'cliGroveWorktree', path: 'cli.grove_worktree', group: 'cli', type: 'directEdit' },
    { key: 'worktreeAutoGc', path: 'worktree.auto_gc', group: 'cli', type: 'directEdit' },
    { key: 'versionOverrides', path: 'version_overrides', group: 'cli', type: 'directEdit' },

    // === 機能 ===
    { key: 'featuresWebFetch', path: 'features.web_fetch', group: 'features', type: 'boolean', defaultOn: false },
    { key: 'featuresRemoteFetch', path: 'features.remote_fetch', group: 'features', type: 'boolean', defaultOn: true },
    { key: 'featuresLspTools', path: 'features.lsp_tools', group: 'features', type: 'boolean', defaultOn: false },
    { key: 'featuresWriteFile', path: 'features.write_file', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresAskUserQuestion',
        path: 'features.ask_user_question',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresBackendTools',
        path: 'features.backend_tools',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresImageGen', path: 'features.image_gen', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresImageGenModelOverride',
        path: 'features.image_gen_model_override',
        group: 'features',
        type: 'string',
    },
    {
        key: 'featuresImageEditModelOverride',
        path: 'features.image_edit_model_override',
        group: 'features',
        type: 'string',
    },
    { key: 'featuresVideoGen', path: 'features.video_gen', group: 'features', type: 'boolean', defaultOn: true },
    { key: 'featuresVoiceMode', path: 'features.voice_mode', group: 'features', type: 'boolean', defaultOn: true },
    // features.telemetry は真偽値と文字列（session_metrics / off）の両方を受け付ける。
    {
        key: 'featuresTelemetry',
        path: 'features.telemetry',
        group: 'features',
        type: 'enum',
        enumChoices: [
            { value: true, labelKey: 'enabled' },
            { value: 'session_metrics', labelKey: 'sessionMetrics' },
            { value: false, labelKey: 'disabled' },
            { value: 'off', labelKey: 'off' },
        ],
    },
    { key: 'featuresFeedback', path: 'features.feedback', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresFeedbackTraceCard',
        path: 'features.feedback_trace_card',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresTwoPassCompaction',
        path: 'features.two_pass_compaction',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresCompactionMode',
        path: 'features.compaction_mode',
        group: 'features',
        type: 'string',
        choices: ['summary', 'transcript', 'segments'],
        defaultValue: 'segments',
    },
    {
        key: 'featuresCompactionDetail',
        path: 'features.compaction_detail',
        group: 'features',
        type: 'string',
        choices: ['none', 'minimal', 'balanced', 'verbose'],
        defaultValue: 'verbose',
    },
    {
        key: 'featuresCompactionToolChoice',
        path: 'features.compaction_tool_choice',
        group: 'features',
        type: 'string',
    },
    {
        key: 'featuresCompactionVerbatimInput',
        path: 'features.compaction_verbatim_input',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresSessionRecap',
        path: 'features.session_recap',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresSessionSearch',
        path: 'features.session_search',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresTurnSummary',
        path: 'features.turn_summary',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresTitleRefresh', path: 'features.title_refresh', group: 'features', type: 'boolean' },
    {
        key: 'featuresCancelRewind',
        path: 'features.cancel_rewind',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresAutoWake', path: 'features.auto_wake', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresActiveAgentMessages',
        path: 'features.active_agent_messages',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresSubagentModelInheritance',
        path: 'features.subagent_model_inheritance',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresSubagentWorktreeSnapshot',
        path: 'features.subagent_worktree_snapshot',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    // 26-config-reference の表にはないが、公式 changelog（1.0.67）に記載があるキー。
    {
        key: 'featuresWorktreeInheritsMainApprovals',
        path: 'features.worktree_inherits_main_approvals',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresSupportPermission',
        path: 'features.support_permission',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresRememberMode',
        path: 'features.remember_mode',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresNonGitWarning',
        path: 'features.non_git_warning',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresMcpAutoRestart',
        path: 'features.mcp_auto_restart',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresMcpLivenessWatchers',
        path: 'features.mcp_liveness_watchers',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresMcpPushServerStatus',
        path: 'features.mcp_push_server_status',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresMcpRecursiveConfigWatch',
        path: 'features.mcp_recursive_config_watch',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresDock', path: 'features.dock', group: 'features', type: 'boolean', defaultOn: false },
    {
        key: 'featuresTerminalTheme',
        path: 'features.terminal_theme',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresFileAcceleration',
        path: 'features.file_acceleration',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'fileAccelerationRoutes', path: 'file_acceleration.routes', group: 'features', type: 'string' },
    { key: 'featuresCampaigns', path: 'features.campaigns', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresZdrAccessEnabled',
        path: 'features.zdr_access_enabled',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'workflowsEnabled', path: 'workflows.enabled', group: 'features', type: 'boolean', defaultOn: true },
    { key: 'goalEnabled', path: 'goal.enabled', group: 'features', type: 'boolean', defaultOn: true },
    { key: 'relayEnabled', path: 'relay.enabled', group: 'features', type: 'boolean' },
    // features.codebase_indexing は真偽値と glob 配列の両方を受け付ける。
    {
        key: 'featuresCodebaseIndexing',
        path: 'features.codebase_indexing',
        group: 'features',
        type: 'directEdit',
    },

    // === 拡張・互換 ===
    { key: 'compatCursorSkills', path: 'compat.cursor.skills', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatCursorRules', path: 'compat.cursor.rules', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatCursorAgents', path: 'compat.cursor.agents', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatCursorMcps', path: 'compat.cursor.mcps', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatCursorHooks', path: 'compat.cursor.hooks', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatClaudeSkills', path: 'compat.claude.skills', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatClaudeRules', path: 'compat.claude.rules', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatClaudeAgents', path: 'compat.claude.agents', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatClaudeMcps', path: 'compat.claude.mcps', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatClaudeHooks', path: 'compat.claude.hooks', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatCodexSkills', path: 'compat.codex.skills', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'compatCodexHooks', path: 'compat.codex.hooks', group: 'extensions', type: 'boolean', defaultOn: true },
    { key: 'marketplaceRequireSha', path: 'marketplace.require_sha', group: 'extensions', type: 'boolean' },
    // cursor_worker.* は公式の文書になく、本体の設定項目（CursorWorkerConfig）として読まれるキー。
    {
        key: 'cursorWorkerAutoStart',
        path: 'cursor_worker.auto_start',
        group: 'extensions',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'cursorWorkerName', path: 'cursor_worker.name', group: 'extensions', type: 'string' },
    {
        key: 'cursorWorkerMaxAgents',
        path: 'cursor_worker.max_agents',
        group: 'extensions',
        type: 'number',
        min: 1,
        integer: true,
    },
    {
        key: 'cursorWorkerAnyRepo',
        path: 'cursor_worker.any_repo',
        group: 'extensions',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'cursorWorkerHubUrl', path: 'cursor_worker.hub_url', group: 'extensions', type: 'string' },
    {
        key: 'cursorWorkerRewriteShellOutput',
        path: 'cursor_worker.rewrite_shell_output',
        group: 'extensions',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'skillsPaths', path: 'skills.paths', group: 'extensions', type: 'directEdit' },
    { key: 'skillsDisabled', path: 'skills.disabled', group: 'extensions', type: 'directEdit' },
    // 26-config-reference の表にはないが、05-configuration に記載があり本体が読むキー。
    { key: 'skillsIgnore', path: 'skills.ignore', group: 'extensions', type: 'directEdit' },
    { key: 'pathsExtraRuleDirs', path: 'paths.extra_rule_dirs', group: 'extensions', type: 'directEdit' },
    { key: 'pluginsPaths', path: 'plugins.paths', group: 'extensions', type: 'directEdit' },
    { key: 'pluginsDisabled', path: 'plugins.disabled', group: 'extensions', type: 'directEdit' },
    { key: 'pluginsEnabled', path: 'plugins.enabled', group: 'extensions', type: 'directEdit' },
    { key: 'marketplaceSources', path: 'marketplace.sources', group: 'extensions', type: 'directEdit' },
    { key: 'cursorWorkerWorkerDirs', path: 'cursor_worker.worker_dirs', group: 'extensions', type: 'directEdit' },

    // === テレメトリ・診断 ===
    { key: 'telemetryTraceUpload', path: 'telemetry.trace_upload', group: 'telemetry', type: 'boolean' },
    // 次の 3 件は 26-config-reference の表にはないが、05-configuration に記載があり本体が読むキー。
    { key: 'telemetryMixpanelEnabled', path: 'telemetry.mixpanel_enabled', group: 'telemetry', type: 'boolean' },
    { key: 'telemetryEventsUrl', path: 'telemetry.events_url', group: 'telemetry', type: 'string' },
    { key: 'telemetryEventsApiKey', path: 'telemetry.events_api_key', group: 'telemetry', type: 'string' },
    {
        key: 'telemetryOtelEnabled',
        path: 'telemetry.otel_enabled',
        group: 'telemetry',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'telemetryOtelEndpoint', path: 'telemetry.otel_endpoint', group: 'telemetry', type: 'string' },
    { key: 'telemetryOtelLogsEndpoint', path: 'telemetry.otel_logs_endpoint', group: 'telemetry', type: 'string' },
    {
        key: 'telemetryOtelMetricsEndpoint',
        path: 'telemetry.otel_metrics_endpoint',
        group: 'telemetry',
        type: 'string',
    },
    {
        key: 'telemetryOtelProtocol',
        path: 'telemetry.otel_protocol',
        group: 'telemetry',
        type: 'string',
        choices: OTEL_PROTOCOL_CHOICES,
        defaultValue: 'http/protobuf',
    },
    {
        key: 'telemetryOtelLogsProtocol',
        path: 'telemetry.otel_logs_protocol',
        group: 'telemetry',
        type: 'string',
        choices: OTEL_PROTOCOL_CHOICES,
    },
    {
        key: 'telemetryOtelMetricsProtocol',
        path: 'telemetry.otel_metrics_protocol',
        group: 'telemetry',
        type: 'string',
        choices: OTEL_PROTOCOL_CHOICES,
    },
    {
        key: 'telemetryOtelMetricsExporter',
        path: 'telemetry.otel_metrics_exporter',
        group: 'telemetry',
        type: 'string',
        choices: OTEL_EXPORTER_CHOICES,
        defaultValue: 'none',
    },
    {
        key: 'telemetryOtelLogsExporter',
        path: 'telemetry.otel_logs_exporter',
        group: 'telemetry',
        type: 'string',
        choices: OTEL_EXPORTER_CHOICES,
        defaultValue: 'none',
    },
    {
        key: 'telemetryOtelTimeout',
        path: 'telemetry.otel_timeout',
        group: 'telemetry',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 10000,
    },
    {
        key: 'telemetryOtelMetricExportInterval',
        path: 'telemetry.otel_metric_export_interval',
        group: 'telemetry',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 60000,
    },
    {
        key: 'telemetryOtelMetricsIncludeSessionId',
        path: 'telemetry.otel_metrics_include_session_id',
        group: 'telemetry',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'telemetryOtelLogUserPrompts',
        path: 'telemetry.otel_log_user_prompts',
        group: 'telemetry',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'telemetryOtelLogAssistantResponses',
        path: 'telemetry.otel_log_assistant_responses',
        group: 'telemetry',
        type: 'boolean',
    },
    {
        key: 'telemetryOtelLogToolDetails',
        path: 'telemetry.otel_log_tool_details',
        group: 'telemetry',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'telemetryOtelLogToolContent',
        path: 'telemetry.otel_log_tool_content',
        group: 'telemetry',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'telemetryOtelCertificate', path: 'telemetry.otel_certificate', group: 'telemetry', type: 'string' },
    {
        key: 'telemetryOtelLogsCertificate',
        path: 'telemetry.otel_logs_certificate',
        group: 'telemetry',
        type: 'string',
    },
    {
        key: 'telemetryOtelMetricsCertificate',
        path: 'telemetry.otel_metrics_certificate',
        group: 'telemetry',
        type: 'string',
    },
    {
        key: 'telemetryOtelClientCertificate',
        path: 'telemetry.otel_client_certificate',
        group: 'telemetry',
        type: 'string',
    },
    { key: 'telemetryOtelClientKey', path: 'telemetry.otel_client_key', group: 'telemetry', type: 'string' },
    {
        key: 'telemetryOtelLogsClientCertificate',
        path: 'telemetry.otel_logs_client_certificate',
        group: 'telemetry',
        type: 'string',
    },
    {
        key: 'telemetryOtelLogsClientKey',
        path: 'telemetry.otel_logs_client_key',
        group: 'telemetry',
        type: 'string',
    },
    {
        key: 'telemetryOtelMetricsClientCertificate',
        path: 'telemetry.otel_metrics_client_certificate',
        group: 'telemetry',
        type: 'string',
    },
    {
        key: 'telemetryOtelMetricsClientKey',
        path: 'telemetry.otel_metrics_client_key',
        group: 'telemetry',
        type: 'string',
    },
    { key: 'diagnosticsErrorReporting', path: 'diagnostics.error_reporting', group: 'telemetry', type: 'boolean' },
    {
        key: 'diagnosticsCrashHandler',
        path: 'diagnostics.crash_handler',
        group: 'telemetry',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'harnessWaitForUploads',
        path: 'harness.wait_for_uploads',
        group: 'telemetry',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'feedbackUserCommand',
        path: 'feedback.user.command',
        group: 'telemetry',
        type: 'directEdit',
        linkTab: 'externalCommands',
    },
    { key: 'feedbackUserEmail', path: 'feedback.user.email', group: 'telemetry', type: 'directEdit' },
    { key: 'feedbackUserName', path: 'feedback.user.name', group: 'telemetry', type: 'directEdit' },
];

// ui.timestamps の registry キーと、その on/off を写す旧キー（Grok が書き込みのたびに同期する）。
export const GROK_TIMESTAMPS_FIELD_KEY = 'uiTimestamps';
export const GROK_LEGACY_SHOW_TIMESTAMPS_PATH = 'ui.show_timestamps';
