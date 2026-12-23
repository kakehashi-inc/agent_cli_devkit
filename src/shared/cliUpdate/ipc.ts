import type { AgentEnvironment } from '../agents/types';
import type { CliUpdateEnvironment, CliUpdateItem, CliUpdateOutcome } from './types';

// CLIアップデートの API（window.agentCliDevkit.cliUpdate）
export interface CliUpdateIpcApi {
    // ホスト OS と、対象の CLI が 1 つでも入っている WSL distro
    getEnvironments(refresh?: boolean): Promise<CliUpdateEnvironment[]>;
    // 環境に入っている CLI ごとの、入っている版と配信中の最新版
    check(env: AgentEnvironment): Promise<CliUpdateItem[]>;
    // CLI 自身の更新コマンドを実行する
    update(env: AgentEnvironment, agentId: string): Promise<CliUpdateOutcome>;
}
