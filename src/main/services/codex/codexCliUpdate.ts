import { CODEX_CLI_COMMAND } from '../../../shared/agents/codex/constants';
import { jsonStringField, type CliUpdateSpec } from '../cliUpdate/CliUpdateSpec';

// 公式インストーラと同じ配信元。前者を先に使い、取得できないときに後者を使う
const RELEASE_URLS = [
    'https://releases.openai.com/codex/channels/latest',
    'https://api.github.com/repos/openai/codex/releases/latest',
];

export const CODEX_CLI_UPDATE: CliUpdateSpec = {
    id: 'codex',
    command: CODEX_CLI_COMMAND,
    updateArgs: ['update'],
    latest: async ({ fetchText }) => {
        const [primary, fallback] = RELEASE_URLS;
        try {
            return jsonStringField(await fetchText(primary), 'tag_name');
        } catch {
            return jsonStringField(await fetchText(fallback), 'tag_name');
        }
    },
};
