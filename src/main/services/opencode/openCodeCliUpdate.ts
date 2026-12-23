import { OPENCODE_CLI_COMMAND } from '../../../shared/agents/opencode/constants';
import { jsonStringField, type CliUpdateSpec } from '../cliUpdate/CliUpdateSpec';
import { isOpenCode2Version } from './openCodeCli';

// `opencode upgrade` と同じ配信元。入っている版を渡すと、その版から更新できる版を返す
const LATEST_URL = 'https://opencode.ai/update/api/latest/cli/npm';

export const OPENCODE_CLI_UPDATE: CliUpdateSpec = {
    id: 'opencode',
    command: OPENCODE_CLI_COMMAND,
    updateArgs: ['upgrade'],
    accepts: isOpenCode2Version,
    latest: async ({ current, fetchText }) =>
        jsonStringField(await fetchText(`${LATEST_URL}?current=${encodeURIComponent(current)}`), 'version'),
};
