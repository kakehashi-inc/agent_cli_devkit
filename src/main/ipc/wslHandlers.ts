import { ipcMain } from 'electron';
import { AGENT_INSTALL_CHANNELS, WSL_CHANNELS } from '../../shared/constants';
import type { AgentCliRunner } from '../services/common/cli/AgentCliRunner';
import { AGENT_INSTALL_CHECKS, detectInstalledAgents } from '../services/common/agentInstall';
import type { WslDetector } from '../services/common/wsl/WslDetector';

/** WSL と、agent のインストールの判定の IPC ハンドラを登録する。 */
export function registerWslHandlers(detector: WslDetector, runner: AgentCliRunner): void {
    ipcMain.handle(WSL_CHANNELS.GET_MISSING_COMMANDS, () =>
        detector.getMissingCommands(AGENT_INSTALL_CHECKS.map(check => check.wslTest))
    );
    ipcMain.handle(AGENT_INSTALL_CHANNELS.GET_INSTALLED, () => detectInstalledAgents(detector, runner));
}
