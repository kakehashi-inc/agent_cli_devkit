// 状態確認: 未コミットのファイル数・サブモジュールのずれ・未 push / 未 pull のコミット数を調べる
import type {
    GitIssue,
    GitRepoRef,
    GitStatusOptions,
    GitStatusRow,
    GitSubmoduleDrift,
} from '../../../../../shared/tools/git/types';
import { firstLine, NETWORK_TIMEOUT_MS, type GitExecutor } from '../exec/GitExecutor';
import {
    countAheadBehind,
    countGitLines,
    getCurrentBranch,
    getRecordedCommit,
    getStatusEntries,
    getUpstream,
    hasGitmodules,
} from '../gitRepoOps';

/** 記録コミットとずれているサブモジュールの内容。 */
async function describeDrift(
    exec: GitExecutor,
    repo: string,
    subPath: string,
    displayPath: string
): Promise<GitSubmoduleDrift> {
    const subRepo = exec.path.join(repo, subPath);
    const recorded = await getRecordedCommit(exec, repo, subPath);
    const head = (await exec.git(subRepo, ['rev-parse', 'HEAD'])).stdout.trim() || null;
    const counts = recorded && head ? await countAheadBehind(exec, subRepo, recorded, head) : null;
    return {
        path: displayPath,
        recorded,
        head,
        ahead: counts ? counts.ahead : null,
        behind: counts ? counts.behind : null,
    };
}

/**
 * 未コミットのファイル数と、記録コミットとずれているサブモジュールの一覧。
 * サブモジュールのコミットのずれはファイルの変更として数えず、サブモジュールの中の変更は再帰的に数える。
 * 親でステージ済みのサブモジュールの変更（追加や参照の更新）は 1 件と数える。
 */
async function collectChanges(
    exec: GitExecutor,
    repo: string,
    prefix = ''
): Promise<{ uncommitted: number; drifts: GitSubmoduleDrift[]; failed: boolean }> {
    const entries = await getStatusEntries(exec, repo);
    if (entries === null) return { uncommitted: 0, drifts: [], failed: true };

    let uncommitted = 0;
    const drifts: GitSubmoduleDrift[] = [];
    for (const entry of entries) {
        if (!entry.submodule) {
            uncommitted += 1;
            continue;
        }
        const displayPath = prefix + entry.path;
        if (entry.xy[0] !== '.') uncommitted += 1;
        if (entry.commitChanged) drifts.push(await describeDrift(exec, repo, entry.path, displayPath));
        if (entry.modified || entry.untracked) {
            const nested = await collectChanges(exec, exec.path.join(repo, entry.path), `${displayPath}/`);
            uncommitted += nested.uncommitted;
            drifts.push(...nested.drifts);
        }
    }
    return { uncommitted, drifts, failed: false };
}

/** リポジトリ 1 つの状態を調べる（作業ツリーは変更しない。fetch はリモート追跡ブランチだけを更新する）。 */
export async function scanStatus(
    exec: GitExecutor,
    repo: GitRepoRef,
    options: GitStatusOptions
): Promise<GitStatusRow> {
    const issues: GitIssue[] = [];
    if (options.fetch) {
        const fetched = await exec.git(repo.path, ['fetch'], { timeoutMs: NETWORK_TIMEOUT_MS });
        if (fetched.code !== 0) issues.push({ code: 'fetch-failed', detail: firstLine(fetched) });
    }

    const { uncommitted, drifts, failed } = await collectChanges(exec, repo.path);
    if (failed) issues.push({ code: 'status-failed' });

    const branch = await getCurrentBranch(exec, repo.path);
    const upstream = await getUpstream(exec, repo.path);
    const unpushed = upstream ? await countGitLines(exec, repo.path, ['log', '@{u}..', '--oneline']) : null;
    const unpulled = upstream ? await countGitLines(exec, repo.path, ['log', '..@{u}', '--oneline']) : null;

    return {
        repo,
        branch,
        uncommitted,
        submoduleDrifts: (await hasGitmodules(exec, repo.path)) ? drifts : null,
        unpushed,
        unpulled,
        issues,
    };
}
