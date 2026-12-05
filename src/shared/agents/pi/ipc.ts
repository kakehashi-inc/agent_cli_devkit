import type { AssetKind, AssetListReport, AssetOpResult, MCPServers, PiEnvironment, PiMcpEnvInfo } from './types';
import type { ProfileApi } from '../profile/types';

// getEnvironments の refresh=true は、WSL distro の検出結果を破棄して検出し直す要求。
export interface PiIpcApi {
    profile: ProfileApi;
    mcp: {
        getEnvironments(refresh?: boolean): Promise<PiMcpEnvInfo[]>;
        getMCPServers(env: PiEnvironment): Promise<MCPServers>;
        enableMCPServer(env: PiEnvironment, serverName: string): Promise<MCPServers>;
        disableMCPServer(env: PiEnvironment, serverName: string): Promise<MCPServers>;
        reorderMCPServers(env: PiEnvironment, serverNames: string[]): Promise<MCPServers>;
        reorderDisabledMCPServers(env: PiEnvironment, serverNames: string[]): Promise<MCPServers>;
    };
    asset: {
        getEnvironments(refresh?: boolean): Promise<{ env: PiEnvironment; label: string }[]>;
        list(env: PiEnvironment, kind: AssetKind): Promise<AssetListReport>;
        readEntry(env: PiEnvironment, kind: AssetKind, relPath: string): Promise<AssetOpResult>;
        revealEntry(env: PiEnvironment, kind: AssetKind, relPath: string): Promise<AssetOpResult>;
        download(env: PiEnvironment, kind: AssetKind, relPaths: string[]): Promise<AssetOpResult>;
        inspectUpload(env: PiEnvironment, kind: AssetKind): Promise<AssetOpResult>;
        upload(env: PiEnvironment, kind: AssetKind, zipPath: string, overwrite: boolean): Promise<AssetOpResult>;
        uploadFile(env: PiEnvironment, kind: AssetKind, filePath: string, overwrite: boolean): Promise<AssetOpResult>;
        deleteSelected(env: PiEnvironment, kind: AssetKind, relPaths: string[]): Promise<AssetOpResult>;
    };
}
