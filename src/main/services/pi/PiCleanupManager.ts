import {
    CLEANUP_CANDIDATES,
    PI_AGENT_DIR,
    PI_SESSIONS_CLEANUP_KEY,
    PI_TRUST_RECORDS_CLEANUP_KEY,
    PI_WSL_CLI_TEST,
} from '../../../shared/agents/pi/constants';
import { AgentCleanupManager } from '../common/cleanup/AgentCleanupManager';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import { WslDetector } from '../common/wsl/WslDetector';
import { piNativeAvailable } from './piCli';
import { createPiSessionDirNotice, createPiSessionHandler } from './piSessionCleanup';
import { createPiTrustRecordsHandler } from './piTrustRecords';

/**
 * pi のエージェントディレクトリ（~/.pi/agent）のクリーンアップ。セッションは作業ディレクトリのパスごとの行、
 * 信頼の記録は trust.json のキーごとの行で扱い、そのほかは固定のパスの候補として扱う。pi は実行しない。
 */
export class PiCleanupManager extends AgentCleanupManager {
    constructor(detector: WslDetector, runner: AgentCliRunner) {
        super(detector, {
            baseRel: PI_AGENT_DIR,
            wslTest: PI_WSL_CLI_TEST,
            nativeAvailable: () => piNativeAvailable(runner),
            candidates: CLEANUP_CANDIDATES,
            handlers: {
                [PI_SESSIONS_CLEANUP_KEY]: createPiSessionHandler(detector),
                [PI_TRUST_RECORDS_CLEANUP_KEY]: createPiTrustRecordsHandler(detector),
            },
            notices: { [PI_SESSIONS_CLEANUP_KEY]: createPiSessionDirNotice(detector) },
        });
    }
}
