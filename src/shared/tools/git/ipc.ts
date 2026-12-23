// renderer に公開する Git支援の API（window.agentCliDevkit.gitTools）の型
import type { AgentEnvironment } from '../../agents/types';
import type {
    GitApplyRequest,
    GitApplyResult,
    GitBranchDeletion,
    GitBranchOutcome,
    GitBranchProject,
    GitCommitOptions,
    GitCommitOutcome,
    GitCommitProject,
    GitCommitSelection,
    GitGhStatus,
    GitHistoryOptions,
    GitHistoryRepo,
    GitMirrorRequest,
    GitMirrorResult,
    GitProgress,
    GitPullOutcome,
    GitPullPlan,
    GitPushOutcome,
    GitPushProject,
    GitPushSelection,
    GitRemoteChange,
    GitRemoteOutcome,
    GitRemoteRepo,
    GitRepoRef,
    GitResetOptions,
    GitResetOutcome,
    GitResetPlan,
    GitResetSelection,
    GitScanRequest,
    GitScanResult,
    GitStatusOptions,
    GitStatusRow,
    GitTargetDirs,
    GitToolEnvironment,
} from './types';

export interface GitToolsIpcApi {
    // refresh = true で WSL の検出結果を破棄して調べ直す
    getEnvironments(refresh?: boolean): Promise<GitToolEnvironment[]>;
    readTargetDirs(): Promise<GitTargetDirs>;
    writeTargetDirs(dirs: GitTargetDirs): Promise<void>;
    // 各パスがディレクトリとして存在するか（~ は環境のホームとして扱う）
    checkDirs(env: AgentEnvironment, paths: string[]): Promise<boolean[]>;
    // フォルダ選択ダイアログ（ホスト OS のみ）。取り消したら null
    pickDirectory(): Promise<string | null>;
    // 保存先を選ぶダイアログを出して CSV を保存する（ホスト OS のみ）。保存したパスを返し、取り消したら null
    saveCsv(defaultName: string, content: string): Promise<string | null>;
    status: {
        scan(request: GitScanRequest<GitStatusOptions>): Promise<GitScanResult<GitStatusRow>>;
    };
    pull: {
        scan(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitPullPlan>>;
        apply(request: GitApplyRequest<GitRepoRef[]>): Promise<GitApplyResult<GitPullOutcome>>;
    };
    reset: {
        scan(request: GitScanRequest<GitResetOptions>): Promise<GitScanResult<GitResetPlan>>;
        apply(request: GitApplyRequest<GitResetSelection>): Promise<GitApplyResult<GitResetOutcome>>;
    };
    branch: {
        scan(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitBranchProject>>;
        apply(request: GitApplyRequest<GitBranchDeletion[]>): Promise<GitApplyResult<GitBranchOutcome>>;
    };
    history: {
        scan(request: GitScanRequest<GitHistoryOptions>): Promise<GitScanResult<GitHistoryRepo>>;
    };
    commit: {
        scan(request: GitScanRequest<GitCommitOptions>): Promise<GitScanResult<GitCommitProject>>;
        apply(request: GitApplyRequest<GitCommitSelection>): Promise<GitApplyResult<GitCommitOutcome>>;
    };
    push: {
        scan(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitPushProject>>;
        apply(request: GitApplyRequest<GitPushSelection>): Promise<GitApplyResult<GitPushOutcome>>;
    };
    remote: {
        scan(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitRemoteRepo>>;
        apply(request: GitApplyRequest<GitRemoteChange[]>): Promise<GitApplyResult<GitRemoteOutcome>>;
    };
    mirror: {
        // ホストの gh の導入と認証を調べる
        checkGh(): Promise<GitGhStatus>;
        // 一時ディレクトリを作る場所
        getTempRoot(): Promise<string>;
        run(request: GitMirrorRequest): Promise<GitMirrorResult>;
    };
    // 実行中の処理を止める（読み取りはすぐに、変更は処理中のリポジトリを終えてから止まる）
    cancel(runId: string): Promise<void>;
    onProgress(listener: (progress: GitProgress) => void): () => void;
}
