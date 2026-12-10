// pull: リモートの更新を取り込み、サブモジュールを親の記録コミットへ合わせる
import type {
    GitIssue,
    GitPullOutcome,
    GitPullPlan,
    GitRepoRef,
    GitSubmoduleMove,
} from '../../../../../shared/tools/git/types';
import { firstLine, NETWORK_TIMEOUT_MS, type GitExecutor } from '../exec/GitExecutor';
import {
    countGitLines,
    getCurrentBranch,
    getStatusEntries,
    getUpstream,
    isBare,
    isOnBranch,
    listRemotes,
} from '../gitRepoOps';
import { inspectSubmodules, toMove, type SubmoduleState } from '../submoduleInspector';

type Blocked = { status: 'skipped' | 'error'; issue: GitIssue };

/** pull できない状態ならその理由を返す。fetch なら全リモートから取得してから upstream を確かめる。 */
async function preflight(exec: GitExecutor, repo: string, fetch: boolean): Promise<Blocked | null> {
    if (await isBare(exec, repo)) return { status: 'skipped', issue: { code: 'bare' } };
    if (!(await isOnBranch(exec, repo))) return { status: 'skipped', issue: { code: 'detached' } };
    const { remotes } = await listRemotes(exec, repo);
    if (remotes.length === 0) return { status: 'skipped', issue: { code: 'no-remotes' } };
    if (fetch) {
        const fetched = await exec.git(repo, ['fetch', '--all'], { timeoutMs: NETWORK_TIMEOUT_MS });
        if (fetched.code !== 0) return { status: 'error', issue: { code: 'fetch-failed', detail: firstLine(fetched) } };
    }
    if (!(await getUpstream(exec, repo))) return { status: 'skipped', issue: { code: 'no-upstream' } };
    return null;
}

/**
 * サブモジュールを targetRev が記録しているコミットへ合わせられるかを調べる。
 * pulling なら未コミットの変更があるサブモジュールをすべて問題とし、そうでなければ移動が必要なものだけを問題とする。
 */
async function checkSubmodules(exec: GitExecutor, repo: string, targetRev: string, pulling: boolean) {
    const { states, notes, problems } = await inspectSubmodules(exec, repo, targetRev);
    for (const state of states) {
        if (state.fileChanges > 0 && (pulling || state.head !== state.recorded)) {
            problems.push({ code: 'submodule-uncommitted', params: { path: state.path, count: state.fileChanges } });
        }
    }
    const moves = states.filter(state => state.head !== state.recorded);
    return { moves, notes, problems, hasSubmodules: states.length > 0 };
}

interface Analysis {
    blocked: Blocked | null;
    problems: GitIssue[];
    notes: GitIssue[];
    unpulled: number;
    moves: SubmoduleState[];
    hasSubmodules: boolean;
}

/** pull の前の確認（作業ツリーは変更しない）。 */
async function analyze(exec: GitExecutor, repo: string, fetch: boolean): Promise<Analysis> {
    const empty = { problems: [], notes: [], unpulled: 0, moves: [], hasSubmodules: false };
    const blocked = await preflight(exec, repo, fetch);
    if (blocked) return { blocked, ...empty };

    const unpulled = await countGitLines(exec, repo, ['log', '--oneline', '..@{u}']);
    if (unpulled > 0) {
        // サブモジュールの状態は後で個別に確かめる（親でステージ済みのサブモジュールの変更は対象にする）
        const entries = await getStatusEntries(exec, repo);
        if (entries === null) return { blocked: { status: 'error', issue: { code: 'status-failed' } }, ...empty };
        if (entries.some(entry => !entry.submodule || entry.xy[0] !== '.')) {
            return { blocked: { status: 'skipped', issue: { code: 'not-clean' } }, ...empty, unpulled };
        }
    }

    const { moves, notes, problems, hasSubmodules } = await checkSubmodules(
        exec,
        repo,
        unpulled > 0 ? '@{u}' : 'HEAD',
        unpulled > 0
    );
    return { blocked: null, problems, notes, unpulled, moves, hasSubmodules };
}

/** pull の確認: 取り込むコミット数とサブモジュールの移動の予定を調べる。 */
export async function scanPull(exec: GitExecutor, repo: GitRepoRef): Promise<GitPullPlan> {
    const branch = await getCurrentBranch(exec, repo.path);
    const result = await analyze(exec, repo.path, true);
    const moves: GitSubmoduleMove[] = result.moves.map(toMove);
    const base = {
        repo,
        branch,
        unpulled: result.unpulled,
        submoduleMoves: moves,
        hasSubmodules: result.hasSubmodules,
        notes: result.notes,
    };
    if (result.blocked) return { ...base, kind: result.blocked.status, issues: [result.blocked.issue] };
    if (result.problems.length > 0) return { ...base, kind: 'skipped', issues: result.problems };
    const kind = result.unpulled > 0 ? 'pull' : moves.length > 0 ? 'sync-submodules' : 'latest';
    return { ...base, kind, issues: [] };
}

/**
 * pull を実行する。直前に状態を確かめ直し、作業ツリーが汚れている・サブモジュールを合わせられない場合は何もしない。
 * pull の後はマージで記録が変わる場合があるため、実際の記録コミットで確かめ直してからサブモジュールを移動する。
 */
export async function applyPull(exec: GitExecutor, repo: GitRepoRef): Promise<GitPullOutcome> {
    let hasSubmodules = false;
    const outcome = (status: GitPullOutcome['status'], issues: GitIssue[], commits = 0, submodules = 0) => ({
        repo,
        status,
        commits,
        submodules,
        hasSubmodules,
        issues,
    });
    const result = await analyze(exec, repo.path, false);
    hasSubmodules = result.hasSubmodules;
    if (result.blocked) return outcome(result.blocked.status, [result.blocked.issue]);
    if (result.problems.length > 0) return outcome('skipped', result.problems);

    let moves = result.moves;
    if (result.unpulled > 0) {
        const pulled = await exec.git(repo.path, ['pull'], { timeoutMs: NETWORK_TIMEOUT_MS });
        if (pulled.code !== 0) return outcome('error', [{ code: 'pull-failed', detail: firstLine(pulled) }]);
        const after = await checkSubmodules(exec, repo.path, 'HEAD', true);
        if (after.problems.length > 0) {
            return outcome('error', [{ code: 'pulled-submodules-not-synced' }, ...after.problems], result.unpulled);
        }
        moves = after.moves;
        hasSubmodules = after.hasSubmodules;
    }

    // チェックアウト中のブランチのまま（ブランチを切り替えずに）記録コミットへ移動する
    for (const state of moves) {
        const moved = await exec.git(state.repoPath, ['reset', '--keep', state.recorded]);
        if (moved.code !== 0) {
            return outcome(
                'error',
                [{ code: 'submodule-move-failed', params: { path: state.path }, detail: firstLine(moved) }],
                result.unpulled
            );
        }
    }

    if (result.unpulled === 0 && moves.length === 0) return outcome('latest', []);
    return outcome('updated', [], result.unpulled, moves.length);
}
