import {
    PI_DISABLED_MCP_REL,
    PI_MCP_BUILTIN_EXTENSION,
    PI_MCP_CONFIG_REL,
    PI_MCP_ENTRY_ENABLED_KEY,
    PI_MCP_SERVERS_KEY,
    PI_SETTINGS_REL,
    PI_WSL_CLI_TEST,
} from '../../../shared/agents/pi/constants';
import type { McpEnvNotice } from '../../../shared/agents/pi/types';
import { globMatch } from '../../utils/globMatch';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import { JsonMcpManager } from '../common/json/JsonMcpManager';
import { readStrictJsonFile } from '../common/json/jsonConfigFile';
import type { HomeFs } from '../common/wsl/HomeFs';
import { WslDetector } from '../common/wsl/WslDetector';
import { piNativeAvailable } from './piCli';

/**
 * settings.json の extensions 配列の止める・戻す指定のうえで、組み込みの MCP の機能を pi が読み込むか。
 * pi と同じく、`!pattern` が拡張名に一致すると止め、`+名前` が完全に一致すると戻し、`-名前` が完全に一致すると止める
 * （後のものが優先）。
 */
function isMcpFeatureEnabled(extensions: readonly unknown[]): boolean {
    const entries = extensions.filter((item): item is string => typeof item === 'string');
    const withPrefix = (prefix: string) => entries.filter(entry => entry.startsWith(prefix)).map(e => e.slice(1));
    const exact = (pattern: string) =>
        (pattern.startsWith('./') || pattern.startsWith('.\\') ? pattern.slice(2) : pattern) ===
        PI_MCP_BUILTIN_EXTENSION;
    let enabled = true;
    if (withPrefix('!').some(pattern => globMatch(PI_MCP_BUILTIN_EXTENSION, pattern))) enabled = false;
    if (withPrefix('+').some(exact)) enabled = true;
    if (withPrefix('-').some(exact)) enabled = false;
    return enabled;
}

/**
 * settings.json の extensions 配列が組み込みの MCP の機能を止めていれば feature-disabled を返す。
 * settings.json が無い・読めない場合と、extensions が配列でない場合は注記を返さない。
 */
async function piMcpNotices(fs: HomeFs): Promise<McpEnvNotice[]> {
    try {
        const { root } = await readStrictJsonFile(fs, PI_SETTINGS_REL, { allowEmpty: true });
        const extensions = root.extensions;
        return Array.isArray(extensions) && !isMcpFeatureEnabled(extensions) ? ['feature-disabled'] : [];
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
    constructor(detector: WslDetector, runner: AgentCliRunner) {
        super(detector, {
            configRel: PI_MCP_CONFIG_REL,
            disabledRel: PI_DISABLED_MCP_REL,
            rootKey: PI_MCP_SERVERS_KEY,
            wslTest: PI_WSL_CLI_TEST,
            nativeAvailable: () => piNativeAvailable(runner),
            syntax: 'strict',
            entryEnabledKey: PI_MCP_ENTRY_ENABLED_KEY,
            environmentNotices: piMcpNotices,
        });
    }
}
