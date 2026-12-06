import { BrowserWindow, ipcMain } from 'electron';
import {
    PI_ASSET_CHANNELS,
    PI_CLEANUP_CHANNELS,
    PI_CLI_COMMAND,
    PI_CLI_ENVIRONMENT,
    PI_MCP_CHANNELS,
    PI_PLUGIN_CHANNELS,
    PI_SETTINGS_CHANNELS,
} from '../../../shared/agents/pi/constants';
import { PI_PROFILE_SPEC } from '../../../shared/agents/pi/profileTabs';
import type { AssetKind, CleanupSelection, PiEnvironment, SettingsValues } from '../../../shared/agents/pi/types';
import { profileChannels } from '../../../shared/agents/profile/channels';
import { AgentCliRunner } from '../../services/common/cli/AgentCliRunner';
import { ProfileManager } from '../../services/common/profile/ProfileManager';
import { WslDetector } from '../../services/common/wsl/WslDetector';
import { PiAssetManager } from '../../services/pi/PiAssetManager';
import { PiCleanupManager } from '../../services/pi/PiCleanupManager';
import { PiMcpManager } from '../../services/pi/PiMcpManager';
import { PiPluginManager } from '../../services/pi/PiPluginManager';
import { PiSettingsManager } from '../../services/pi/PiSettingsManager';
import { piPromptLoadRule } from '../../services/pi/piPromptLoadRule';
import { registerProfileHandlers } from '../common/profileHandlers';

export function registerPiIpcHandlers(
    detector: WslDetector,
    runner: AgentCliRunner,
    getMainWindow: () => BrowserWindow | null
): void {
    runner.setCliEnvironment(PI_CLI_COMMAND, PI_CLI_ENVIRONMENT);

    // refresh が true のときは WSL distro の検出結果（withCli のときは CLI の検出結果も）を破棄してから環境を列挙する
    // （pi の導入・削除をアプリの再起動なしで反映するため）。
    const listEnvironments = <T>(refresh: unknown, list: () => Promise<T>, withCli = false): Promise<T> => {
        if (refresh === true) {
            if (withCli) runner.invalidate();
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

    const asset = new PiAssetManager(detector);
    ipcMain.handle(PI_ASSET_CHANNELS.GET_ENVIRONMENTS, (_, refresh: unknown) =>
        listEnvironments(refresh, () => asset.getEnvironments())
    );
    ipcMain.handle(PI_ASSET_CHANNELS.LIST, (_, env: PiEnvironment, kind: AssetKind) => asset.list(env, kind));
    ipcMain.handle(PI_ASSET_CHANNELS.READ_ENTRY, (_, env: PiEnvironment, kind: AssetKind, rel: string) =>
        asset.readEntry(env, kind, rel)
    );
    ipcMain.handle(PI_ASSET_CHANNELS.REVEAL_ENTRY, (_, env: PiEnvironment, kind: AssetKind, rel: string) =>
        asset.revealEntry(env, kind, rel)
    );
    ipcMain.handle(PI_ASSET_CHANNELS.DOWNLOAD, (_, env: PiEnvironment, kind: AssetKind, rels: string[]) =>
        asset.download(env, kind, rels, getMainWindow())
    );
    ipcMain.handle(PI_ASSET_CHANNELS.INSPECT_UPLOAD, (_, env: PiEnvironment, kind: AssetKind) =>
        asset.inspectUpload(env, kind, getMainWindow())
    );
    ipcMain.handle(
        PI_ASSET_CHANNELS.UPLOAD,
        (_, env: PiEnvironment, kind: AssetKind, path: string, overwrite: boolean) =>
            asset.upload(env, kind, path, overwrite)
    );
    ipcMain.handle(
        PI_ASSET_CHANNELS.UPLOAD_FILE,
        (_, env: PiEnvironment, kind: AssetKind, path: string, overwrite: boolean) =>
            asset.uploadFile(env, kind, path, overwrite)
    );
    ipcMain.handle(PI_ASSET_CHANNELS.DELETE, (_, env: PiEnvironment, kind: AssetKind, rels: string[]) =>
        asset.deleteSelected(env, kind, rels)
    );

    const plugin = new PiPluginManager(detector, runner);
    ipcMain.handle(PI_PLUGIN_CHANNELS.GET_ENVIRONMENTS, (_, refresh: unknown) =>
        listEnvironments(refresh, () => plugin.getEnvironments(), true)
    );
    ipcMain.handle(PI_PLUGIN_CHANNELS.LIST, (_, env: PiEnvironment) => plugin.list(env));
    ipcMain.handle(PI_PLUGIN_CHANNELS.CATALOG, (_, env: PiEnvironment) => plugin.catalog(env));
    ipcMain.handle(PI_PLUGIN_CHANNELS.INSTALL, (_, env: PiEnvironment, id: string) => plugin.install(env, id));
    ipcMain.handle(PI_PLUGIN_CHANNELS.INSTALL_SOURCE, (_, env: PiEnvironment, source: string) =>
        plugin.installFromSource(env, source)
    );
    ipcMain.handle(PI_PLUGIN_CHANNELS.UNINSTALL, (_, env: PiEnvironment, id: string) => plugin.uninstall(env, id));
    ipcMain.handle(PI_PLUGIN_CHANNELS.SET_ENABLED, (_, env: PiEnvironment, id: string, enabled: boolean) =>
        plugin.setEnabled(env, id, enabled)
    );
    ipcMain.handle(PI_PLUGIN_CHANNELS.ADD_MARKETPLACE, (_, env: PiEnvironment, source: string) =>
        plugin.addMarketplace(env, source)
    );
    ipcMain.handle(PI_PLUGIN_CHANNELS.REMOVE_MARKETPLACE, (_, env: PiEnvironment, name: string) =>
        plugin.removeMarketplace(env, name)
    );

    const settings = new PiSettingsManager(detector);
    ipcMain.handle(PI_SETTINGS_CHANNELS.GET_ENVIRONMENTS, (_, refresh: unknown) =>
        listEnvironments(refresh, () => settings.getEnvironments())
    );
    ipcMain.handle(PI_SETTINGS_CHANNELS.READ, (_, env: PiEnvironment) => settings.read(env));
    ipcMain.handle(PI_SETTINGS_CHANNELS.READ_RAW, (_, env: PiEnvironment) => settings.readRaw(env));
    ipcMain.handle(PI_SETTINGS_CHANNELS.WRITE, (_, env: PiEnvironment, values: SettingsValues, base: SettingsValues) =>
        settings.write(env, values, base)
    );
    ipcMain.handle(PI_SETTINGS_CHANNELS.WRITE_RAW, (_, env: PiEnvironment, raw: string, baseRevision: string) =>
        settings.writeRaw(env, raw, baseRevision)
    );

    const cleanup = new PiCleanupManager(detector);
    ipcMain.handle(PI_CLEANUP_CHANNELS.GET_ENVIRONMENTS, (_, refresh: unknown) =>
        listEnvironments(refresh, () => cleanup.getEnvironments())
    );
    ipcMain.handle(PI_CLEANUP_CHANNELS.SCAN, (_, env: PiEnvironment) => cleanup.scan(env));
    ipcMain.handle(PI_CLEANUP_CHANNELS.DELETE, (_, env: PiEnvironment, selection: CleanupSelection) =>
        cleanup.deleteSelected(env, selection)
    );

    registerProfileHandlers(
        profileChannels('pi'),
        new ProfileManager(detector, PI_PROFILE_SPEC, undefined, { 'pi-prompts': piPromptLoadRule }),
        getMainWindow
    );
}
