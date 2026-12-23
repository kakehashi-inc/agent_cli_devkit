import { OPENCODE_CLI_COMMAND } from '../../../shared/agents/opencode/constants';
import type { OpenCodeEnvironment } from '../../../shared/agents/opencode/types';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';

const OPENCODE_2_VERSION = /^(?:opencode\s+)?v?2\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/i;

/** Whether the first line printed by opencode --version is a release of OpenCode 2. */
export function isOpenCode2Version(versionLine: string): boolean {
    return OPENCODE_2_VERSION.test(versionLine);
}

/** Check for OpenCode 2 using the cached result of opencode --version in the selected environment. */
export async function openCodeCliAvailable(runner: AgentCliRunner, env: OpenCodeEnvironment): Promise<boolean> {
    const { available, version } = await runner.checkCli(env, OPENCODE_CLI_COMMAND);
    return available && version !== null && isOpenCode2Version(version);
}
