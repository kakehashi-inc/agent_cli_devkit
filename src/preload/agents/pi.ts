import { ipcRenderer } from 'electron';
import { PI_MCP_CHANNELS } from '../../shared/agents/pi/constants';
import type { PiIpcApi } from '../../shared/agents/pi/ipc';

export const piApi: PiIpcApi = {
    mcp: {
        getEnvironments: refresh => ipcRenderer.invoke(PI_MCP_CHANNELS.GET_ENVIRONMENTS, refresh),
        getMCPServers: env => ipcRenderer.invoke(PI_MCP_CHANNELS.GET_MCP_SERVERS, env),
        enableMCPServer: (env, name) => ipcRenderer.invoke(PI_MCP_CHANNELS.ENABLE, env, name),
        disableMCPServer: (env, name) => ipcRenderer.invoke(PI_MCP_CHANNELS.DISABLE, env, name),
        reorderMCPServers: (env, names) => ipcRenderer.invoke(PI_MCP_CHANNELS.REORDER, env, names),
        reorderDisabledMCPServers: (env, names) => ipcRenderer.invoke(PI_MCP_CHANNELS.REORDER_DISABLED, env, names),
    },
};
