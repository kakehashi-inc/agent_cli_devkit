import { PI_CLI_COMMAND } from '../../../shared/agents/pi/constants';
import { jsonStringField, type CliUpdateSpec } from '../cliUpdate/CliUpdateSpec';

// `pi update` と同じ配信元
const LATEST_URL = 'https://pi.dev/api/latest-version';

export const PI_CLI_UPDATE: CliUpdateSpec = {
    id: 'pi',
    command: PI_CLI_COMMAND,
    // --self は pi 本体だけを更新する（導入済みのパッケージは更新しない）
    updateArgs: ['update', '--self'],
    latest: async ({ fetchText }) => jsonStringField(await fetchText(LATEST_URL), 'version'),
};
