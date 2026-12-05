// pi coding agent のエージェントディレクトリ。pi の既定の場所に固定し、PI_CODING_AGENT_DIR や --agent-dir で
// 指定した別の場所は扱わない。
export const PI_AGENT_DIR = '.pi/agent';
// pi の全体設定。MCP の機能を止める指定（extensions の PI_MCP_FEATURE_EXCLUSION）と、スキルとプロンプトテンプレートの
// 読み込みを 1 件ずつ止める指定（skills・prompts の配列）の確認に使う。
export const PI_SETTINGS_REL = `${PI_AGENT_DIR}/settings.json`;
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
// settings.json の extensions 配列にこの要素があると、pi は組み込みの MCP の機能を読み込まない。
export const PI_MCP_FEATURE_EXCLUSION = '-builtin:mcp';

export const PI_CLI_COMMAND = 'pi';
// アプリが起動する pi に付ける環境変数。pi のパッケージ操作が起動する git が資格情報やホスト鍵の確認を
// 端末で待たずに失敗し、出力に色の制御文字が入らないようにする（値に二重引用符を含めない）。
export const PI_CLI_ENVIRONMENT: Readonly<Record<string, string>> = {
    GIT_TERMINAL_PROMPT: '0',
    GIT_SSH_COMMAND: 'ssh -o BatchMode=yes',
    FORCE_COLOR: '0',
};
// WSL distro の検出はエージェントディレクトリの有無で行う。
export const PI_WSL_CLI_TEST = `test -d ~/${PI_AGENT_DIR}`;

export const PI_MCP_CHANNELS = {
    GET_ENVIRONMENTS: 'pi-mcp:get-environments',
    GET_MCP_SERVERS: 'pi-mcp:get-mcp-servers',
    ENABLE: 'pi-mcp:enable-mcp-server',
    DISABLE: 'pi-mcp:disable-mcp-server',
    REORDER: 'pi-mcp:reorder-mcp-servers',
    REORDER_DISABLED: 'pi-mcp:reorder-disabled-mcp-servers',
} as const;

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
