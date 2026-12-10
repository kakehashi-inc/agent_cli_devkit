// 変更の破棄: 未コミットの変更を破棄し、サブモジュールを親の記録コミットへ戻す
import type {
    GitChangeEntry,
    GitIssue,
    GitRepoRef,
    GitResetOptions,
    GitResetOutcome,
    GitResetPlan,
} from '../../../../../shared/tools/git/types';
import { firstLine, type GitExecutor } from '../exec/GitExecutor';
import { changesFingerprint, parseStatusV1 } from '../gitParsers';
import { contentFingerprint, isBare, isOnBranch } from '../gitRepoOps';
import { inspectSubmodules, toMove, type SubmoduleState } from '../submoduleInspector';

/**
 * 未コミットの変更を（追跡中のファイルの変更, 未追跡の新規ファイル）に分けて返す。取得に失敗した場合は null。
 * 未追跡のディレクトリは中のファイルごとに挙げる（削除されるファイルを示すため）。
 * サブモジュールの扱いは確認と実行で一致させる:
 * - ignoreSubmodules: サブモジュールに関する変更をすべて無視する
 * - includeUntracked: サブモジュールの中の未追跡ファイルも変更として扱う
 * - どちらでもない: サブモジュールの中の未追跡ファイルは無視する（reset では消えないため）
 */
async function collectChanges(exec: GitExecutor, repo: string, options: GitResetOptions) {
    const args = ['status', '--porcelain', '-z', '--untracked-files=all'];
    if (options.ignoreSubmodules) args.push('--ignore-submodules=all');
    else if (!options.includeUntracked) args.push('--ignore-submodules=untracked');
    const result = await exec.git(repo, args);
    if (result.code !== 0) return null;
    const entries = parseStatusV1(result.stdout);
    return {
        tracked: entries.filter(entry => entry.xy !== '??'),
        untracked: entries.filter(entry => entry.xy === '??'),
    };
}

interface ResetAnalysis {
    plan: GitResetPlan;
    // 記録コミットへ戻すサブモジュール（親から子の順。移動が不要なものも中身の破棄のために含む）
    submodules: SubmoduleState[];
}

/** 破棄の対象を調べる（作業ツリーは変更しない）。 */
async function analyze(exec: GitExecutor, repo: GitRepoRef, options: GitResetOptions): Promise<ResetAnalysis> {
    const plan: GitResetPlan = {
        repo,
        kind: 'clean',
        detached: false,
        tracked: [],
        untracked: [],
        untrackedCount: 0,
        submoduleMoves: [],
        hasSubmodules: false,
        notes: [],
        issues: [],
        fingerprint: '',
    };
    const stop = (kind: 'skipped' | 'error', issues: GitIssue[]): ResetAnalysis => ({
        plan: { ...plan, kind, issues },
        submodules: [],
    });

    if (await isBare(exec, repo.path)) return stop('skipped', [{ code: 'bare' }]);
    if ((await exec.git(repo.path, ['rev-parse', '--verify', 'HEAD'])).code !== 0) {
        return stop('skipped', [{ code: 'no-commits' }]);
    }
    // detached HEAD も対象にするが、画面で注意を出す
    plan.detached = !(await isOnBranch(exec, repo.path));

    const changes = await collectChanges(exec, repo.path, options);
    if (changes === null) return stop('error', [{ code: 'status-failed' }]);
    plan.tracked = changes.tracked;
    plan.untracked = options.includeUntracked ? changes.untracked : [];
    plan.untrackedCount = changes.untracked.length;
    const targets: GitChangeEntry[] = [...plan.tracked, ...plan.untracked];
    if (targets.length === 0) return { plan, submodules: [] };

    // 確認と実行の間の変化を、変更の一覧だけでなくファイルの内容と HEAD でも見分ける
    const head = (await exec.git(repo.path, ['rev-parse', 'HEAD'])).stdout.trim();
    const content = await contentFingerprint(
        exec,
        repo.path,
        targets.map(entry => entry.path)
    );
    if (content === null) return stop('error', [{ code: 'status-failed' }]);
    const prints = [head, changesFingerprint(targets), content];

    // サブモジュールを記録コミットへ戻せるかを、実行の前に確かめる
    let submodules: SubmoduleState[] = [];
    if (!options.ignoreSubmodules) {
        const inspection = await inspectSubmodules(exec, repo.path);
        plan.notes = inspection.notes;
        if (inspection.problems.length > 0) return stop('skipped', inspection.problems);
        submodules = inspection.states;
        plan.hasSubmodules = submodules.length > 0;
        plan.submoduleMoves = submodules.filter(state => state.head !== state.recorded).map(toMove);

        // サブモジュールの中で破棄されるファイルも一覧に加える（入れ子のサブモジュールはそれぞれの状態で扱う）
        for (const state of submodules) {
            const inner = await collectChanges(exec, state.repoPath, { ...options, ignoreSubmodules: true });
            if (inner === null)
                return stop('error', [{ code: 'submodule-status-failed', params: { path: state.path } }]);
            const innerTargets = [...inner.tracked, ...(options.includeUntracked ? inner.untracked : [])];
            const innerContent = await contentFingerprint(
                exec,
                state.repoPath,
                innerTargets.map(entry => entry.path)
            );
            if (innerContent === null) {
                return stop('error', [{ code: 'submodule-status-failed', params: { path: state.path } }]);
            }
            const prefixed = (entry: GitChangeEntry): GitChangeEntry => ({
                ...entry,
                path: `${state.path}/${entry.path}`,
                origPath: entry.origPath === undefined ? undefined : `${state.path}/${entry.origPath}`,
            });
            plan.tracked.push(...inner.tracked.map(prefixed));
            if (options.includeUntracked) plan.untracked.push(...inner.untracked.map(prefixed));
            plan.untrackedCount += inner.untracked.length;
            prints.push(`[${state.path}] ${state.head}`, changesFingerprint(innerTargets), innerContent);
        }
    }
    plan.fingerprint = prints.join('\n');
    plan.kind = 'reset';
    return { plan, submodules };
}

/** 破棄の確認: 破棄する変更と、記録コミットへ戻すサブモジュールを調べる。 */
export async function scanReset(exec: GitExecutor, repo: GitRepoRef, options: GitResetOptions): Promise<GitResetPlan> {
    return (await analyze(exec, repo, options)).plan;
}

/**
 * 変更を破棄する。直前に調べ直し、確認した時と変更の内容が違えば何もしない（見ていない変更を消さないため）。
 * 追跡中のファイルは reset --hard HEAD、未追跡ファイルは（含める場合のみ）clean -fd で消す（無視ファイルは残す）。
 * サブモジュールは reset --hard では戻らないため、ブランチを切り替えずに記録コミットへ reset --hard する。
 */
export async function applyReset(
    exec: GitExecutor,
    repo: GitRepoRef,
    options: GitResetOptions,
    fingerprint: string
): Promise<GitResetOutcome> {
    const outcome = (status: GitResetOutcome['status'], issues: GitIssue[], plan?: GitResetPlan, submodules = 0) => ({
        repo,
        status,
        tracked: plan?.tracked.length ?? 0,
        untracked: plan?.untracked.length ?? 0,
        submodules,
        hasSubmodules: plan?.hasSubmodules ?? false,
        issues,
    });
    const { plan, submodules } = await analyze(exec, repo, options);
    if (plan.kind === 'skipped' || plan.kind === 'error') return outcome(plan.kind, plan.issues);
    if (plan.kind === 'clean' || plan.fingerprint !== fingerprint) {
        return outcome('skipped', [{ code: 'changed-since-scan' }]);
    }

    const reset = await exec.git(repo.path, ['reset', '--hard', 'HEAD']);
    if (reset.code !== 0) return outcome('error', [{ code: 'reset-failed', detail: firstLine(reset) }]);
    if (options.includeUntracked) {
        const cleaned = await exec.git(repo.path, ['clean', '-fd']);
        if (cleaned.code !== 0) return outcome('error', [{ code: 'clean-failed', detail: firstLine(cleaned) }]);
    }

    let count = 0;
    for (const state of submodules) {
        const subReset = await exec.git(state.repoPath, ['reset', '--hard', state.recorded]);
        if (subReset.code !== 0) {
            const issue = {
                code: 'submodule-reset-failed' as const,
                params: { path: state.path },
                detail: firstLine(subReset),
            };
            return outcome('error', [issue], plan, count);
        }
        if (options.includeUntracked) {
            const subClean = await exec.git(state.repoPath, ['clean', '-fd']);
            if (subClean.code !== 0) {
                const issue = {
                    code: 'submodule-clean-failed' as const,
                    params: { path: state.path },
                    detail: firstLine(subClean),
                };
                return outcome('error', [issue], plan, count);
            }
        }
        count += 1;
    }
    return outcome('reset', [], plan, count);
}
