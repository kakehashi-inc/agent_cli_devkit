import type { AgentEnvironment } from '../../../shared/agents/types';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import type { WslDetector } from '../common/wsl/WslDetector';

// 配信中の最新版を調べるときに使えるもの
export interface LatestVersionContext {
    env: AgentEnvironment;
    // 入っている版
    current: string;
    runner: AgentCliRunner;
    detector: WslDetector;
    // URL の本文を返す。HTTP のエラーと通信の失敗は例外にする
    fetchText: (url: string) => Promise<string>;
}

// CLI 1 つの更新の定義
export interface CliUpdateSpec {
    // agent の識別子（renderer の AgentModule.id と同じ）
    id: string;
    command: string;
    // CLI 自身を更新するサブコマンドと引数
    updateArgs: readonly string[];
    // `--version` の 1 行目が対象の CLI のものか（省略時はすべて対象）
    accepts?: (versionLine: string) => boolean;
    // 配信中の最新版を含む文字列を返す。取得できなければ例外を投げる
    latest: (context: LatestVersionContext) => Promise<string>;
}

/** JSON の本文から、文字列の項目 key を取り出す。無ければ例外を投げる。 */
export function jsonStringField(text: string, key: string): string {
    const value = (JSON.parse(text) as Record<string, unknown> | null)?.[key];
    if (typeof value !== 'string') throw new Error(`"${key}" was not found in the response`);
    return value;
}
