// ブランチ整理: リモートから消えたブランチと、リモートに無いブランチを探し、既定ブランチに取り込み済みかを添えて削除する
import type {
    GitBranchCandidate,
    GitBranchCommit,
    GitBranchDeletion,
    GitBranchOutcome,
    GitBranchProject,
    GitBranchRepo,
    GitIssue,
    GitRepoRef,
} from '../../../../../shared/tools/git/types';
import { firstLine, NETWORK_TIMEOUT_MS, type GitExecResult, type GitExecutor } from '../exec/GitExecutor';
import { parseSubmoduleStatus } from '../gitParsers';
import { hasGitmodules, listRemotes } from '../gitRepoOps';

// 未取り込みのコミットとして返す最大の件数
const UNMERGED_COMMITS_LIMIT = 100;

/**
 * 取り込み済みかを比べる相手のブランチ（リモートの既定ブランチ）を返す。origin を優先し、
 * refs/remotes/<remote>/HEAD が無ければリモートに問い合わせる。見つからなければ null。
 */
async function findBaseRef(exec: GitExecutor, repo: string, remotes: string[]): Promise<string | null> {
    const ordered = [...remotes].sort((a, b) => Number(b === 'origin') - Number(a === 'origin'));
    for (const remote of ordered) {
        const head = await exec.git(repo, ['symbolic-ref', '-q', `refs/remotes/${remote}/HEAD`]);
        if (head.code === 0 && head.stdout.trim()) return head.stdout.trim();
    }
    for (const remote of ordered) {
        const listed = await exec.git(repo, ['ls-remote', '--symref', remote, 'HEAD'], {
            timeoutMs: NETWORK_TIMEOUT_MS,
        });
        const match = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(listed.stdout);
        if (listed.code !== 0 || !match) continue;
        const ref = `refs/remotes/${remote}/${match[1]}`;
        if ((await exec.git(repo, ['rev-parse', '--verify', '-q', ref])).code === 0) return ref;
    }
    return null;
}

type MergeCheck = Pick<GitBranchCandidate, 'merged' | 'unmergedCommits' | 'unmergedTruncated' | 'mergeIssue'>;

/**
 * ブランチが base に取り込まれているかを調べる。マージ（fast-forward を含む）と rebase は、base に同じ内容の
 * コミットが無いブランチ側のコミットで判定し、squash は分岐点からブランチの先端までの差分を 1 つにした仮のコミットと
 * 同じ内容のコミットが base にあるかで判定する（仮のコミットはどの ref からも参照されず、git の gc で消える）。
 */
async function checkMerged(exec: GitExecutor, repo: string, branchRef: string, base: string): Promise<MergeCheck> {
    const failed = (result: GitExecResult): MergeCheck => ({
        merged: null,
        unmergedCommits: [],
        unmergedTruncated: false,
        mergeIssue: { code: 'merge-check-failed', detail: firstLine(result) },
    });
    const log = await exec.git(repo, [
        'log',
        '--cherry-pick',
        '--right-only',
        '--no-merges',
        `--max-count=${UNMERGED_COMMITS_LIMIT + 1}`,
        '--date=format:%Y-%m-%d %H:%M',
        '--format=%h%x1f%ad%x1f%s',
        `${base}...${branchRef}`,
    ]);
    if (log.code !== 0) return failed(log);
    const commits: GitBranchCommit[] = log.stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .map(line => {
            const [hash = '', date = '', subject = ''] = line.split('\x1f');
            return { hash, date, subject };
        });
    const merged: MergeCheck = { merged: true, unmergedCommits: [], unmergedTruncated: false, mergeIssue: null };
    if (commits.length === 0) return merged;

    const mergeBase = await exec.git(repo, ['merge-base', base, branchRef]);
    if (mergeBase.code !== 0) return failed(mergeBase);
    const squashed = await exec.git(repo, [
        'commit-tree',
        `${branchRef}^{tree}`,
        '-p',
        mergeBase.stdout.trim(),
        '-m',
        'squash check',
    ]);
    if (squashed.code !== 0) return failed(squashed);
    const cherry = await exec.git(repo, ['cherry', base, squashed.stdout.trim()]);
    if (cherry.code !== 0) return failed(cherry);
    if (/^- /m.test(cherry.stdout)) return merged;

    return {
        merged: false,
        unmergedCommits: commits.slice(0, UNMERGED_COMMITS_LIMIT),
        unmergedTruncated: commits.length > UNMERGED_COMMITS_LIMIT,
        mergeIssue: null,
    };
}

/**
 * 削除の候補を集める。upstream がリモート追跡ブランチ（refs/remotes/）を指しているのにその ref が消えているもの、
 * または upstream が無く、どのリモートにも同じ名前のブランチが無いもの。ローカルのブランチを upstream にしているものは意図的なので除く。
 */
async function collectCandidates(
    exec: GitExecutor,
    repo: string,
    remotes: string[]
): Promise<{ candidates: GitBranchCandidate[] } | { issue: GitIssue }> {
    const remoteResult = await exec.git(repo, ['for-each-ref', '--format=%(refname)', 'refs/remotes/']);
    if (remoteResult.code !== 0) return { issue: { code: 'list-branches-failed', detail: firstLine(remoteResult) } };
    const remoteRefs = new Set(remoteResult.stdout.split(/\r?\n/).filter(Boolean));

    const result = await exec.git(repo, [
        'for-each-ref',
        '--format=%(refname:strip=2)%00%(upstream)%00%(worktreepath)%00%(objectname)',
        'refs/heads/',
    ]);
    if (result.code !== 0) return { issue: { code: 'list-branches-failed', detail: firstLine(result) } };

    const base = await findBaseRef(exec, repo, remotes);
    const candidates: GitBranchCandidate[] = [];
    for (const line of result.stdout.split(/\r?\n/)) {
        if (!line) continue;
        const [name, upstream = '', worktreePath = '', tip = ''] = line.split('\0');
        const missing = upstream
            ? upstream.startsWith('refs/remotes/') && !remoteRefs.has(upstream)
            : !remotes.some(remote => remoteRefs.has(`refs/remotes/${remote}/${name}`));
        if (!missing) continue;
        const check: MergeCheck = base
            ? await checkMerged(exec, repo, `refs/heads/${name}`, base)
            : {
                  merged: null,
                  unmergedCommits: [],
                  unmergedTruncated: false,
                  mergeIssue: { code: 'default-branch-unknown' },
              };
        candidates.push({
            name,
            upstream: upstream || null,
            worktreePath: worktreePath || null,
            tip,
            base,
            ...check,
        });
    }
    return { candidates };
}

/** リポジトリ 1 つで fetch --all --prune を行い、削除の候補を集める（ブランチは削除しない）。 */
async function inspectRepository(exec: GitExecutor, repo: string, subPath: string | null): Promise<GitBranchRepo> {
    const base = { path: repo, subPath, candidates: [] };
    const { result, remotes } = await listRemotes(exec, repo);
    if (result.code !== 0) {
        return { ...base, kind: 'error', issues: [{ code: 'list-remotes-failed', detail: firstLine(result) }] };
    }
    if (remotes.length === 0) return { ...base, kind: 'skipped', issues: [{ code: 'no-remotes' }] };

    const fetched = await exec.git(repo, ['fetch', '--all', '--prune', '--recurse-submodules=no'], {
        timeoutMs: NETWORK_TIMEOUT_MS,
    });
    if (fetched.code !== 0) {
        return { ...base, kind: 'error', issues: [{ code: 'fetch-failed', detail: firstLine(fetched) }] };
    }

    const collected = await collectCandidates(exec, repo, remotes);
    if ('issue' in collected) return { ...base, kind: 'error', issues: [collected.issue] };
    if (collected.candidates.length === 0) return { ...base, kind: 'clean', issues: [] };
    return { ...base, kind: 'candidates', candidates: collected.candidates, issues: [] };
}

/** プロジェクトとそのサブモジュール（入れ子を含む）について、削除の候補を集める。 */
export async function scanBranches(exec: GitExecutor, project: GitRepoRef): Promise<GitBranchProject> {
    const issues: GitIssue[] = [];
    const targets: { path: string; subPath: string | null }[] = [{ path: project.path, subPath: null }];
    const skipped: GitBranchRepo[] = [];

    if (await hasGitmodules(exec, project.path)) {
        const status = await exec.git(project.path, ['submodule', 'status', '--recursive']);
        if (status.code !== 0) {
            issues.push({ code: 'list-submodules-failed', detail: firstLine(status) });
        } else {
            for (const { path: subPath, state } of parseSubmoduleStatus(status.stdout)) {
                const subRepo = exec.path.join(project.path, subPath);
                const gitEntry = exec.path.join(subRepo, '.git');
                // .git はディレクトリか（サブモジュールでは通常）gitdir を指すファイル
                const [isFile] = await exec.filesExist([gitEntry]);
                const [exists] = isFile ? [true] : await exec.dirsExist([gitEntry]);
                if (state === '-' || !exists) {
                    skipped.push({
                        path: subRepo,
                        subPath,
                        kind: 'skipped',
                        candidates: [],
                        issues: [{ code: 'submodule-not-initialized', params: { path: subPath } }],
                    });
                    continue;
                }
                targets.push({ path: subRepo, subPath });
            }
        }
    }

    const repos: GitBranchRepo[] = [];
    for (const target of targets) repos.push(await inspectRepository(exec, target.path, target.subPath));
    return { project, repos: [...repos, ...skipped], issues };
}

/**
 * 選んだブランチを削除する（マージされていないコミットがあっても削除する）。
 * 確認した時から先端のコミットが変わったブランチは削除しない。
 */
export async function applyBranchDeletions(
    exec: GitExecutor,
    repoPath: string,
    deletions: GitBranchDeletion[]
): Promise<GitBranchOutcome> {
    const outcome: GitBranchOutcome = { repoPath, deleted: [], skipped: [], failed: [] };
    for (const { branch, tip } of deletions) {
        const current = await exec.git(repoPath, ['rev-parse', '--verify', '-q', `refs/heads/${branch}`]);
        if (current.code !== 0 || current.stdout.trim() !== tip) {
            outcome.skipped.push({ branch, issue: { code: 'changed-since-scan' } });
            continue;
        }
        const deleted = await exec.git(repoPath, ['branch', '-D', '--', branch]);
        if (deleted.code === 0) outcome.deleted.push(branch);
        else outcome.failed.push({ branch, issue: { code: 'branch-delete-failed', detail: firstLine(deleted) } });
    }
    return outcome;
}
