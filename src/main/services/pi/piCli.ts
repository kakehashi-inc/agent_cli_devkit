import { PI_CLI_COMMAND } from '../../../shared/agents/pi/constants';
import type { PiEnvironment } from '../../../shared/agents/pi/types';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';

// pi --version の出力の最初の行（バージョンだけを出す）。同じ名前の別のコマンドと見分けるため、semver の形だけを受け付ける。
const PI_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** 選んだ環境の pi --version の結果（キャッシュ）から、pi coding agent を実行できるかと、そのバージョンを返す。 */
export async function piCliVersion(runner: AgentCliRunner, env: PiEnvironment): Promise<string | null> {
    const { available, version } = await runner.checkCli(env, PI_CLI_COMMAND);
    return available && version !== null && PI_VERSION.test(version) ? version : null;
}
