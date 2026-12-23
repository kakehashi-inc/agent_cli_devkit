// renderer に公開する API（window.agentCliDevkit）の型定義。
// agent 固有の API 型は shared/agents/<agent>/ipc.ts、開発ツールの API 型は shared/tools/<group>/ipc.ts に定義し、
// ここでは agent 名・機能グループ名のキーで束ねるだけにする（追加時はここに 1 行追加する）。
import type { AppSettingsData, UpdateState } from './types';
import type { AgentInstallState, WslMissingCommands } from './agents/types';
import type { AgyIpcApi } from './agents/agy/ipc';
import type { ClaudeIpcApi } from './agents/claude/ipc';
import type { CodexIpcApi } from './agents/codex/ipc';
import type { GrokIpcApi } from './agents/grok/ipc';
import type { OpenCodeIpcApi } from './agents/opencode/ipc';
import type { PiIpcApi } from './agents/pi/ipc';
import type { CliUpdateIpcApi } from './cliUpdate/ipc';
import type { GitToolsIpcApi } from './tools/git/ipc';

export type IpcApi = {
    // システム情報
    system: {
        getTheme(): Promise<'light' | 'dark'>;
        getLocale(): Promise<string>;
        getVersion(): Promise<string>;
        // http/https の URL を OS 既定の外部ブラウザで開く（それ以外は拒否して false）
        openExternal(url: string): Promise<boolean>;
    };
    // アプリ設定（~/.agent_cli_devkit/settings.json）
    appSettings: {
        read(): Promise<AppSettingsData>;
        // 部分更新（既存内容へマージして保存）
        write(patch: AppSettingsData): Promise<void>;
    };
    wsl: {
        getMissingCommands(): Promise<WslMissingCommands[]>;
    };
    // agent ごとに、ホスト OS かいずれかの WSL distro に入っているか
    agents: {
        getInstalled(): Promise<AgentInstallState>;
    };
    // ウィンドウ制御
    window: {
        minimize(): Promise<void>;
        maximize(): Promise<void>;
        close(): Promise<void>;
        isMaximized(): Promise<boolean>;
    };
    // 自動アップデート
    updater: {
        getState(): Promise<UpdateState>;
        check(): Promise<void>;
        download(): Promise<void>;
        quitAndInstall(): Promise<void>;
        onStateChanged(listener: (state: UpdateState) => void): () => void;
    };
    // CLIアップデート
    cliUpdate: CliUpdateIpcApi;
    // ===== agent 別 API（agent 追加時はここに 1 エントリ追加）=====
    claude: ClaudeIpcApi;
    codex: CodexIpcApi;
    agy: AgyIpcApi;
    grok: GrokIpcApi;
    opencode: OpenCodeIpcApi;
    pi: PiIpcApi;
    // ===== 開発ツール（機能グループ追加時はここに 1 エントリ追加）=====
    gitTools: GitToolsIpcApi;
};

declare global {
    interface Window {
        agentCliDevkit: IpcApi;
    }
}
