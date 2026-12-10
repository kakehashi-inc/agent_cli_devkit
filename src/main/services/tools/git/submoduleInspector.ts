// サブモジュールを親の記録コミットへ合わせられるかの判定
import type { GitIssue, GitSubmoduleMove } from '../../../../shared/tools/git/types';
import { NETWORK_TIMEOUT_MS, type GitExecutor } from './exec/GitExecutor';
import { parseConfigEntries, parseSubmoduleStatus } from './gitParsers';
import {
    commitExists,
    countAheadBehind,
    getCurrentBranch,
    getFileChanges,
    getRecordedCommit,
    hasGitmodules,
    isAncestor,
} from './gitRepoOps';

// サブモジュール 1 件の状態
export interface SubmoduleState extends GitSubmoduleMove {
    // サブモジュールの絶対パス
    repoPath: string;
    // サブモジュール内のファイルの未コミットの変更数
    fileChanges: number;
}

export interface SubmoduleInspection {
    // 初期化済みサブモジュールの状態（親から子の順）
    states: SubmoduleState[];
    // 処理対象外のサブモジュールの情報（未初期化など）
    notes: GitIssue[];
    // プロジェクトをスキップすべき理由
    problems: GitIssue[];
}

/** 記録コミットが、チェックアウト中のブランチまたはその upstream の履歴に含まれるか。 */
async function isRecordedOnBranch(exec: GitExecutor, subRepo: string, recorded: string, branch: string) {
    const refs = ['HEAD'];
    const upstream = await exec.git(subRepo, ['rev-parse', '--abbrev-ref', `${branch}@{u}`]);
    if (upstream.code === 0 && upstream.stdout.trim()) refs.push(upstream.stdout.trim());
    for (const ref of refs) {
        if (await isAncestor(exec, subRepo, recorded, ref)) return true;
    }
    return false;
}

/** 記録コミットへ移動できる状態か（ブランチ上ならブランチ側の履歴に含まれ、ブランチ外なら手元にある）。 */
async function isRecordedReachable(exec: GitExecutor, subRepo: string, recorded: string, branch: string | null) {
    return branch ? isRecordedOnBranch(exec, subRepo, recorded, branch) : commitExists(exec, subRepo, recorded);
}

/**
 * 記録コミットへ移動すると、どこからも参照されなくなるコミットの数。
 * ブランチ上では、リモートにも記録コミットにも含まれないコミットを数える。
 * ブランチ外では、ブランチ・リモート・タグのいずれにも含まれないコミットを数える。数えられない場合は null。
 */
async function countLocalOnlyCommits(
    exec: GitExecutor,
    subRepo: string,
    recorded: string,
    branch: string | null
): Promise<number | null> {
    const args = ['rev-list', '--count', 'HEAD', '--not', recorded, '--remotes'];
    if (!branch) args.push('--branches', '--tags');
    const result = await exec.git(subRepo, args);
    const count = Number(result.stdout.trim());
    return result.code === 0 && result.stdout.trim() && Number.isInteger(count) ? count : null;
}

/**
 * サブモジュールで使うべきブランチ名。判断できない場合は null。
 * targetRev の .gitmodules の branch 設定を優先し、無ければサブモジュールのリモートの既定ブランチ（<remote>/HEAD）を使う。
 */
async function getExpectedBranch(
    exec: GitExecutor,
    repo: string,
    subPath: string,
    subRepo: string,
    branch: string,
    targetRev: string
): Promise<string | null> {
    const gitmodules = ['config', '--blob', `${targetRev}:.gitmodules`];
    const result = await exec.git(repo, [...gitmodules, '-z', '--get-regexp', '^submodule\\..*\\.path$']);
    for (const { key, value } of parseConfigEntries(result.stdout)) {
        if (value !== subPath) continue;
        const name = key.slice('submodule.'.length, key.length - '.path'.length);
        const configured = (await exec.git(repo, [...gitmodules, `submodule.${name}.branch`])).stdout.trim();
        // "." は親と同じブランチ名を意味する
        if (configured === '.') return getCurrentBranch(exec, repo);
        if (configured) return configured;
        break;
    }

    // ブランチの追跡先リモート（無ければ origin）の既定ブランチ
    const remote = (await exec.git(subRepo, ['config', `branch.${branch}.remote`])).stdout.trim() || 'origin';
    const head = await exec.git(subRepo, ['symbolic-ref', '--short', '-q', `refs/remotes/${remote}/HEAD`]);
    const fallback = head.stdout.trim();
    if (head.code !== 0 || !fallback.startsWith(`${remote}/`)) return null;

    // <remote>/HEAD はクローン時のまま更新されないため、指す先のブランチが実在しない場合は使わない
    const exists = await exec.git(subRepo, ['rev-parse', '--verify', '-q', `refs/remotes/${fallback}`]);
    if (exists.code !== 0) return null;
    return fallback.slice(remote.length + 1);
}

/** サブモジュール 1 件の状態を調べ、状態かスキップ理由を返す。 */
async function inspectSubmodule(
    exec: GitExecutor,
    subRepo: string,
    displayPath: string,
    recorded: string,
    expectedBranch: string | null
): Promise<{ state: SubmoduleState | null; problem: GitIssue | null }> {
    const head = (await exec.git(subRepo, ['rev-parse', 'HEAD'])).stdout.trim();
    if (!head) return { state: null, problem: { code: 'submodule-head-failed', params: { path: displayPath } } };

    const fileChanges = await getFileChanges(exec, subRepo);
    if (fileChanges === null) {
        return { state: null, problem: { code: 'submodule-status-failed', params: { path: displayPath } } };
    }

    const branch = await getCurrentBranch(exec, subRepo);
    const base = { path: displayPath, repoPath: subRepo, head, recorded, branch, fileChanges: fileChanges.length };
    if (head === recorded) return { state: { ...base, ahead: 0, behind: 0 }, problem: null };

    // 使うべきブランチとは別のブランチをチェックアウトしている場合は移動しない
    if (branch && expectedBranch && branch !== expectedBranch) {
        return {
            state: null,
            problem: {
                code: 'submodule-wrong-branch',
                params: { path: displayPath, branch, expected: expectedBranch },
            },
        };
    }

    // 記録コミットが手元に無い、またはブランチ上で確認できない場合だけ fetch して確かめ直す
    if (!(await isRecordedReachable(exec, subRepo, recorded, branch))) {
        await exec.git(subRepo, ['fetch'], { timeoutMs: NETWORK_TIMEOUT_MS });
    }

    const short = recorded.slice(0, 7);
    if (!(await commitExists(exec, subRepo, recorded))) {
        return {
            state: null,
            problem: { code: 'submodule-recorded-missing', params: { path: displayPath, commit: short } },
        };
    }
    if (branch && !(await isRecordedReachable(exec, subRepo, recorded, branch))) {
        return {
            state: null,
            problem: {
                code: 'submodule-branch-lacks-recorded',
                params: { path: displayPath, branch, commit: short },
            },
        };
    }

    const localOnly = await countLocalOnlyCommits(exec, subRepo, recorded, branch);
    // 数えられない場合は、失われるコミットが無いと判断できないため移動しない
    if (localOnly === null) {
        return { state: null, problem: { code: 'submodule-status-failed', params: { path: displayPath } } };
    }
    if (localOnly > 0) {
        return {
            state: null,
            problem: { code: 'submodule-local-only', params: { path: displayPath, count: localOnly } },
        };
    }

    const counts = (await countAheadBehind(exec, subRepo, recorded, head)) ?? { ahead: 0, behind: 0 };
    return { state: { ...base, ahead: counts.ahead, behind: counts.behind }, problem: null };
}

/**
 * repo のサブモジュールを、targetRev が記録しているコミットへ合わせられるかを調べる（入れ子も再帰的に調べる）。
 * 作業ツリーとブランチは変更しない（記録コミットを確認できない場合だけ、サブモジュールで fetch する）。
 */
export async function inspectSubmodules(
    exec: GitExecutor,
    repo: string,
    targetRev = 'HEAD',
    prefix = ''
): Promise<SubmoduleInspection> {
    const inspection: SubmoduleInspection = { states: [], notes: [], problems: [] };
    if (!(await hasGitmodules(exec, repo))) return inspection;

    const status = await exec.git(repo, ['submodule', 'status']);
    if (status.code !== 0) {
        inspection.problems.push({ code: 'submodule-status-failed', params: { path: prefix || '.' } });
        return inspection;
    }

    for (const { path: subPath, state } of parseSubmoduleStatus(status.stdout)) {
        const displayPath = prefix + subPath;
        if (state === '-') {
            inspection.notes.push({ code: 'submodule-not-initialized', params: { path: displayPath } });
            continue;
        }
        const recorded = await getRecordedCommit(exec, repo, subPath, targetRev);
        if (!recorded) continue;

        const subRepo = exec.path.join(repo, subPath);
        const branch = await getCurrentBranch(exec, subRepo);
        const expected = branch ? await getExpectedBranch(exec, repo, subPath, subRepo, branch, targetRev) : null;
        const { state: subState, problem } = await inspectSubmodule(exec, subRepo, displayPath, recorded, expected);
        if (problem || !subState) {
            if (problem) inspection.problems.push(problem);
            continue;
        }
        inspection.states.push(subState);

        const nested = await inspectSubmodules(exec, subRepo, recorded, `${displayPath}/`);
        inspection.states.push(...nested.states);
        inspection.notes.push(...nested.notes);
        inspection.problems.push(...nested.problems);
    }
    return inspection;
}

/** 移動の内容だけを取り出す（renderer へ渡す形）。 */
export function toMove(state: SubmoduleState): GitSubmoduleMove {
    return {
        path: state.path,
        branch: state.branch,
        head: state.head,
        recorded: state.recorded,
        ahead: state.ahead,
        behind: state.behind,
    };
}
