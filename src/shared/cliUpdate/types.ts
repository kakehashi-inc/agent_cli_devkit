// ============================================================
// CLIアップデートの型定義（main / preload / renderer で共有）
// ============================================================
import type { AgentEnvironment } from '../agents/types';

export interface CliUpdateEnvironment {
    env: AgentEnvironment;
    // 表示名（native は OS 名、WSL は distro 名）
    label: string;
}

// 環境に入っている CLI 1 つの確認結果
export interface CliUpdateItem {
    // agent の識別子（renderer の AgentModule.id と同じ）
    agentId: string;
    // 更新で実行するコマンド（表示用。例 'claude update'）
    commandLine: string;
    // 入っている版。取得できなければ null
    current: string | null;
    // 配信中の最新版。取得できなければ null
    latest: string | null;
    // 版を取得できなかった理由（取得できていれば空）
    detail: string;
}

// 'updated': 版が変わった（直前の版を取得できなければ、コマンドが成功して直後の版を取得できた）。
// 'unchanged': コマンドは成功したが版は変わらない。'failed': コマンドが失敗したか、更新後の版を確認できない。
export type CliUpdateStatus = 'updated' | 'unchanged' | 'failed';

export interface CliUpdateOutcome {
    status: CliUpdateStatus;
    // 実行の直前と直後の版。取得できなければ null
    from: string | null;
    to: string | null;
    // CLI の出力（装飾を除いた末尾）
    output: string;
}
