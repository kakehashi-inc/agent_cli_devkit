import { stat } from 'fs/promises';
import { homedir } from 'os';
import { join } from 'path';
import { PI_AGENT_DIR, PI_CLI_COMMAND } from '../../../shared/agents/pi/constants';
import type { PiEnvironment } from '../../../shared/agents/pi/types';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';

/** 選んだ環境で pi コマンドが見つかるかを、pi を実行せずに返す（結果はキャッシュ）。 */
export async function piCliAvailable(runner: AgentCliRunner, env: PiEnvironment): Promise<boolean> {
    return runner.resolveCli(env, PI_CLI_COMMAND);
}

/**
 * native を pi の環境として扱うかを返す。pi コマンドが見つかり、かつエージェントディレクトリ（PI_AGENT_DIR）がフォルダーであること。
 * WSL distro は同じ条件を PI_WSL_CLI_TEST で調べる。
 */
export async function piNativeAvailable(runner: AgentCliRunner): Promise<boolean> {
    if (!(await piCliAvailable(runner, { kind: 'native' }))) return false;
    try {
        return (await stat(join(homedir(), PI_AGENT_DIR))).isDirectory();
    } catch {
        return false;
    }
}
