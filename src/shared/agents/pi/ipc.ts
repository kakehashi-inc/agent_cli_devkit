import type { MCPServers, PiEnvironment, PiMcpEnvInfo } from './types';

// getEnvironments の refresh=true は、WSL distro の検出結果を破棄して検出し直す要求。
export interface PiIpcApi {
    mcp: {
        getEnvironments(refresh?: boolean): Promise<PiMcpEnvInfo[]>;
        getMCPServers(env: PiEnvironment): Promise<MCPServers>;
        enableMCPServer(env: PiEnvironment, serverName: string): Promise<MCPServers>;
        disableMCPServer(env: PiEnvironment, serverName: string): Promise<MCPServers>;
        reorderMCPServers(env: PiEnvironment, serverNames: string[]): Promise<MCPServers>;
        reorderDisabledMCPServers(env: PiEnvironment, serverNames: string[]): Promise<MCPServers>;
    };
}
