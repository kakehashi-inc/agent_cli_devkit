import { AGY_CLI_COMMAND } from '../../../shared/agents/agy/constants';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { jsonStringField, type CliUpdateSpec } from '../cliUpdate/CliUpdateSpec';

// 公式インストーラと同じ配信元。OS と CPU ごとのマニフェストに版が書かれている
const MANIFESTS_URL = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests';

/** 環境に合うマニフェストの名前（例 windows_amd64）。 */
function manifestName(env: AgentEnvironment): string {
    const host = process.platform === 'win32' ? 'windows' : process.platform;
    return `${env.kind === 'wsl' ? 'linux' : host}_${process.arch === 'arm64' ? 'arm64' : 'amd64'}`;
}

export const AGY_CLI_UPDATE: CliUpdateSpec = {
    id: 'agy',
    command: AGY_CLI_COMMAND,
    updateArgs: ['update'],
    latest: async ({ env, fetchText }) =>
        jsonStringField(await fetchText(`${MANIFESTS_URL}/${manifestName(env)}.json`), 'version'),
};
