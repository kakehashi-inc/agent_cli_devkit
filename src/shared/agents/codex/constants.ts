// ============================================================
// Codex 固有の定数・IPC チャンネル・レジストリ
// ============================================================
import { databaseCompactionCandidate } from '../databaseCompaction';
import type {
    AssetKind,
    CleanupCandidateSpec,
    OtherCleanupItem,
    PluginCapabilities,
    SettingsFieldSpec,
} from '../types';

// ============================================================
// Codex のパス（すべて HOME 相対、区切りは '/'）
// ============================================================

// Codex CLI のデータディレクトリ（~/.codex）
export const CODEX_DIR = '.codex';
// Codex 設定ファイル（~/.codex/config.toml）
export const CODEX_CONFIG_REL = `${CODEX_DIR}/config.toml`;
// 無効化した MCP の退避先（~/.codex/config-disabled-mcp.toml）。無効化した TOML ブロックを保持する。
export const CODEX_DISABLED_MCP_REL = `${CODEX_DIR}/config-disabled-mcp.toml`;
// カスタムエージェントのディレクトリ（~/.codex/agents、*.toml）
export const CODEX_AGENTS_REL = `${CODEX_DIR}/agents`;
// ユーザースキルのディレクトリ（~/.agents/skills、<skill>/SKILL.md）
export const AGENTS_SKILLS_REL = '.agents/skills';
// AssetKind → 親ディレクトリ（HOME 相対）
export const ASSET_PARENT_REL: Record<AssetKind, string> = {
    agents: CODEX_AGENTS_REL,
    skills: AGENTS_SKILLS_REL,
};

// WSL distro に Codex CLI が導入されているかの判定コマンド（bash -lc で実行）。
export const CODEX_WSL_CLI_TEST = `test -d ~/${CODEX_DIR}`;

// ============================================================
// IPC チャンネル
// ============================================================

// Codex MCP 管理用
export const CODEX_MCP_CHANNELS = {
    GET_ENVIRONMENTS: 'codex-mcp:get-environments',
    GET_MCP_SERVERS: 'codex-mcp:get-mcp-servers',
    ENABLE: 'codex-mcp:enable-mcp-server',
    DISABLE: 'codex-mcp:disable-mcp-server',
    REORDER: 'codex-mcp:reorder-mcp-servers',
    REORDER_DISABLED: 'codex-mcp:reorder-disabled-mcp-servers',
} as const;

// Codex Agent・Skill 管理用
export const CODEX_ASSET_CHANNELS = {
    GET_ENVIRONMENTS: 'codex-asset:get-environments',
    LIST: 'codex-asset:list',
    READ_ENTRY: 'codex-asset:read-entry',
    REVEAL_ENTRY: 'codex-asset:reveal-entry',
    DOWNLOAD: 'codex-asset:download',
    INSPECT_UPLOAD: 'codex-asset:inspect-upload',
    UPLOAD: 'codex-asset:upload',
    UPLOAD_FILE: 'codex-asset:upload-file',
    DELETE: 'codex-asset:delete',
    IS_GIT_AVAILABLE: 'codex-asset:is-git-available',
    LIST_OFFICIAL_SKILLS: 'codex-asset:list-official-skills',
    IMPORT_OFFICIAL_SKILLS: 'codex-asset:import-official-skills',
} as const;

// Codex クリーンアップ用
export const CODEX_CLEANUP_CHANNELS = {
    GET_ENVIRONMENTS: 'codex-cleanup:get-environments',
    SCAN: 'codex-cleanup:scan',
    DELETE: 'codex-cleanup:delete',
    GET_OTHER_ENVIRONMENTS: 'codex-cleanup:get-other-environments',
    SCAN_OTHER: 'codex-cleanup:scan-other',
    DELETE_OTHER: 'codex-cleanup:delete-other',
} as const;

// Codex 設定（config.toml）管理用
export const CODEX_CONFIG_CHANNELS = {
    GET_ENVIRONMENTS: 'codex-config:get-environments',
    READ: 'codex-config:read',
    READ_RAW: 'codex-config:read-raw',
    WRITE: 'codex-config:write',
    WRITE_RAW: 'codex-config:write-raw',
} as const;

// Codex プラグイン管理用
export const CODEX_PLUGIN_CHANNELS = {
    GET_ENVIRONMENTS: 'codex-plugin:get-environments',
    LIST: 'codex-plugin:list',
    CATALOG: 'codex-plugin:catalog',
    INSTALL: 'codex-plugin:install',
    UNINSTALL: 'codex-plugin:uninstall',
    SET_ENABLED: 'codex-plugin:set-enabled',
    ADD_MARKETPLACE: 'codex-plugin:add-marketplace',
    REMOVE_MARKETPLACE: 'codex-plugin:remove-marketplace',
} as const;

// ============================================================
// プラグイン管理
// ============================================================

// ヘッドレス実行する CLI コマンド名
export const CODEX_CLI_COMMAND = 'codex';

// OpenAI 組み込みマーケットプレイス（自動登録される。削除ボタンを無効化する）。
// openai-curated-remote は ChatGPT アカウントに紐づくリモートカタログで、
// `plugin marketplace list` には現れずプラグイン一覧の marketplaceName にだけ現れる。
export const CODEX_BUILTIN_MARKETPLACES = [
    'openai-bundled',
    'openai-primary-runtime',
    'openai-curated',
    'openai-curated-remote',
];

// リモートプラグインカタログのキャッシュ（~/.codex/cache/remote_plugin_catalog/*.json）。
// カタログの説明・ホームページの補完に best-effort で使う。
export const CODEX_REMOTE_PLUGIN_CATALOG_REL = `${CODEX_DIR}/cache/remote_plugin_catalog`;

// GUI の機能出し分け。
// - directInstall=false: `codex plugin add` は設定済みマーケットプレイスからのみ。
//   個別リポジトリは「マーケットプレイスとして追加 → プラグイン選択」の 2 段階。
// - marketplaceRemoteUrl=false: marketplace.json への直接 URL 指定は非対応
//   （ローカルパス / owner/repo[@ref] / Git URL のみ）。
export const CODEX_PLUGIN_CAPABILITIES: PluginCapabilities = {
    directInstall: false,
    marketplaceRemoteUrl: false,
    catalog: true,
    marketplaceManagement: true,
    packageSource: false,
};

// ============================================================
// クリーンアップ候補
// ============================================================

// Codex 本体のパッケージ領域。standalone はスタンドアロン版の CLI、app-server-daemon は常駐サーバーのもの。
// どちらも releases/<version>-<target>/ に各バージョンの実体を置き、current（リンク）が使用中のバージョンを指す。
// auto-update-version は自動更新で切り替え予定のバージョン名を持つ。
export const CODEX_STANDALONE_REL = `${CODEX_DIR}/packages/standalone`;
export const CODEX_DAEMON_PACKAGE_REL = `${CODEX_DIR}/packages/app-server-daemon`;

// 起動中の Codex が補助コマンド（apply_patch など）を置く一時フォルダ（tmp/arg0-<OS>/codex-arg0XXXXXX と
// tmp/arg0/codex-arg0XXXXXX）の親。
export const CODEX_TMP_REL = `${CODEX_DIR}/tmp`;
// プラグイン同期の作業領域（.tmp/plugins-backup-XXXXXX・plugins-clone-XXXXXX）。
export const CODEX_PLUGINS_SYNC_TEMP_REL = `${CODEX_DIR}/.tmp`;
// Windows サンドボックス用にコピーされた実行ファイル（codex-command-runner-<version>.exe / codex.exe）。
export const CODEX_SANDBOX_BIN_REL = `${CODEX_DIR}/.sandbox-bin`;
// Windows サンドボックスの日別ログ（sandbox.YYYY-MM-DD.log）は .sandbox と ~/.codex 直下に出力される。
export const CODEX_SANDBOX_DIR_REL = `${CODEX_DIR}/.sandbox`;

// セッションの候補。sessions は年月日の階層、archived-sessions はファイル単位の日付表示の候補で、
// session-projects は両方を合わせたワークスペースのパス単位の表示の候補。どれもスレッド ID の集合で削除する。
export const CODEX_SESSIONS_CLEANUP_KEY = 'sessions';
export const CODEX_ARCHIVED_SESSIONS_CLEANUP_KEY = 'archived-sessions';
export const CODEX_SESSION_PROJECTS_CLEANUP_KEY = 'session-projects';
// config.toml の [projects.'<path>'] をパスごとに消す候補。
export const CODEX_PROJECT_RECORDS_CLEANUP_KEY = 'project-records';

// 条件に合う子要素だけを扱う特別候補のキー（子要素は候補ごとのリゾルバで特定する）。
// - attachments: attachments の <UUID> フォルダと、貼り付けた文章の一覧（pasted-text-attachments.json）。
// - voice-history: デスクトップ版の音声入力の録音（dictation-history）と、文字にした内容（transcription-history.jsonl）。
// - usage-counts: スラッシュコマンドとメンションを使った回数。
// - run-records: デスクトップ版が起動した処理の記録（process_manager と node_repl）。
// - thread-leftovers: セッションのファイルが無いスレッドの、図表・フックの出力・ロックなど。
// - tmp-arg0: tmp/arg0 と tmp/arg0-<OS> の codex-arg0XXXXXX のうち、中の .lock が保持されていないもの。
// - plugins-sync-temp: .tmp の plugins-backup-XXXXXX / plugins-clone-XXXXXX のうち、同期ロックが
//   保持されておらず 10 分以上更新されていないもの。
// - curated-plugins: 公式マーケットプレイスの複製（.tmp/plugins）と、その版の記録（.tmp/plugins.sha）。
// - package-install-temp: Codex 本体の導入の途中で残ったもの（packages の releases/.staging.* と .retired.*、
//   切り替えの記録の書きかけ、OS の一時フォルダの codex-install-*）。
// - plugin-install-temp: プラグインとマーケットプレイスの導入の途中で残ったもの。
// - clipboard-temp: OS の一時フォルダの codex-clipboard-*。
// - global-state-temp: .codex-global-state.json の書きかけ。
// - sandbox-cwd: .sandbox/cwd のリンク（リンク自体だけを外す）。
// - daemon-logs: app-server-daemon の *.stderr.log と、その前回分。
// - sandbox-logs（Windows のみ）: ファイル名の日付（UTC）が 30 日以上前の sandbox.YYYY-MM-DD.log と、
//   セットアップごとの sandbox-<16 進>.log。
// - db-backups: 壊れた DB を作り直すときに Codex が退避した sqlite-<秒>-<連番>。
// - sandbox-bin-old（Windows のみ）: 最新以外の codex-command-runner と、10 分以上更新されていない
//   codex.exe のうち、書き込みで開ける（実行中でない）もの。
// - standalone-old-releases / daemon-old-releases: 使用中・切り替え予定・最新のどれでもないバージョン。
// - runtime-old-releases: ~/.cache/codex-runtimes の <名前>.previous-<UUID>。
export const CODEX_RESOLVED_CLEANUP_KEYS = {
    ATTACHMENTS: 'attachments',
    VOICE_HISTORY: 'voice-history',
    USAGE_COUNTS: 'usage-counts',
    RUN_RECORDS: 'run-records',
    THREAD_LEFTOVERS: 'thread-leftovers',
    ARG0_TEMP: 'tmp-arg0',
    PLUGINS_SYNC_TEMP: 'plugins-sync-temp',
    CURATED_PLUGINS: 'curated-plugins',
    PACKAGE_INSTALL_TEMP: 'package-install-temp',
    PLUGIN_INSTALL_TEMP: 'plugin-install-temp',
    CLIPBOARD_TEMP: 'clipboard-temp',
    GLOBAL_STATE_TEMP: 'global-state-temp',
    SANDBOX_CWD: 'sandbox-cwd',
    DAEMON_LOGS: 'daemon-logs',
    SANDBOX_LOGS: 'sandbox-logs',
    DB_BACKUPS: 'db-backups',
    SANDBOX_BIN_OLD: 'sandbox-bin-old',
    STANDALONE_OLD_RELEASES: 'standalone-old-releases',
    DAEMON_OLD_RELEASES: 'daemon-old-releases',
    RUNTIME_OLD_RELEASES: 'runtime-old-releases',
} as const;

// クリーンアップ候補。対象はセッション・履歴・キャッシュ・一時ファイル・ログと、更新で残った旧バージョン、
// DB の空き領域。場所は ~/.codex からの相対パスで、その外のものは ~/ か OS の一時フォルダから書く。
// 次のものは対象外。
// - 設定と認証: config.toml / auth.json / hooks.json / rules / AGENTS.md / .sandbox-secrets
// - 利用者の資産: agents / skills（.system を含む）/ plugins の導入済みのもの（cache と .plugin-appserver）/ memories
// - 導入済みの部品: vendor_imports の取得済みのスキル / .tmp/bundled-marketplaces / .tmp/marketplaces の取得済みのもの /
//   ~/.cache/codex-runtimes の codex-primary-runtime
// - サンドボックスのセットアップの状態: .sandbox の setup_marker.json と deny_read_acl_state.json
// - デスクトップ版の設定と自動化を持つもの: .codex-global-state.sqlite / .codex-global-state.json とその控え /
//   sqlite/codex.db / sqlite/codex-dev.db
// CLI の DB（*.sqlite）はファイルとしては消さず、セッションの候補（CODEX_SESSIONS_CLEANUP_KEY など）が該当スレッドの
// 行を消し、空き領域の候補が詰め直す。
// デフォルトはすべてチェック OFF（ユーザーが明示的に選択する）。
export const CLEANUP_CANDIDATES: CleanupCandidateSpec[] = [
    { key: CODEX_SESSIONS_CLEANUP_KEY, defaultChecked: false, expandable: true, childKind: 'dir' },
    {
        key: CODEX_ARCHIVED_SESSIONS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        path: 'archived_sessions',
    },
    {
        key: CODEX_SESSION_PROJECTS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'sessions, archived_sessions',
        confirmWarningKey: 'codex.cleanup.confirmWarning.sessionProjects',
    },
    {
        key: CODEX_PROJECT_RECORDS_CLEANUP_KEY,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'config.toml',
        confirmWarningKey: 'codex.cleanup.confirmWarning.projectRecords',
    },
    { key: 'history', defaultChecked: false, kind: 'file', path: 'history.jsonl' },
    { key: 'session-index', defaultChecked: false, kind: 'file', path: 'session_index.jsonl' },
    { key: 'shell-snapshots', defaultChecked: false, path: 'shell_snapshots' },
    { key: 'generated-images', defaultChecked: false, path: 'generated_images' },
    { key: CODEX_RESOLVED_CLEANUP_KEYS.ATTACHMENTS, defaultChecked: false, expandable: true, childKind: 'dir' },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.VOICE_HISTORY,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'dictation-history, transcription-history.jsonl',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.USAGE_COUNTS,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'slash_command_usage.json, mention_usage.json',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.RUN_RECORDS,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'process_manager, node_repl',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.THREAD_LEFTOVERS,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location:
            'visualizations, visualization-viewers, tui-*, thread-writer-locks, rollout-migrations, {temp}hook_outputs',
    },
    { key: 'cache', defaultChecked: false },
    { key: 'models-cache', defaultChecked: false, kind: 'file', path: 'models_cache.json' },
    {
        key: 'skill-catalog-cache',
        defaultChecked: false,
        kind: 'file',
        path: 'vendor_imports/skills-curated-cache.json',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.CURATED_PLUGINS,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '.tmp/plugins, .tmp/plugins.sha',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.PLUGINS_SYNC_TEMP,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '.tmp',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.PLUGIN_INSTALL_TEMP,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'plugins, .tmp/marketplaces/.staging',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.PACKAGE_INSTALL_TEMP,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'packages, {temp}codex-install-*',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.ARG0_TEMP,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'tmp/arg0, tmp/arg0-*',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.CLIPBOARD_TEMP,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '{temp}codex-clipboard-*',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.GLOBAL_STATE_TEMP,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '..codex-global-state.json.tmp-*',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.SANDBOX_CWD,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '.sandbox/cwd',
    },
    { key: 'log', defaultChecked: false },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.DAEMON_LOGS,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: 'app-server-daemon',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.SANDBOX_LOGS,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '.sandbox, sandbox.*.log',
    },
    { key: 'feedback', defaultChecked: false },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.DB_BACKUPS,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'db-backups, sqlite/db-backups',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.STANDALONE_OLD_RELEASES,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'packages/standalone/releases',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.DAEMON_OLD_RELEASES,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: 'packages/app-server-daemon/releases',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.RUNTIME_OLD_RELEASES,
        defaultChecked: false,
        expandable: true,
        childKind: 'dir',
        location: '~/.cache/codex-runtimes',
    },
    {
        key: CODEX_RESOLVED_CLEANUP_KEYS.SANDBOX_BIN_OLD,
        defaultChecked: false,
        expandable: true,
        childKind: 'file',
        location: '.sandbox-bin',
    },
    databaseCompactionCandidate('*.sqlite, sqlite/*.sqlite'),
];

// 「その他のツール」クリーンアップ項目の registry（~/.codex 配下ではないもの）。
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
// Codex 設定（config.toml）編集レジストリ
// ============================================================

// モデル ID の候補（model / review_model）。カスタムプロバイダのモデル ID も入力できる。
const CODEX_MODEL_CHOICES = [
    'gpt-6.1-sol',
    'gpt-6-astra',
    'gpt-6-sol',
    'gpt-6-luna',
    'gpt-5.6-sol',
    'gpt-6.1-terra',
    'gpt-5.6-terra',
    'gpt-5.6-luna',
    'gpt-5.5',
];

// 推論レベルの候補（公式リファレンスの例示値）。使えるレベルはモデルに依存する。
const CODEX_REASONING_EFFORT_CHOICES = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra'];

// config.toml の設定項目 registry。公式 config リファレンス準拠。
// path はドット区切りキー（ネストは該当 [table] に書き込む）。配列・テーブルは directEdit として
// 一覧へ表示するだけでテーブル保存から除外する。
export const SETTINGS_FIELDS: SettingsFieldSpec[] = [
    // === モデル ===
    // モデル候補は Codex のモデルカタログで一覧表示（visibility=list）されるモデルで、優先度の順に並べる。
    {
        key: 'model',
        path: 'model',
        group: 'model',
        type: 'string',
        choices: CODEX_MODEL_CHOICES,
        allowCustom: true,
    },
    {
        key: 'reviewModel',
        path: 'review_model',
        group: 'model',
        type: 'string',
        choices: CODEX_MODEL_CHOICES,
        allowCustom: true,
    },
    // model_provider は組み込みの ID のほか [model_providers.<id>] で定義した任意 ID を取る。
    {
        key: 'modelProvider',
        path: 'model_provider',
        group: 'model',
        type: 'string',
        choices: ['openai', 'ollama', 'lmstudio', 'amazon-bedrock', 'amazon-bedrock-runtime', 'gcp'],
        allowCustom: true,
        defaultValue: 'openai',
    },
    // 推論レベルは選択中のモデルが提示する値を取るため、候補外の値も入力できるようにする。
    {
        key: 'modelReasoningEffort',
        path: 'model_reasoning_effort',
        group: 'model',
        type: 'string',
        choices: CODEX_REASONING_EFFORT_CHOICES,
        allowCustom: true,
    },
    {
        key: 'modelReasoningSummary',
        path: 'model_reasoning_summary',
        group: 'model',
        type: 'string',
        choices: ['auto', 'concise', 'detailed', 'none'],
    },
    {
        key: 'modelVerbosity',
        path: 'model_verbosity',
        group: 'model',
        type: 'string',
        choices: ['low', 'medium', 'high'],
    },
    { key: 'modelContextWindow', path: 'model_context_window', group: 'model', type: 'number', integer: true },
    {
        key: 'planModeReasoningEffort',
        path: 'plan_mode_reasoning_effort',
        group: 'model',
        type: 'string',
        choices: CODEX_REASONING_EFFORT_CHOICES,
        allowCustom: true,
    },
    {
        key: 'modelAutoCompactTokenLimit',
        path: 'model_auto_compact_token_limit',
        group: 'model',
        type: 'number',
        integer: true,
    },
    {
        key: 'modelAutoCompactTokenLimitScope',
        path: 'model_auto_compact_token_limit_scope',
        group: 'model',
        type: 'string',
        choices: ['total', 'body_after_prefix'],
        defaultValue: 'total',
    },
    {
        key: 'modelPostTurnCompactThresholdPercent',
        path: 'model_post_turn_compact_threshold_percent',
        group: 'model',
        type: 'number',
        min: 0,
        max: 100,
        integer: true,
    },
    {
        key: 'toolOutputTokenLimit',
        path: 'tool_output_token_limit',
        group: 'model',
        type: 'number',
        min: 0,
        integer: true,
    },
    { key: 'modelCatalogJson', path: 'model_catalog_json', group: 'model', type: 'string' },
    { key: 'openAiBaseUrl', path: 'openai_base_url', group: 'model', type: 'string' },
    {
        key: 'ossProvider',
        path: 'oss_provider',
        group: 'model',
        type: 'string',
        choices: ['ollama', 'lmstudio'],
    },
    // service_tier はモデルが提示する ID も取る。priority は fast と同じ意味なので候補に出さない。
    {
        key: 'serviceTier',
        path: 'service_tier',
        group: 'model',
        type: 'string',
        choices: ['default', 'fast', 'ultrafast', 'flex'],
        allowCustom: true,
    },
    {
        key: 'modelProviders',
        path: 'model_providers.<id>',
        group: 'model',
        type: 'directEdit',
        linkTab: 'externalCommands',
    },
    // amazon-bedrock と gcp は組み込みプロバイダで ID が固定のため、公式に載る項目はフォームで編集できる。
    {
        key: 'modelProvidersBedrockAwsProfile',
        path: 'model_providers.amazon-bedrock.aws.profile',
        group: 'model',
        type: 'string',
    },
    {
        key: 'modelProvidersBedrockAwsRegion',
        path: 'model_providers.amazon-bedrock.aws.region',
        group: 'model',
        type: 'string',
    },
    { key: 'modelProvidersGcpBaseUrl', path: 'model_providers.gcp.base_url', group: 'model', type: 'string' },
    { key: 'modelProvidersGcpProjectId', path: 'model_providers.gcp.project_id', group: 'model', type: 'string' },
    // location の既定は環境変数 GOOGLE_CLOUD_LOCATION で変わるため宣言しない。
    { key: 'modelProvidersGcpLocation', path: 'model_providers.gcp.location', group: 'model', type: 'string' },
    {
        key: 'modelProvidersGcpCredentialFile',
        path: 'model_providers.gcp.credential_file',
        group: 'model',
        type: 'string',
    },

    // === セキュリティ・動作 ===
    // approval_policy は enum（"on-request" 等）でもテーブル（granular = {...}）でも書けるハイブリッド型。
    // 単純値になるとは限らないためフォーム編集はせず、表示のみ（直接編集）とする。
    { key: 'approvalPolicy', path: 'approval_policy', group: 'security', type: 'directEdit' },
    {
        key: 'sandboxMode',
        path: 'sandbox_mode',
        group: 'security',
        type: 'string',
        choices: ['read-only', 'workspace-write', 'danger-full-access'],
        defaultValue: 'read-only',
    },
    {
        key: 'webSearch',
        path: 'web_search',
        group: 'security',
        type: 'string',
        choices: ['disabled', 'cached', 'indexed', 'live'],
        defaultValue: 'cached',
    },
    { key: 'allowLoginShell', path: 'allow_login_shell', group: 'security', type: 'boolean', defaultOn: true },
    {
        key: 'allowSymlinkedCodexHome',
        path: 'allow_symlinked_codex_home',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'approvalsReviewer',
        path: 'approvals_reviewer',
        group: 'security',
        type: 'string',
        choices: ['user', 'auto_review'],
        defaultValue: 'user',
    },
    {
        key: 'defaultPermissions',
        path: 'default_permissions',
        group: 'security',
        type: 'string',
        choices: [':read-only', ':workspace', ':danger-full-access'],
        allowCustom: true,
    },
    {
        key: 'sandboxNetworkAccess',
        path: 'sandbox_workspace_write.network_access',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'sandboxExcludeTmpdirEnvVar',
        path: 'sandbox_workspace_write.exclude_tmpdir_env_var',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'sandboxExcludeSlashTmp',
        path: 'sandbox_workspace_write.exclude_slash_tmp',
        group: 'security',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'historyPersistence',
        path: 'history.persistence',
        group: 'security',
        type: 'string',
        choices: ['save-all', 'none'],
        defaultValue: 'save-all',
    },
    {
        key: 'autoReviewTimeoutMs',
        path: 'auto_review.timeout_ms',
        group: 'security',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 90000,
    },
    {
        key: 'autoReviewConversationHistoryMaxOutputTokens',
        path: 'auto_review.conversation_history_max_output_tokens',
        group: 'security',
        type: 'number',
        min: 1,
        integer: true,
        defaultValue: 4000,
    },
    {
        key: 'autoReviewCircuitBreakAction',
        path: 'auto_review.circuit_break_action',
        group: 'security',
        type: 'string',
        choices: ['default', 'strict'],
        defaultValue: 'default',
    },
    // auto_review の方針文は複数行の文字列（"""…"""）で書くことが多く、表では編集できないため直接編集とする。
    { key: 'autoReviewPolicy', path: 'auto_review.policy', group: 'security', type: 'directEdit' },
    { key: 'autoReviewExtraPolicy', path: 'auto_review.extra_policy', group: 'security', type: 'directEdit' },
    {
        key: 'autoReviewExperimentalPolicyTemplate',
        path: 'auto_review.experimental_policy_template',
        group: 'security',
        type: 'directEdit',
    },
    {
        key: 'autoReviewExperimentalConversationHistoryPrompt',
        path: 'auto_review.experimental_conversation_history_prompt',
        group: 'security',
        type: 'directEdit',
    },
    {
        key: 'windowsSandbox',
        path: 'windows.sandbox',
        group: 'security',
        type: 'string',
        choices: ['mxc', 'elevated', 'unelevated'],
    },
    { key: 'windowsAllowMxc', path: 'windows.allow_mxc', group: 'security', type: 'boolean', defaultOn: true },
    {
        key: 'sandboxWritableRoots',
        path: 'sandbox_workspace_write.writable_roots',
        group: 'security',
        type: 'directEdit',
    },
    {
        key: 'permissionsProfiles',
        path: 'permissions.<name>',
        group: 'security',
        type: 'directEdit',
        linkTab: 'permissions',
    },

    // === 表示 ===
    {
        key: 'fileOpener',
        path: 'file_opener',
        group: 'display',
        type: 'string',
        choices: ['vscode', 'vscode-insiders', 'windsurf', 'cursor', 'none'],
        defaultValue: 'vscode',
    },
    { key: 'hideAgentReasoning', path: 'hide_agent_reasoning', group: 'display', type: 'boolean', defaultOn: false },
    {
        key: 'showRawAgentReasoning',
        path: 'show_raw_agent_reasoning',
        group: 'display',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'tuiAnimations', path: 'tui.animations', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiEffectsEffort', path: 'tui.effects.effort', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiEffectsProgress', path: 'tui.effects.progress', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiEffectsShimmer', path: 'tui.effects.shimmer', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiEffectsStarfield', path: 'tui.effects.starfield', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiEffectsTitle', path: 'tui.effects.title', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiEffectsWelcome', path: 'tui.effects.welcome', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiRenderingLists', path: 'tui.rendering.lists', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiRenderingMath', path: 'tui.rendering.math', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiRenderingMermaid', path: 'tui.rendering.mermaid', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiRenderingTables', path: 'tui.rendering.tables', group: 'display', type: 'boolean', defaultOn: true },
    { key: 'tuiShowTooltips', path: 'tui.show_tooltips', group: 'display', type: 'boolean', defaultOn: true },
    {
        key: 'tuiNotificationMethod',
        path: 'tui.notification_method',
        group: 'display',
        type: 'string',
        choices: ['auto', 'osc9', 'bel'],
        defaultValue: 'auto',
    },
    {
        key: 'tuiNotificationCondition',
        path: 'tui.notification_condition',
        group: 'display',
        type: 'string',
        choices: ['unfocused', 'always'],
        defaultValue: 'unfocused',
    },
    {
        key: 'tuiAlternateScreen',
        path: 'tui.alternate_screen',
        group: 'display',
        type: 'string',
        choices: ['auto', 'always', 'never'],
        defaultValue: 'auto',
    },
    {
        key: 'tuiFullscreenTranscript',
        path: 'tui.fullscreen_transcript',
        group: 'display',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'tuiRawOutputMode', path: 'tui.raw_output_mode', group: 'display', type: 'boolean', defaultOn: false },
    { key: 'tuiVimModeDefault', path: 'tui.vim_mode_default', group: 'display', type: 'boolean', defaultOn: false },
    { key: 'tuiAutoRecap', path: 'tui.auto_recap', group: 'display', type: 'boolean', defaultOn: true },
    {
        key: 'tuiDisablePasteBurst',
        path: 'tui.disable_paste_burst',
        group: 'display',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'tuiShowServerVersionNotice',
        path: 'tui.show_server_version_notice',
        group: 'display',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'tuiCopyOnSelect',
        path: 'tui.copy_on_select',
        group: 'display',
        type: 'string',
        choices: ['auto', 'always', 'never'],
        defaultValue: 'auto',
    },
    {
        key: 'tuiCopyOnSelectClearSelection',
        path: 'tui.copy_on_select_clear_selection',
        group: 'display',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'tuiRightClickPaste',
        path: 'tui.right_click_paste',
        group: 'display',
        type: 'string',
        choices: ['auto', 'on', 'off'],
        defaultValue: 'auto',
    },
    {
        key: 'tuiMouseScrollSpeed',
        path: 'tui.mouse_scroll_speed',
        group: 'display',
        type: 'number',
        min: 0,
        exclusiveMin: true,
        defaultValue: 1,
    },
    { key: 'tuiQuestionEscBack', path: 'tui.question_esc_back', group: 'display', type: 'boolean', defaultOn: true },
    {
        key: 'tuiStatusLineUseColors',
        path: 'tui.status_line_use_colors',
        group: 'display',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'tuiSessionPickerView',
        path: 'tui.session_picker_view',
        group: 'display',
        type: 'string',
        choices: ['comfortable', 'dense'],
    },
    {
        key: 'tuiTerminalResizeReflowMaxRows',
        path: 'tui.terminal_resize_reflow_max_rows',
        group: 'display',
        type: 'number',
        min: 0,
        integer: true,
    },
    { key: 'tuiPet', path: 'tui.pet', group: 'display', type: 'string' },
    {
        key: 'tuiPetAnchor',
        path: 'tui.pet_anchor',
        group: 'display',
        type: 'string',
        choices: ['composer', 'screen-bottom'],
        defaultValue: 'composer',
    },
    {
        key: 'noticeHideFullAccessWarning',
        path: 'notice.hide_full_access_warning',
        group: 'display',
        type: 'boolean',
    },
    {
        key: 'noticeHideRateLimitModelNudge',
        path: 'notice.hide_rate_limit_model_nudge',
        group: 'display',
        type: 'boolean',
    },
    {
        key: 'noticeHideWorldWritableWarning',
        path: 'notice.hide_world_writable_warning',
        group: 'display',
        type: 'boolean',
    },
    {
        key: 'noticeHideGpt51MigrationPrompt',
        path: 'notice.hide_gpt5_1_migration_prompt',
        group: 'display',
        type: 'boolean',
    },
    // notice.hide_gpt-5.1-codex-max_migration_prompt はキー名自体にドットを含み、
    // ドット区切り path ではネストキーと区別できないため登録しない（直接編集で対応する）。
    { key: 'noticeModelMigrations', path: 'notice.model_migrations', group: 'display', type: 'directEdit' },
    { key: 'notify', path: 'notify', group: 'display', type: 'directEdit', linkTab: 'externalCommands' },
    { key: 'tuiNotifications', path: 'tui.notifications', group: 'display', type: 'directEdit' },
    { key: 'tuiStatusLine', path: 'tui.status_line', group: 'display', type: 'directEdit', linkTab: 'statusLine' },
    {
        key: 'tuiTerminalTitle',
        path: 'tui.terminal_title',
        group: 'display',
        type: 'directEdit',
        linkTab: 'statusLine',
    },
    { key: 'tuiPresets', path: 'tui.presets.<digit>', group: 'display', type: 'directEdit' },
    // tui.model_availability_nux は起動時の案内表示の内部状態のため登録しない。
    {
        key: 'tuiResumeCwd',
        path: 'tui.resume_cwd',
        group: 'display',
        type: 'string',
        choices: ['current', 'session'],
    },
    // tui.theme の組み込みテーマ名（codex-rs/tui の BUILTIN_THEME_NAMES）。$CODEX_HOME/themes のカスタムテーマ名も
    // 指定できるため候補外の入力を受け付ける。未設定時は端末の背景色で決まるため既定値を宣言しない。
    {
        key: 'tuiTheme',
        path: 'tui.theme',
        group: 'display',
        type: 'string',
        allowCustom: true,
        choices: [
            '1337',
            'ansi',
            'base16',
            'base16-256',
            'base16-eighties-dark',
            'base16-mocha-dark',
            'base16-ocean-dark',
            'base16-ocean-light',
            'catppuccin-frappe',
            'catppuccin-latte',
            'catppuccin-macchiato',
            'catppuccin-mocha',
            'coldark-cold',
            'coldark-dark',
            'dark-neon',
            'dracula',
            'github',
            'gruvbox-dark',
            'gruvbox-light',
            'inspired-github',
            'monokai-extended',
            'monokai-extended-bright',
            'monokai-extended-light',
            'monokai-extended-origin',
            'nord',
            'one-half-dark',
            'one-half-light',
            'solarized-dark',
            'solarized-light',
            'sublime-snazzy',
            'two-dark',
            'zenburn',
        ],
    },

    // === データ ===
    {
        key: 'projectDocMaxBytes',
        path: 'project_doc_max_bytes',
        group: 'data',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 32768,
    },
    { key: 'historyMaxBytes', path: 'history.max_bytes', group: 'data', type: 'number', min: 0, integer: true },
    {
        key: 'checkForUpdateOnStartup',
        path: 'check_for_update_on_startup',
        group: 'data',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'modelInstructionsFile', path: 'model_instructions_file', group: 'data', type: 'string' },
    {
        key: 'includePermissionsInstructions',
        path: 'include_permissions_instructions',
        group: 'data',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'includeAppsInstructions',
        path: 'include_apps_instructions',
        group: 'data',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'includeCollaborationModeInstructions',
        path: 'include_collaboration_mode_instructions',
        group: 'data',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'includeEnvironmentContext',
        path: 'include_environment_context',
        group: 'data',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'includeEnvironmentContextTime',
        path: 'include_environment_context_time',
        group: 'data',
        type: 'boolean',
        defaultOn: true,
    },
    // 指示文・要約プロンプトは複数行の文字列（"""…"""）で書くことが多く、表では編集できないため直接編集とする。
    { key: 'developerInstructions', path: 'developer_instructions', group: 'data', type: 'directEdit' },
    { key: 'compactPrompt', path: 'compact_prompt', group: 'data', type: 'directEdit' },
    {
        key: 'experimentalCompactPromptFile',
        path: 'experimental_compact_prompt_file',
        group: 'data',
        type: 'string',
    },
    { key: 'logDir', path: 'log_dir', group: 'data', type: 'string' },
    { key: 'sqliteHome', path: 'sqlite_home', group: 'data', type: 'string' },
    {
        key: 'backgroundTerminalMaxTimeout',
        path: 'background_terminal_max_timeout',
        group: 'data',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 300000,
    },
    {
        key: 'threadUnloadDelaySecs',
        path: 'thread_unload_delay_secs',
        group: 'data',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 60,
    },
    { key: 'analyticsEnabled', path: 'analytics.enabled', group: 'data', type: 'boolean' },
    { key: 'feedbackEnabled', path: 'feedback.enabled', group: 'data', type: 'boolean', defaultOn: true },
    {
        key: 'cliAuthCredentialsStore',
        path: 'cli_auth_credentials_store',
        group: 'data',
        type: 'string',
        choices: ['file', 'keyring', 'auto', 'ephemeral'],
        defaultValue: 'file',
    },
    { key: 'chatgptBaseUrl', path: 'chatgpt_base_url', group: 'data', type: 'string' },
    // forced_chatgpt_workspace_id は文字列と文字列の配列のどちらも取る union 型のため直接編集とする。
    { key: 'forcedChatgptWorkspaceId', path: 'forced_chatgpt_workspace_id', group: 'data', type: 'directEdit' },
    {
        key: 'forcedLoginMethod',
        path: 'forced_login_method',
        group: 'data',
        type: 'string',
        choices: ['chatgpt', 'api'],
    },
    {
        key: 'mcpOauthCredentialsStore',
        path: 'mcp_oauth_credentials_store',
        group: 'data',
        type: 'string',
        choices: ['auto', 'file', 'keyring'],
        defaultValue: 'auto',
    },
    {
        key: 'mcpOauthCallbackPort',
        path: 'mcp_oauth_callback_port',
        group: 'data',
        type: 'number',
        min: 1,
        max: 65535,
        integer: true,
    },
    { key: 'mcpOauthCallbackUrl', path: 'mcp_oauth_callback_url', group: 'data', type: 'string' },
    {
        key: 'mcpOptionalStartupGraceMs',
        path: 'mcp_optional_startup_grace_ms',
        group: 'data',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 1000,
    },
    {
        key: 'suppressUnstableFeaturesWarning',
        path: 'suppress_unstable_features_warning',
        group: 'data',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'shellEnvironmentInherit',
        path: 'shell_environment_policy.inherit',
        group: 'data',
        type: 'string',
        choices: ['all', 'core', 'none'],
        defaultValue: 'all',
    },
    {
        key: 'shellEnvironmentIgnoreDefaultExcludes',
        path: 'shell_environment_policy.ignore_default_excludes',
        group: 'data',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'shellEnvironmentExperimentalUseProfile',
        path: 'shell_environment_policy.experimental_use_profile',
        group: 'data',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'otelEnvironment',
        path: 'otel.environment',
        group: 'data',
        type: 'string',
        defaultValue: 'dev',
    },
    { key: 'otelLogUserPrompt', path: 'otel.log_user_prompt', group: 'data', type: 'boolean', defaultOn: false },
    {
        key: 'otelLogAgentResponses',
        path: 'otel.log_agent_responses',
        group: 'data',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'otelLogGuardianAssessments',
        path: 'otel.log_guardian_assessments',
        group: 'data',
        type: 'boolean',
        defaultOn: false,
    },
    { key: 'otelLogSseDeltas', path: 'otel.log_sse_deltas', group: 'data', type: 'boolean', defaultOn: true },
    {
        key: 'otelToolResultMaxBytes',
        path: 'otel.tool_result.max_bytes',
        group: 'data',
        type: 'number',
        min: 0,
        integer: true,
        defaultValue: 2048,
    },
    // otel の各エクスポータは "none" などの文字列か、{ otlp-http = { endpoint = ... } } の
    // テーブルで書くハイブリッド型。単純値になるとは限らないため表示のみ（直接編集）とする。
    { key: 'otelExporter', path: 'otel.exporter', group: 'data', type: 'directEdit' },
    { key: 'otelTraceExporter', path: 'otel.trace_exporter', group: 'data', type: 'directEdit' },
    { key: 'otelMetricsExporter', path: 'otel.metrics_exporter', group: 'data', type: 'directEdit' },
    { key: 'otelSpanAttributes', path: 'otel.span_attributes', group: 'data', type: 'directEdit' },
    { key: 'otelTracestate', path: 'otel.tracestate', group: 'data', type: 'directEdit' },
    {
        key: 'projectDocFallbackFilenames',
        path: 'project_doc_fallback_filenames',
        group: 'data',
        type: 'directEdit',
    },
    { key: 'projectRootMarkers', path: 'project_root_markers', group: 'data', type: 'directEdit' },
    // shell_environment_policy.exclude / include_only は filters と重複する非推奨キーのため登録しない。
    { key: 'shellEnvironmentFilters', path: 'shell_environment_policy.filters', group: 'data', type: 'directEdit' },
    { key: 'shellEnvironmentSet', path: 'shell_environment_policy.set', group: 'data', type: 'directEdit' },
    { key: 'projects', path: 'projects', group: 'data', type: 'directEdit' },

    // === サブエージェント・機能 ===
    // agents.max_threads は agents.max_concurrent_threads_per_session と同じ設定の非推奨の別名のため登録しない。
    {
        key: 'agentsMaxConcurrentThreadsPerSession',
        path: 'agents.max_concurrent_threads_per_session',
        group: 'features',
        type: 'number',
        min: 1,
        integer: true,
    },
    {
        key: 'agentsMaxDepth',
        path: 'agents.max_depth',
        group: 'features',
        type: 'number',
        integer: true,
        defaultValue: 1,
    },
    {
        key: 'agentsInterruptMessage',
        path: 'agents.interrupt_message',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'agentsEnabled', path: 'agents.enabled', group: 'features', type: 'boolean', defaultOn: true },
    { key: 'agentsDefaultSubagentModel', path: 'agents.default_subagent_model', group: 'features', type: 'string' },
    {
        key: 'agentsDefaultSubagentReasoningEffort',
        path: 'agents.default_subagent_reasoning_effort',
        group: 'features',
        type: 'string',
        choices: CODEX_REASONING_EFFORT_CHOICES,
        allowCustom: true,
    },
    { key: 'featuresGoals', path: 'features.goals', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'goalsMaxGoalTokenBudget',
        path: 'goals.max_goal_token_budget',
        group: 'features',
        type: 'number',
        min: 1,
        integer: true,
    },
    { key: 'featuresHooks', path: 'features.hooks', group: 'features', type: 'boolean', defaultOn: true },
    { key: 'featuresFastMode', path: 'features.fast_mode', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresUltrafastMode',
        path: 'features.ultrafast_mode',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresMemories', path: 'features.memories', group: 'features', type: 'boolean', defaultOn: false },
    {
        key: 'memoriesGenerate',
        path: 'memories.generate_memories',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'memoriesUse', path: 'memories.use_memories', group: 'features', type: 'boolean', defaultOn: true },
    // memories.version の未設定時の値は $CODEX_HOME/memories の有無と dual_write で変わるため既定値を宣言しない。
    {
        key: 'memoriesVersion',
        path: 'memories.version',
        group: 'features',
        type: 'string',
        choices: ['v1', 'v2'],
    },
    { key: 'memoriesDualWrite', path: 'memories.dual_write', group: 'features', type: 'boolean' },
    {
        key: 'memoriesDisableOnExternalContext',
        path: 'memories.disable_on_external_context',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'memoriesDedicatedTools',
        path: 'memories.dedicated_tools',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'memoriesMinRateLimitRemainingPercent',
        path: 'memories.min_rate_limit_remaining_percent',
        group: 'features',
        type: 'number',
        min: 0,
        max: 100,
        integer: true,
        defaultValue: 25,
    },
    { key: 'memoriesExtractModel', path: 'memories.extract_model', group: 'features', type: 'string' },
    {
        key: 'memoriesConsolidationModel',
        path: 'memories.consolidation_model',
        group: 'features',
        type: 'string',
    },
    {
        key: 'memoriesConsolidationServiceTier',
        path: 'memories.consolidation_service_tier',
        group: 'features',
        type: 'string',
        defaultValue: 'default',
    },
    { key: 'featuresMultiAgent', path: 'features.multi_agent', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresRemotePlugin',
        path: 'features.remote_plugin',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresPlugins', path: 'features.plugins', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresShellSnapshot',
        path: 'features.shell_snapshot',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresShellTool', path: 'features.shell_tool', group: 'features', type: 'boolean', defaultOn: true },
    // features.unified_exec は利用者の無効化が無視され、管理要件でだけ無効にできるため登録しない。
    { key: 'featuresApps', path: 'features.apps', group: 'features', type: 'boolean', defaultOn: true },
    // features.network_proxy は boolean でもテーブル（enabled / proxy_url 等）でも書けるハイブリッド型。
    // 単純値になるとは限らないため表示のみ（直接編集）とする。
    { key: 'featuresNetworkProxy', path: 'features.network_proxy', group: 'features', type: 'directEdit' },
    {
        key: 'featuresRespectSystemProxy',
        path: 'features.respect_system_proxy',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresSystemProxyFallback',
        path: 'features.system_proxy_fallback',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresEnableRequestCompression',
        path: 'features.enable_request_compression',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresSkillMcpDependencyInstall',
        path: 'features.skill_mcp_dependency_install',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresPreventIdleSleep',
        path: 'features.prevent_idle_sleep',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    // features.prefer_mxc の既定は実行クライアントにより異なる（スタンドアロン CLI は無効、
    // デスクトップアプリはロールアウト設定で有効化しうる）ため既定値を宣言しない。
    { key: 'featuresPreferMxc', path: 'features.prefer_mxc', group: 'features', type: 'boolean' },
    { key: 'featuresViewImage', path: 'features.view_image', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'featuresRequestPermissionsTool',
        path: 'features.request_permissions_tool',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresGcpSetupWizard',
        path: 'features.gcp_setup_wizard',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresApiKeyModelDiscovery',
        path: 'features.api_key_model_discovery',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'featuresLoginShellPackagePath',
        path: 'features.login_shell_package_path',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresAnalyticsPlanHistory',
        path: 'features.analytics_plan_history',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresDaemonAutoStart',
        path: 'features.daemon_auto_start',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'featuresCliDaybreak', path: 'features.cli_daybreak', group: 'features', type: 'boolean', defaultOn: true },
    { key: 'daybreak', path: 'daybreak', group: 'features', type: 'boolean' },
    {
        key: 'featuresToolRegistryErrorOnToolCollisions',
        path: 'features.tool_registry.error_on_tool_collisions',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'featuresToolRegistryTurnMetadataIncludesToolInfo',
        path: 'features.tool_registry.turn_metadata_includes_tool_info',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'toolsUpdatePlanEnabled',
        path: 'tools.update_plan.enabled',
        group: 'features',
        type: 'boolean',
        defaultOn: false,
    },
    {
        key: 'toolsExperimentalRequestUserInputEnabled',
        path: 'tools.experimental_request_user_input.enabled',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    { key: 'cloudSkillsEnabled', path: 'cloud.skills.enabled', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'orchestratorMcpEnabled',
        path: 'orchestrator.mcp.enabled',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'skillsMaxContextTokens',
        path: 'skills.max_context_tokens',
        group: 'features',
        type: 'number',
        min: 1,
        integer: true,
    },
    {
        key: 'skillsBundledEnabled',
        path: 'skills.bundled.enabled',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'skillsIncludeInstructions',
        path: 'skills.include_instructions',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'browserUseAllowHistoryAccess',
        path: 'browser_use.allow_history_access',
        group: 'features',
        type: 'boolean',
    },
    {
        key: 'computerUseDefaultAppAccess',
        path: 'computer_use.default_app_access',
        group: 'features',
        type: 'string',
        choices: ['allow', 'deny'],
    },
    {
        key: 'memoriesMaxRawMemoriesForConsolidation',
        path: 'memories.max_raw_memories_for_consolidation',
        group: 'features',
        type: 'number',
        min: 1,
        max: 4096,
        integer: true,
        defaultValue: 256,
    },
    {
        key: 'memoriesMaxRolloutAgeDays',
        path: 'memories.max_rollout_age_days',
        group: 'features',
        type: 'number',
        min: 0,
        max: 90,
        integer: true,
        defaultValue: 30,
    },
    {
        key: 'memoriesMaxRolloutsPerStartup',
        path: 'memories.max_rollouts_per_startup',
        group: 'features',
        type: 'number',
        min: 1,
        max: 128,
        integer: true,
        defaultValue: 16,
    },
    {
        key: 'memoriesMaxUnusedDays',
        path: 'memories.max_unused_days',
        group: 'features',
        type: 'number',
        min: 0,
        max: 365,
        integer: true,
        defaultValue: 30,
    },
    {
        key: 'memoriesMinRolloutIdleHours',
        path: 'memories.min_rollout_idle_hours',
        group: 'features',
        type: 'number',
        min: 1,
        max: 48,
        integer: true,
        defaultValue: 6,
    },
    { key: 'appsDefaultEnabled', path: 'apps._default.enabled', group: 'features', type: 'boolean', defaultOn: true },
    {
        key: 'appsDefaultDestructiveEnabled',
        path: 'apps._default.destructive_enabled',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'appsDefaultOpenWorldEnabled',
        path: 'apps._default.open_world_enabled',
        group: 'features',
        type: 'boolean',
        defaultOn: true,
    },
    {
        key: 'appsDefaultDefaultToolsApprovalMode',
        path: 'apps._default.default_tools_approval_mode',
        group: 'features',
        type: 'string',
        choices: ['auto', 'prompt', 'writes', 'approve'],
    },
    {
        key: 'appsDefaultApprovalsReviewer',
        path: 'apps._default.approvals_reviewer',
        group: 'features',
        type: 'string',
        choices: ['user', 'auto_review'],
    },
    { key: 'agentsDefinitions', path: 'agents.<name>', group: 'features', type: 'directEdit' },
    { key: 'skillsConfig', path: 'skills.config', group: 'features', type: 'directEdit' },
    { key: 'hooks', path: 'hooks', group: 'features', type: 'directEdit', linkTab: 'hooks' },
    { key: 'mcpServers', path: 'mcp_servers.<id>', group: 'features', type: 'directEdit' },
    {
        key: 'mcpEnterpriseManagedAuth',
        path: 'mcp_enterprise_managed_auth',
        group: 'features',
        type: 'directEdit',
    },
    { key: 'marketplaces', path: 'marketplaces.<name>', group: 'features', type: 'directEdit' },
    // plugins._default.enabled は真偽値だが、空のテーブルは enabled = true、テーブルなしは提供元やアカウントの設定に従う。
    // 表から未設定に戻すと空のテーブルが残り、表示と動作が食い違うため直接編集とする。
    { key: 'pluginsDefaultEnabled', path: 'plugins._default.enabled', group: 'features', type: 'directEdit' },
    { key: 'pluginsEnabled', path: 'plugins.<plugin>.enabled', group: 'features', type: 'directEdit' },
    {
        key: 'pluginsMcpServers',
        path: 'plugins.<plugin>.mcp_servers',
        group: 'features',
        type: 'directEdit',
    },
    { key: 'pluginsApps', path: 'plugins.<plugin>.apps', group: 'features', type: 'directEdit' },
    { key: 'apps', path: 'apps.<id>', group: 'features', type: 'directEdit' },
    { key: 'toolSuggest', path: 'tool_suggest', group: 'features', type: 'directEdit' },
    // tools.web_search は boolean | object のハイブリッド型。単純値になるとは限らないため直接編集。
    { key: 'toolsWebSearch', path: 'tools.web_search', group: 'features', type: 'directEdit' },
    // features.code_mode / features.rollout_budget は boolean でもテーブル（enabled ほか）でも書けるハイブリッド型。
    // 配下の値を個別行に分解すると boolean とテーブルの書き込みが競合しうるため、親を直接編集とする。
    { key: 'featuresCodeMode', path: 'features.code_mode', group: 'features', type: 'directEdit' },
    { key: 'featuresRolloutBudget', path: 'features.rollout_budget', group: 'features', type: 'directEdit' },
    {
        key: 'browserUseDefaultOriginPolicy',
        path: 'browser_use.default_origin_policy',
        group: 'features',
        type: 'directEdit',
    },
    { key: 'browserUseOrigins', path: 'browser_use.origins.<origin>', group: 'features', type: 'directEdit' },
    {
        key: 'computerUseMacosBundleIds',
        path: 'computer_use.macos.bundle_ids',
        group: 'features',
        type: 'directEdit',
    },
    {
        key: 'computerUseWindowsAllowedAppIds',
        path: 'computer_use.windows.always_allowed_app_ids',
        group: 'features',
        type: 'directEdit',
    },
    { key: 'computerUseWindowsAumids', path: 'computer_use.windows.aumids', group: 'features', type: 'directEdit' },
    { key: 'computerUseWindowsExes', path: 'computer_use.windows.exes', group: 'features', type: 'directEdit' },
    {
        key: 'desktopCustomFileHandlers',
        path: 'desktop.custom_file_handlers',
        group: 'features',
        type: 'directEdit',
        linkTab: 'externalCommands',
    },
];

// ============================================================
// 公式スキルリポジトリ（OpenAI 公式 skills）
// ============================================================

// clone/pull のソース。
export const OFFICIAL_SKILLS_REPO_URL = 'https://github.com/openai/skills.git';
// 既定ブランチ。
export const OFFICIAL_SKILLS_REPO_BRANCH = 'main';
// リポジトリ内のスキル格納ディレクトリ（リポジトリルートからの相対。'' はルート直下から探索）。
// openai/skills はユーザー向けカタログを skills/.curated 配下に置いている
// （skills/.system は Codex 本体同梱の内部スキルのため対象外）。
// スキャナはドット始まりディレクトリへ潜らないため、探索起点自体を .curated に向ける。
export const OFFICIAL_SKILLS_REPO_SUBDIR = 'skills/.curated';
// clone 先ディレクトリ名（app.getPath('userData')/repos/<dir>）。
export const OFFICIAL_SKILLS_REPO_DIRNAME = 'openai-skills';
