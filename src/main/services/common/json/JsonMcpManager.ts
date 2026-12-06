import { formatConfigDetail } from '../../../../shared/agents/configFileFailure';
import type {
    AgentEnvironment,
    MCPServerConfig,
    MCPServerInfo,
    MCPServers,
    McpEnvInfo,
    McpEnvNotice,
    McpFileProblem,
    OSType,
} from '../../../../shared/agents/types';
import { mcpDisplayConfig } from '../../../utils/mcpDisplayConfig';
import { commitConfigChanges, existsOrUnknown, fileError, problemOf } from '../fs/configFile';
import { HomeFs } from '../wsl/HomeFs';
import { WslDetector } from '../wsl/WslDetector';
import {
    isJsonRecord,
    jsonServerMap,
    moveJsonEntry,
    readJsoncFile,
    readStrictJsonFile,
    reorderJsonEntries,
    sidecarChange,
    type JsonFileState,
} from './jsonConfigFile';

interface Options {
    configRel: string;
    // 無効化した MCP サーバーのエントリを退避する sidecar ファイル。
    // 構造は設定ファイルと同じ { [rootKey]: { <name>: config } }。
    disabledRel: string;
    rootKey: string;
    wslTest: string;
    // 指定すると、false を返す間は native 環境を一覧に出さない。
    nativeAvailable?: () => Promise<boolean>;
    // 設定ファイルと sidecar ファイルの読み方。
    // 'jsonc'（既定）: コメントと末尾カンマを許し、空白だけのファイルを空の設定として読む。
    // 'strict': 先頭の BOM を除いた内容を JSON として読む。空（0 文字）や空白だけのファイルも形式の正しくないファイルとする。
    //           rootKey の値がオブジェクトでなければ、形式の正しくないファイル（invalid-file）として扱う。
    syntax?: 'jsonc' | 'strict';
    // エントリの中で接続の有効・無効を表すキー。値が false のエントリの一覧の行に disabledInEntry を付ける。
    entryEnabledKey?: string;
    // 環境ごとの注記を返す。
    environmentNotices?: (fs: HomeFs) => Promise<McpEnvNotice[]>;
}

/**
 * JSON / JSONC のトップレベルオブジェクトにある MCP 定義を管理する共通実装。
 * 無効化はフラグの書き換えではなく、エントリごと disabled ファイルへ移す。
 * 編集は対象のエントリの文字列だけに行い、コメント、整形、他のキー、エントリの中身を保つ。
 * 読み取りと解釈に失敗したら何も書かない。一覧は読めなかったファイルを problems で返す。
 */
export class JsonMcpManager {
    constructor(
        private readonly detector: WslDetector,
        private readonly options: Options
    ) {}

    private nativeLabel(): string {
        const platform = process.platform as OSType;
        if (platform === 'win32') return 'Windows';
        if (platform === 'darwin') return 'macOS';
        return 'Linux';
    }

    private fsFor(env: AgentEnvironment): HomeFs {
        return new HomeFs(env, this.detector);
    }

    async getEnvironments(): Promise<McpEnvInfo[]> {
        const result: McpEnvInfo[] = [];
        if (!this.options.nativeAvailable || (await this.options.nativeAvailable())) {
            result.push(await this.buildEnvInfo({ kind: 'native' }, this.nativeLabel()));
        }
        const distros = await this.detector.getDistrosWithTest(this.options.wslTest);
        for (const distro of distros) {
            result.push(await this.buildEnvInfo({ kind: 'wsl', distro: distro.distro }, distro.distro));
        }
        return result;
    }

    private async buildEnvInfo(env: AgentEnvironment, label: string): Promise<McpEnvInfo> {
        const fs = this.fsFor(env);
        const notices = (await this.options.environmentNotices?.(fs)) ?? [];
        return {
            env,
            label,
            configPath: await fs.displayPath(this.options.configRel),
            configExists: await existsOrUnknown(fs, this.options.configRel),
            disabledConfigPath: await fs.displayPath(this.options.disabledRel),
            ...(notices.length > 0 ? { notices } : {}),
        };
    }

    private infos(servers: Record<string, MCPServerConfig>, enabled: boolean): MCPServerInfo[] {
        const enabledKey = this.options.entryEnabledKey;
        return Object.entries(servers).map(([name, config]) => ({
            name,
            config: mcpDisplayConfig(config),
            enabled,
            ...(enabledKey !== undefined && config[enabledKey] === false ? { disabledInEntry: true } : {}),
        }));
    }

    /** 設定ファイルか sidecar ファイルを options.syntax の規則で読む。 */
    private async readFile(fs: HomeFs, rel: string): Promise<JsonFileState> {
        if (this.options.syntax !== 'strict') return readJsoncFile(fs, rel);
        const state = await readStrictJsonFile(fs, rel);
        const servers = state.root[this.options.rootKey];
        if (servers !== undefined && !isJsonRecord(servers)) {
            throw fileError('invalid-file', rel, formatConfigDetail({ code: 'mcp-servers-not-object' }));
        }
        return state;
    }

    private entryPath(name: string): string[] {
        return [this.options.rootKey, name];
    }

    async getMCPServers(env: AgentEnvironment): Promise<MCPServers> {
        const fs = this.fsFor(env);
        const problems: McpFileProblem[] = [];
        const load = async (rel: string, enabled: boolean): Promise<MCPServerInfo[]> => {
            try {
                const { root } = await this.readFile(fs, rel);
                return this.infos(jsonServerMap(root, [this.options.rootKey]), enabled);
            } catch (error) {
                problems.push(problemOf(error, rel));
                return [];
            }
        };
        const enabled = await load(this.options.configRel, true);
        const disabled = await load(this.options.disabledRel, false);
        return { enabled, disabled, ...(problems.length > 0 ? { problems } : {}) };
    }

    private async readBoth(fs: HomeFs): Promise<{ config: JsonFileState; disabled: JsonFileState }> {
        return {
            config: await this.readFile(fs, this.options.configRel),
            disabled: await this.readFile(fs, this.options.disabledRel),
        };
    }

    /** MCP サーバーを無効化（設定ファイル → disabled ファイルへエントリ移動）。 */
    async disableMCPServer(env: AgentEnvironment, serverName: string): Promise<MCPServers> {
        const fs = this.fsFor(env);
        const { config, disabled } = await this.readBoth(fs);
        const moved = moveJsonEntry(config, disabled, this.entryPath(serverName), { cascade: true });
        await commitConfigChanges(fs, [
            { file: disabled.file, next: moved.target },
            { file: config.file, next: moved.source },
        ]);
        return this.getMCPServers(env);
    }

    /** MCP サーバーを有効化（disabled ファイル → 設定ファイルへエントリ移動）。disabled ファイルが空になれば削除する。 */
    async enableMCPServer(env: AgentEnvironment, serverName: string): Promise<MCPServers> {
        const fs = this.fsFor(env);
        const { config, disabled } = await this.readBoth(fs);
        const moved = moveJsonEntry(disabled, config, this.entryPath(serverName), { cascade: true });
        await commitConfigChanges(fs, [
            { file: config.file, next: moved.target },
            sidecarChange(disabled.file, moved.source),
        ]);
        return this.getMCPServers(env);
    }

    private async reorder(env: AgentEnvironment, rel: string, serverNames: string[]): Promise<MCPServers> {
        const fs = this.fsFor(env);
        const state = await this.readFile(fs, rel);
        const next = reorderJsonEntries(state, [this.options.rootKey], serverNames);
        await commitConfigChanges(fs, [{ file: state.file, next }]);
        return this.getMCPServers(env);
    }

    /** names の順にエントリを並べ替える（names にないものは末尾に元の順で残す）。対象がなければ何も書かない。 */
    reorderMCPServers(env: AgentEnvironment, serverNames: string[]): Promise<MCPServers> {
        return this.reorder(env, this.options.configRel, serverNames);
    }

    /** names の順に退避中のエントリを並べ替える。対象がなければ何も書かない。 */
    reorderDisabledMCPServers(env: AgentEnvironment, serverNames: string[]): Promise<MCPServers> {
        return this.reorder(env, this.options.disabledRel, serverNames);
    }
}
