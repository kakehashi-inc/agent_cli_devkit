import { GROK_CLI_COMMAND } from '../../../shared/agents/grok/constants';
import { jsonStringField, type CliUpdateSpec } from '../cliUpdate/CliUpdateSpec';

const CHECK_TIMEOUT_MS = 60_000;

export const GROK_CLI_UPDATE: CliUpdateSpec = {
    id: 'grok',
    command: GROK_CLI_COMMAND,
    updateArgs: ['update'],
    // 更新せずに調べる手段が CLI にあり、設定したチャンネルと導入方法に合う版を返す
    latest: async ({ env, runner }) => {
        const result = await runner.run(env, GROK_CLI_COMMAND, ['update', '--check', '--json'], CHECK_TIMEOUT_MS);
        if (!result.ok) throw new Error(result.stderr.trim() || result.stdout.trim());
        return jsonStringField(result.stdout, 'latestVersion');
    },
};
