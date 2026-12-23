import { ipcMain } from 'electron';
import type { AgentEnvironment } from '../../shared/agents/types';
import { CLI_UPDATE_CHANNELS } from '../../shared/cliUpdate/constants';
import { CLI_UPDATE_SPECS } from '../services/cliUpdate/cliUpdateSpecs';
import { CliUpdateService } from '../services/cliUpdate/CliUpdateService';
import { fetchText } from '../services/cliUpdate/fetchText';
import type { AgentCliRunner } from '../services/common/cli/AgentCliRunner';
import type { WslDetector } from '../services/common/wsl/WslDetector';

/** CLIアップデートの IPC ハンドラを登録する。 */
export function registerCliUpdateHandlers(detector: WslDetector, runner: AgentCliRunner): void {
    const service = new CliUpdateService(detector, runner, CLI_UPDATE_SPECS, fetchText);
    ipcMain.handle(CLI_UPDATE_CHANNELS.GET_ENVIRONMENTS, (_, refresh?: boolean) =>
        service.getEnvironments(refresh === true)
    );
    ipcMain.handle(CLI_UPDATE_CHANNELS.CHECK, (_, env: AgentEnvironment) => service.check(env));
    ipcMain.handle(CLI_UPDATE_CHANNELS.UPDATE, (_, env: AgentEnvironment, agentId: string) =>
        service.update(env, agentId)
    );
}
