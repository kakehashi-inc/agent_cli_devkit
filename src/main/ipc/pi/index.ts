import { BrowserWindow, ipcMain } from 'electron';
import { PI_CLI_COMMAND, PI_CLI_ENVIRONMENT, PI_MCP_CHANNELS } from '../../../shared/agents/pi/constants';
import type { PiEnvironment } from '../../../shared/agents/pi/types';
import { AgentCliRunner } from '../../services/common/cli/AgentCliRunner';
import { WslDetector } from '../../services/common/wsl/WslDetector';
import { PiMcpManager } from '../../services/pi/PiMcpManager';

export function registerPiIpcHandlers(
    detector: WslDetector,
    runner: AgentCliRunner,
    // 他 agent と同じ形で受け取る。MCP 画面はダイアログを開かないため使わない。
    _getMainWindow: () => BrowserWindow | null
): void {
    runner.setCliEnvironment(PI_CLI_COMMAND, PI_CLI_ENVIRONMENT);

    // refresh が true のときは WSL distro の検出結果を破棄してから環境を列挙する
    // （WSL への pi の導入・削除をアプリの再起動なしで反映するため）。
    const listEnvironments = <T>(refresh: unknown, list: () => Promise<T>): Promise<T> => {
        if (refresh === true) {
            detector.invalidate();
        }
        return list();
    };

    const mcp = new PiMcpManager(detector);
    ipcMain.handle(PI_MCP_CHANNELS.GET_ENVIRONMENTS, (_, refresh: unknown) =>
        listEnvironments(refresh, () => mcp.getEnvironments())
    );
    ipcMain.handle(PI_MCP_CHANNELS.GET_MCP_SERVERS, (_, env: PiEnvironment) => mcp.getMCPServers(env));
    ipcMain.handle(PI_MCP_CHANNELS.ENABLE, (_, env: PiEnvironment, name: string) => mcp.enableMCPServer(env, name));
    ipcMain.handle(PI_MCP_CHANNELS.DISABLE, (_, env: PiEnvironment, name: string) => mcp.disableMCPServer(env, name));
    ipcMain.handle(PI_MCP_CHANNELS.REORDER, (_, env: PiEnvironment, names: string[]) =>
        mcp.reorderMCPServers(env, names)
    );
    ipcMain.handle(PI_MCP_CHANNELS.REORDER_DISABLED, (_, env: PiEnvironment, names: string[]) =>
        mcp.reorderDisabledMCPServers(env, names)
    );
}
