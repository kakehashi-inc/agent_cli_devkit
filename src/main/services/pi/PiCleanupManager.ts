import {
    CLEANUP_CANDIDATES,
    PI_AGENT_DIR,
    PI_OLD_RELEASES_CLEANUP_KEY,
    PI_SESSIONS_CLEANUP_KEY,
    PI_TEMP_FILES_CLEANUP_KEY,
    PI_TRUST_RECORDS_CLEANUP_KEY,
    PI_UPDATE_STAGING_CLEANUP_KEY,
    PI_WSL_CLI_TEST,
} from '../../../shared/agents/pi/constants';
import { AgentCleanupManager } from '../common/cleanup/AgentCleanupManager';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import { WslDetector } from '../common/wsl/WslDetector';
import { piNativeAvailable } from './piCli';
import { resolvePiOldReleases, resolvePiUpdateStaging } from './piInstallCleanup';
import { createPiSessionDirNotice, createPiSessionHandler } from './piSessionCleanup';
import { resolvePiTempFiles } from './piTempFiles';
import { createPiTrustRecordsHandler } from './piTrustRecords';

/**
 * pi のエージェントディレクトリ（~/.pi/agent）と、OS の一時フォルダに残る pi のファイルのクリーンアップ。
 * セッションは作業ディレクトリのパスごとの行、信頼の記録は trust.json のキーごとの行、旧バージョンの本体・更新の
 * 作業フォルダー・一時ファイルは名前で特定した行で扱い、そのほかは固定のパスの候補として扱う。pi は実行しない。
 */
export class PiCleanupManager extends AgentCleanupManager {
    constructor(detector: WslDetector, runner: AgentCliRunner) {
        super(detector, {
            baseRel: PI_AGENT_DIR,
            wslTest: PI_WSL_CLI_TEST,
            nativeAvailable: () => piNativeAvailable(runner),
            candidates: CLEANUP_CANDIDATES,
            resolvers: {
                [PI_OLD_RELEASES_CLEANUP_KEY]: resolvePiOldReleases,
                [PI_UPDATE_STAGING_CLEANUP_KEY]: resolvePiUpdateStaging,
                [PI_TEMP_FILES_CLEANUP_KEY]: resolvePiTempFiles,
            },
            handlers: {
                [PI_SESSIONS_CLEANUP_KEY]: createPiSessionHandler(detector),
                [PI_TRUST_RECORDS_CLEANUP_KEY]: createPiTrustRecordsHandler(detector),
            },
            notices: { [PI_SESSIONS_CLEANUP_KEY]: createPiSessionDirNotice(detector) },
        });
    }
}
