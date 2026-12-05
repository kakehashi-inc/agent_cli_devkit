import { ipcRenderer } from 'electron';
import {
    PI_ASSET_CHANNELS,
    PI_CLEANUP_CHANNELS,
    PI_MCP_CHANNELS,
    PI_PLUGIN_CHANNELS,
    PI_SETTINGS_CHANNELS,
} from '../../shared/agents/pi/constants';
import type { PiIpcApi } from '../../shared/agents/pi/ipc';
import type { AssetKind, CleanupSelection, PiEnvironment, SettingsValues } from '../../shared/agents/pi/types';
import { profileChannels } from '../../shared/agents/profile/channels';
import { createProfileApi } from './profileApi';

export const piApi: PiIpcApi = {
    profile: createProfileApi(profileChannels('pi')),
    mcp: {
        getEnvironments: refresh => ipcRenderer.invoke(PI_MCP_CHANNELS.GET_ENVIRONMENTS, refresh),
        getMCPServers: env => ipcRenderer.invoke(PI_MCP_CHANNELS.GET_MCP_SERVERS, env),
        enableMCPServer: (env, name) => ipcRenderer.invoke(PI_MCP_CHANNELS.ENABLE, env, name),
        disableMCPServer: (env, name) => ipcRenderer.invoke(PI_MCP_CHANNELS.DISABLE, env, name),
        reorderMCPServers: (env, names) => ipcRenderer.invoke(PI_MCP_CHANNELS.REORDER, env, names),
        reorderDisabledMCPServers: (env, names) => ipcRenderer.invoke(PI_MCP_CHANNELS.REORDER_DISABLED, env, names),
    },
    asset: {
        getEnvironments: refresh => ipcRenderer.invoke(PI_ASSET_CHANNELS.GET_ENVIRONMENTS, refresh),
        list: (env: PiEnvironment, kind: AssetKind) => ipcRenderer.invoke(PI_ASSET_CHANNELS.LIST, env, kind),
        readEntry: (env, kind, rel) => ipcRenderer.invoke(PI_ASSET_CHANNELS.READ_ENTRY, env, kind, rel),
        revealEntry: (env, kind, rel) => ipcRenderer.invoke(PI_ASSET_CHANNELS.REVEAL_ENTRY, env, kind, rel),
        download: (env, kind, rels) => ipcRenderer.invoke(PI_ASSET_CHANNELS.DOWNLOAD, env, kind, rels),
        inspectUpload: (env, kind) => ipcRenderer.invoke(PI_ASSET_CHANNELS.INSPECT_UPLOAD, env, kind),
        upload: (env, kind, path, overwrite) =>
            ipcRenderer.invoke(PI_ASSET_CHANNELS.UPLOAD, env, kind, path, overwrite),
        uploadFile: (env, kind, path, overwrite) =>
            ipcRenderer.invoke(PI_ASSET_CHANNELS.UPLOAD_FILE, env, kind, path, overwrite),
        deleteSelected: (env, kind, rels) => ipcRenderer.invoke(PI_ASSET_CHANNELS.DELETE, env, kind, rels),
    },
    plugin: {
        getEnvironments: refresh => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.GET_ENVIRONMENTS, refresh),
        list: env => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.LIST, env),
        catalog: env => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.CATALOG, env),
        install: (env, id) => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.INSTALL, env, id),
        installFromSource: (env, source) => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.INSTALL_SOURCE, env, source),
        uninstall: (env, id) => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.UNINSTALL, env, id),
        setEnabled: (env, id, enabled) => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.SET_ENABLED, env, id, enabled),
        addMarketplace: (env, source) => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.ADD_MARKETPLACE, env, source),
        removeMarketplace: (env, name) => ipcRenderer.invoke(PI_PLUGIN_CHANNELS.REMOVE_MARKETPLACE, env, name),
    },
    cleanup: {
        getEnvironments: refresh => ipcRenderer.invoke(PI_CLEANUP_CHANNELS.GET_ENVIRONMENTS, refresh),
        scan: env => ipcRenderer.invoke(PI_CLEANUP_CHANNELS.SCAN, env),
        delete: (env: PiEnvironment, selection: CleanupSelection) =>
            ipcRenderer.invoke(PI_CLEANUP_CHANNELS.DELETE, env, selection),
    },
    settings: {
        getEnvironments: refresh => ipcRenderer.invoke(PI_SETTINGS_CHANNELS.GET_ENVIRONMENTS, refresh),
        read: env => ipcRenderer.invoke(PI_SETTINGS_CHANNELS.READ, env),
        readRaw: env => ipcRenderer.invoke(PI_SETTINGS_CHANNELS.READ_RAW, env),
        write: (env: PiEnvironment, values: SettingsValues, base: SettingsValues) =>
            ipcRenderer.invoke(PI_SETTINGS_CHANNELS.WRITE, env, values, base),
        writeRaw: (env, raw, baseRevision) =>
            ipcRenderer.invoke(PI_SETTINGS_CHANNELS.WRITE_RAW, env, raw, baseRevision),
    },
};
