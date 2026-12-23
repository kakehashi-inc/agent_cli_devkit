import { CLAUDE_CLI_COMMAND, CLAUDE_CODE_SETTINGS_FILENAME, CLAUDE_DIR } from '../../../shared/agents/claude/constants';
import type { CliUpdateSpec, LatestVersionContext } from '../cliUpdate/CliUpdateSpec';
import { stripBom } from '../common/json/stripBom';
import { HomeFs } from '../common/wsl/HomeFs';

// 公式インストーラと同じ配信元。チャンネル名のファイルに版だけが書かれている
const RELEASES_URL = 'https://downloads.claude.ai/claude-code-releases';

/** settings.json の autoUpdatesChannel（`claude update` が従うチャンネル）。読めないときと未設定は latest。 */
async function updateChannel({ env, detector }: LatestVersionContext): Promise<'latest' | 'stable'> {
    try {
        const text = await new HomeFs(env, detector).readText(`${CLAUDE_DIR}/${CLAUDE_CODE_SETTINGS_FILENAME}`);
        const settings = text === null ? null : (JSON.parse(stripBom(text)) as { autoUpdatesChannel?: unknown } | null);
        return settings?.autoUpdatesChannel === 'stable' ? 'stable' : 'latest';
    } catch {
        return 'latest';
    }
}

export const CLAUDE_CLI_UPDATE: CliUpdateSpec = {
    id: 'claude',
    command: CLAUDE_CLI_COMMAND,
    updateArgs: ['update'],
    latest: async context => context.fetchText(`${RELEASES_URL}/${await updateChannel(context)}`),
};
