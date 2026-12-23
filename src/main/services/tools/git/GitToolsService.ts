import type { BrowserWindow } from 'electron';
import type { AgentEnvironment } from '../../../../shared/agents/types';
import { GIT_TOOLS_CHANNELS, NATIVE_ENV_KEY, wslEnvKey } from '../../../../shared/tools/git/constants';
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
    GitToolEnvironment,
} from '../../../../shared/tools/git/types';
import type { WslDetector } from '../../common/wsl/WslDetector';
import { bindSignal, type GitExecutor } from './exec/GitExecutor';
import { NativeGitExecutor } from './exec/NativeGitExecutor';
import { WslGitExecutor } from './exec/WslGitExecutor';
import { applyBranchDeletions, scanBranches } from './features/branchCleanup';
import { applyCommit, scanCommit } from './features/commit';
import { scanHistory } from './features/history';
import { checkGh, mirrorTempRoot, runMirror } from './features/mirror';
import { applyPull, scanPull } from './features/pull';
import { applyPush, scanPush } from './features/push';
import { applyRemoteChanges, scanRemote } from './features/remote';
import { applyReset, scanReset } from './features/reset';
import { scanStatus } from './features/status';
import { GitRunContext, RUN_CONCURRENCY, runPool } from './GitRunContext';

// git が入っている WSL distro の判定式
const WSL_GIT_TEST = 'command -v git >/dev/null 2>&1';
// ホストの環境
const NATIVE_ENV: AgentEnvironment = { kind: 'native' };

/** ホスト OS の表示名。 */
function nativeLabel(): string {
    if (process.platform === 'win32') return 'Windows';
    if (process.platform === 'darwin') return 'macOS';
    return 'Linux';
}

/** 項目を key ごとにまとめる（最初に現れた順を保つ）。 */
function groupBy<T>(items: T[], key: (item: T) => string): T[][] {
    const groups = new Map<string, T[]>();
    for (const item of items) {
        const id = key(item);
        groups.set(id, [...(groups.get(id) ?? []), item]);
    }
    return [...groups.values()];
}

/**
 * 開発ツール「Git支援」の実行を束ねる。環境ごとに executor を用意し、探索・確認・実行を並行して進め、
 * 進捗を renderer へ送る。実行は runId ごとに中止できる。
 */
export class GitToolsService {
    private readonly runs = new Map<string, GitRunContext>();
    private nativeGit: Promise<boolean> | null = null;

    constructor(
        private readonly detector: WslDetector,
        private readonly getMainWindow: () => BrowserWindow | null
    ) {}

    async getEnvironments(refresh = false): Promise<GitToolEnvironment[]> {
        if (refresh) {
            this.detector.invalidate();
            this.nativeGit = null;
        }
        if (!this.nativeGit) {
            this.nativeGit = new NativeGitExecutor()
                .command(null, 'git', ['--version'])
                .then(result => result.code === 0);
        }
        const environments: GitToolEnvironment[] = [
            { env: { kind: 'native' }, key: NATIVE_ENV_KEY, label: nativeLabel(), gitAvailable: await this.nativeGit },
        ];
        for (const { distro } of await this.detector.getDistrosWithTest(WSL_GIT_TEST)) {
            environments.push({
                env: { kind: 'wsl', distro },
                key: wslEnvKey(distro),
                label: distro,
                gitAvailable: true,
            });
        }
        return environments;
    }

    /** 環境の executor を count 個用意する（native はプロセスをコマンドごとに起動するため 1 つを共有する）。 */
    private createExecutors(env: AgentEnvironment, count: number): GitExecutor[] {
        if (env.kind === 'wsl' && env.distro) {
            return Array.from({ length: count }, () => new WslGitExecutor(env.distro as string));
        }
        const native = new NativeGitExecutor();
        return Array.from({ length: count }, () => native);
    }

    private emit(progress: GitProgress): void {
        const window = this.getMainWindow();
        if (window && !window.isDestroyed()) window.webContents.send(GIT_TOOLS_CHANNELS.PROGRESS, progress);
    }

    /** 実行を 1 回分登録し、終わったら登録と executor を片付ける。 */
    private async withRun<R>(
        runId: string,
        env: AgentEnvironment,
        workers: number,
        task: (ctx: GitRunContext, executors: GitExecutor[]) => Promise<R>
    ): Promise<R> {
        const ctx = new GitRunContext(runId, progress => this.emit(progress));
        this.runs.set(runId, ctx);
        const executors = this.createExecutors(env, workers);
        try {
            return await task(ctx, executors);
        } finally {
            this.runs.delete(runId);
            for (const exec of new Set(executors)) exec.dispose();
        }
    }

    cancel(runId: string): void {
        this.runs.get(runId)?.cancel();
    }

    async checkDirs(env: AgentEnvironment, paths: string[]): Promise<boolean[]> {
        const [exec] = this.createExecutors(env, 1);
        try {
            return await exec.dirsExist(paths);
        } finally {
            exec.dispose();
        }
    }

    /** 探索してから、見つかったリポジトリごとに読み取りの task を並行して実行する。中止したらすぐに止める。 */
    private scan<O, R>(
        request: GitScanRequest<O>,
        task: (exec: GitExecutor, repo: GitRepoRef, options: O) => Promise<R>
    ): Promise<GitScanResult<R>> {
        return this.withRun(request.runId, request.env, RUN_CONCURRENCY, async (ctx, executors) => {
            const bound = executors.map(exec => bindSignal(exec, ctx.signal));
            ctx.working('');
            const discovery = await bound[0].discover(request.roots);
            if (ctx.cancelled) return { discovery, items: [], cancelled: true };
            const items = await runPool(
                discovery.repos,
                bound,
                ctx,
                repo => repo.path,
                (exec, repo) => task(exec, repo, request.options),
                true
            );
            return { discovery, items, cancelled: ctx.cancelled };
        });
    }

    /** 選んだ項目ごとに変更の task を並行して実行する。中止しても処理中の項目は最後まで実行する。 */
    private apply<T, R>(
        runId: string,
        env: AgentEnvironment,
        items: T[],
        label: (item: T) => string,
        task: (exec: GitExecutor, item: T) => Promise<R>
    ): Promise<GitApplyResult<R>> {
        return this.withRun(runId, env, RUN_CONCURRENCY, async (ctx, executors) => {
            const results = await runPool(items, executors, ctx, label, task, false);
            return { items: results, cancelled: ctx.cancelled };
        });
    }

    scanStatus(request: GitScanRequest<GitStatusOptions>): Promise<GitScanResult<GitStatusRow>> {
        return this.scan(request, scanStatus);
    }

    scanPull(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitPullPlan>> {
        return this.scan(request, (exec, repo) => scanPull(exec, repo));
    }

    applyPull(request: GitApplyRequest<GitRepoRef[]>): Promise<GitApplyResult<GitPullOutcome>> {
        return this.apply(request.runId, request.env, request.selection, repo => repo.path, applyPull);
    }

    scanReset(request: GitScanRequest<GitResetOptions>): Promise<GitScanResult<GitResetPlan>> {
        return this.scan(request, scanReset);
    }

    applyReset(request: GitApplyRequest<GitResetSelection>): Promise<GitApplyResult<GitResetOutcome>> {
        const { options, targets } = request.selection;
        return this.apply(
            request.runId,
            request.env,
            targets,
            target => target.repo.path,
            (exec, target) => applyReset(exec, target.repo, options, target.fingerprint)
        );
    }

    scanBranches(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitBranchProject>> {
        return this.scan(request, (exec, repo) => scanBranches(exec, repo));
    }

    applyBranches(request: GitApplyRequest<GitBranchDeletion[]>): Promise<GitApplyResult<GitBranchOutcome>> {
        const groups = groupBy(request.selection, deletion => deletion.repoPath);
        return this.apply(
            request.runId,
            request.env,
            groups,
            group => group[0].repoPath,
            (exec, group) => applyBranchDeletions(exec, group[0].repoPath, group)
        );
    }

    scanHistory(request: GitScanRequest<GitHistoryOptions>): Promise<GitScanResult<GitHistoryRepo>> {
        return this.scan(request, scanHistory);
    }

    scanCommit(request: GitScanRequest<GitCommitOptions>): Promise<GitScanResult<GitCommitProject>> {
        return this.scan(request, scanCommit);
    }

    async applyCommit(request: GitApplyRequest<GitCommitSelection>): Promise<GitApplyResult<GitCommitOutcome>> {
        const { options, projects } = request.selection;
        const result = await this.apply(
            request.runId,
            request.env,
            projects,
            item => item.project.path,
            (exec, item) => applyCommit(exec, item.project, item.items, options)
        );
        return { items: result.items.flat(), cancelled: result.cancelled };
    }

    scanPush(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitPushProject>> {
        return this.scan(request, (exec, repo) => scanPush(exec, repo));
    }

    async applyPush(request: GitApplyRequest<GitPushSelection>): Promise<GitApplyResult<GitPushOutcome>> {
        const result = await this.apply(
            request.runId,
            request.env,
            request.selection,
            entry => entry.project.path,
            (exec, entry) => applyPush(exec, entry.project, entry.items)
        );
        return { items: result.items.flat(), cancelled: result.cancelled };
    }

    scanRemote(request: GitScanRequest<Record<string, never>>): Promise<GitScanResult<GitRemoteRepo>> {
        return this.scan(request, (exec, repo) => scanRemote(exec, repo));
    }

    async applyRemote(request: GitApplyRequest<GitRemoteChange[]>): Promise<GitApplyResult<GitRemoteOutcome>> {
        const groups = groupBy(request.selection, change => change.repoPath);
        const result = await this.apply(
            request.runId,
            request.env,
            groups,
            group => group[0].repoPath,
            applyRemoteChanges
        );
        return { items: result.items.flat(), cancelled: result.cancelled };
    }

    async checkGh(): Promise<GitGhStatus> {
        const [exec] = this.createExecutors(NATIVE_ENV, 1);
        try {
            return await checkGh(exec);
        } finally {
            exec.dispose();
        }
    }

    getMirrorTempRoot(): string {
        return mirrorTempRoot();
    }

    runMirror(request: GitMirrorRequest): Promise<GitMirrorResult> {
        return this.withRun(request.runId, NATIVE_ENV, 1, (ctx, [exec]) => runMirror(exec, request, ctx));
    }
}
