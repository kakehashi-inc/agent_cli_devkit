// CLIアップデートの renderer 向けブリッジ
import { ipcRenderer } from 'electron';
import { CLI_UPDATE_CHANNELS } from '../shared/cliUpdate/constants';
import type { CliUpdateIpcApi } from '../shared/cliUpdate/ipc';

export const cliUpdateApi: CliUpdateIpcApi = {
    getEnvironments: refresh => ipcRenderer.invoke(CLI_UPDATE_CHANNELS.GET_ENVIRONMENTS, refresh),
    check: env => ipcRenderer.invoke(CLI_UPDATE_CHANNELS.CHECK, env),
    update: (env, agentId) => ipcRenderer.invoke(CLI_UPDATE_CHANNELS.UPDATE, env, agentId),
};
