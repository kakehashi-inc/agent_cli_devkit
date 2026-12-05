import {
    PI_DISABLED_MCP_REL,
    PI_MCP_CONFIG_REL,
    PI_MCP_ENTRY_ENABLED_KEY,
    PI_MCP_FEATURE_EXCLUSION,
    PI_MCP_SERVERS_KEY,
    PI_SETTINGS_REL,
    PI_WSL_CLI_TEST,
} from '../../../shared/agents/pi/constants';
import type { McpEnvNotice } from '../../../shared/agents/pi/types';
import { JsonMcpManager } from '../common/json/JsonMcpManager';
import { readStrictJsonFile } from '../common/json/jsonConfigFile';
import type { HomeFs } from '../common/wsl/HomeFs';
import { WslDetector } from '../common/wsl/WslDetector';

/**
 * settings.json の extensions 配列に組み込みの MCP の機能を止める要素があれば feature-disabled を返す。
 * settings.json が無い・読めない場合と、extensions が配列でない場合は注記を返さない。
 */
async function piMcpNotices(fs: HomeFs): Promise<McpEnvNotice[]> {
    try {
        const { root } = await readStrictJsonFile(fs, PI_SETTINGS_REL, { allowEmpty: true });
        const extensions = root.extensions;
        return Array.isArray(extensions) && extensions.includes(PI_MCP_FEATURE_EXCLUSION) ? ['feature-disabled'] : [];
    } catch (error) {
        console.error(`Failed to read ${PI_SETTINGS_REL}:`, error);
        return [];
    }
}

/**
 * pi（~/.pi/agent/mcp.json）の MCP サーバーを管理する。
 * pi と同じく先頭の BOM を除いて厳密な JSON として読み、無効化したサーバーは mcp-disabled.json へエントリごと退避する。
 * エントリ自身の "enabled": false は書き換えず、一覧の行の注記にする。
 */
export class PiMcpManager extends JsonMcpManager {
    constructor(detector: WslDetector) {
        super(detector, {
            configRel: PI_MCP_CONFIG_REL,
            disabledRel: PI_DISABLED_MCP_REL,
            rootKey: PI_MCP_SERVERS_KEY,
            wslTest: PI_WSL_CLI_TEST,
            syntax: 'strict',
            entryEnabledKey: PI_MCP_ENTRY_ENABLED_KEY,
            environmentNotices: piMcpNotices,
        });
    }
}
