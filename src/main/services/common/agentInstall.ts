// agent ごとのインストールの判定（ホスト OS と、各 WSL distro）
import { stat } from 'fs/promises';
import { homedir } from 'os';
import { join } from 'path';
import { AGY_CLI_DIR, AGY_WSL_CLI_TEST } from '../../../shared/agents/agy/constants';
import {
    CLAUDE_CODE_CONFIG_FILENAME,
    CLAUDE_CODE_LEGACY_CONFIG_REL,
    CLAUDE_CONFIG_PATHS,
    CLAUDE_WSL_CLI_TEST,
} from '../../../shared/agents/claude/constants';
import { CODEX_DIR, CODEX_WSL_CLI_TEST } from '../../../shared/agents/codex/constants';
import { GROK_DIR, GROK_WSL_CLI_TEST } from '../../../shared/agents/grok/constants';
import { OPENCODE_WSL_CLI_TEST } from '../../../shared/agents/opencode/constants';
import { PI_WSL_CLI_TEST } from '../../../shared/agents/pi/constants';
import type { AgentInstallState, OSType } from '../../../shared/agents/types';
import { openCodeCliAvailable } from '../opencode/openCodeCli';
import { piNativeAvailable } from '../pi/piCli';
import type { AgentCliRunner } from './cli/AgentCliRunner';
import type { WslDetector } from './wsl/WslDetector';

interface AgentInstallCheck {
    // agent の識別子（renderer の AgentModule.id と同じ）
    id: string;
    // WSL distro に入っているかを調べる式（各画面が環境の一覧に使うものと同じ）
    wslTest: string;
    // ホスト OS に入っているか
    native: (runner: AgentCliRunner) => Promise<boolean>;
}

/** パスが kind の種類で存在するか。 */
async function existsAs(target: string, kind: 'file' | 'dir'): Promise<boolean> {
    try {
        const info = await stat(target);
        return kind === 'file' ? info.isFile() : info.isDirectory();
    } catch {
        return false;
    }
}

const fromHome = (rel: string) => join(homedir(), rel);

// agent の並びはタイトルバーとダッシュボードの並びと同じ
export const AGENT_INSTALL_CHECKS: AgentInstallCheck[] = [
    {
        id: 'claude',
        wslTest: CLAUDE_WSL_CLI_TEST,
        // Claude Code の設定ファイルか、Claude Desktop の設定フォルダがあれば入っているとみなす
        native: async () =>
            (await existsAs(fromHome(CLAUDE_CODE_CONFIG_FILENAME), 'file')) ||
            (await existsAs(fromHome(CLAUDE_CODE_LEGACY_CONFIG_REL), 'file')) ||
            (await existsAs(CLAUDE_CONFIG_PATHS[process.platform as OSType], 'dir')),
    },
    { id: 'codex', wslTest: CODEX_WSL_CLI_TEST, native: () => existsAs(fromHome(CODEX_DIR), 'dir') },
    { id: 'agy', wslTest: AGY_WSL_CLI_TEST, native: () => existsAs(fromHome(AGY_CLI_DIR), 'dir') },
    { id: 'grok', wslTest: GROK_WSL_CLI_TEST, native: () => existsAs(fromHome(GROK_DIR), 'dir') },
    {
        id: 'opencode',
        wslTest: OPENCODE_WSL_CLI_TEST,
        native: runner => openCodeCliAvailable(runner, { kind: 'native' }),
    },
    { id: 'pi', wslTest: PI_WSL_CLI_TEST, native: runner => piNativeAvailable(runner) },
];

/**
 * 各 agent がホスト OS か、いずれかの WSL distro に入っているかを返す。
 * ホスト OS はまとめて調べ、見つからなかった agent だけ WSL を 1 つずつ調べる（wsl.exe を同時に多く起動しないため）。
 * 調べられなかった環境は入っていないものとして扱う。
 */
export async function detectInstalledAgents(detector: WslDetector, runner: AgentCliRunner): Promise<AgentInstallState> {
    const native = await Promise.all(
        AGENT_INSTALL_CHECKS.map(check =>
            check.native(runner).catch(error => {
                console.error(`Failed to detect ${check.id} on the host:`, error);
                return false;
            })
        )
    );
    const state: AgentInstallState = {};
    for (const [index, check] of AGENT_INSTALL_CHECKS.entries()) {
        state[check.id] = native[index] || (await detector.getDistrosWithTest(check.wslTest)).length > 0;
    }
    return state;
}
