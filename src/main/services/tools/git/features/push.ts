// push: 未 push のコミットを、サブモジュール → 親の順にリモートへ送る
import type {
    GitIssue,
    GitPushDestination,
    GitPushItem,
    GitPushOutcome,
    GitPushProject,
    GitPushTarget,
    GitRepoRef,
} from '../../../../../shared/tools/git/types';
import { firstLine, NETWORK_TIMEOUT_MS, type GitExecResult, type GitExecutor } from '../exec/GitExecutor';
import { COMMIT_SUMMARY_ARGS, parseCommitSummaries } from '../gitParsers';
import {
    countAheadBehind,
    getCurrentBranch,
    getSubmodulePaths,
    isBare,
    listRemotes,
    readGitConfig,
} from '../gitRepoOps';

// 未 push のコミットとして返す最大の件数
const UNPUSHED_COMMITS_LIMIT = 100;
const BRANCH_REF_PREFIX = 'refs/heads/';
// ローカルのブランチを upstream にしたときの、branch.<名前>.remote の値
const LOCAL_UPSTREAM = '.';

/** push 先と、比較に使うリモート追跡ブランチ。 */
interface Route extends GitPushDestination {
    trackingRef: string;
    // upstream が未設定なので、push のときに設定する
    setUpstream: boolean;
}

/**
 * ブランチの push 先を git の設定から決める。リモートは branch.<名前>.pushRemote、remote.pushDefault、
 * branch.<名前>.remote、origin、唯一のリモートの順に選ぶ。upstream とブランチの名前が違うときは push.default に従い、
 * 既定の simple では送り先を決められないものとする（git push と同じ）。
 */
async function findRoute(
    exec: GitExecutor,
    repo: string,
    branch: string,
    remotes: string[]
): Promise<Omit<Route, 'isNew'> | GitIssue> {
    const config = (key: string) => readGitConfig(exec, repo, key);
    const upstreamRemote = await config(`branch.${branch}.remote`);
    const chosen =
        (await config(`branch.${branch}.pushRemote`)) ??
        (await config('remote.pushDefault')) ??
        (upstreamRemote === LOCAL_UPSTREAM ? null : upstreamRemote);
    const fallback = remotes.includes('origin') ? 'origin' : remotes.length === 1 ? remotes[0] : null;
    const remote = chosen ?? fallback;
    if (remote === null || !remotes.includes(remote)) return { code: 'push-remote-unknown' };

    const setUpstream = upstreamRemote === null;
    const sameName = { remote, branch, trackingRef: `refs/remotes/${remote}/${branch}`, setUpstream };
    const merge = remote === upstreamRemote ? await config(`branch.${branch}.merge`) : null;
    if (!merge?.startsWith(BRANCH_REF_PREFIX)) return sameName;

    const upstreamBranch = merge.slice(BRANCH_REF_PREFIX.length);
    if (upstreamBranch !== branch) {
        const mode = await config('push.default');
        if (mode === 'current') return sameName;
        if (mode !== 'upstream' && mode !== 'tracking') {
            return { code: 'push-destination-differs', params: { branch, upstream: `${remote}/${upstreamBranch}` } };
        }
    }
    const tracking = await exec.git(repo, ['for-each-ref', '--format=%(upstream)', `${BRANCH_REF_PREFIX}${branch}`]);
    return {
        remote,
        branch: upstreamBranch,
        trackingRef: tracking.stdout.trim() || `refs/remotes/${remote}/${upstreamBranch}`,
        setUpstream,
    };
}

/**
 * 未 push のコミットの範囲と、進んでいる / 遅れている数。追跡ブランチが無ければ、そのリモートのどのブランチにも無い
 * コミットを数える。数えられなければ null。
 */
async function compareWithRemote(
    exec: GitExecutor,
    repo: string,
    route: Omit<Route, 'isNew'>
): Promise<{ range: string[]; ahead: number; behind: number; isNew: boolean } | null> {
    const tracked = await exec.git(repo, ['rev-parse', '--verify', '-q', route.trackingRef]);
    if (tracked.code === 0) {
        const counts = await countAheadBehind(exec, repo, route.trackingRef, 'HEAD');
        return counts && { range: [`${route.trackingRef}..HEAD`], ...counts, isNew: false };
    }
    const range = ['HEAD', '--not', `--remotes=${route.remote}`];
    const ahead = await countCommits(exec, repo, range);
    return ahead === null ? null : { range, ahead, behind: 0, isNew: true };
}

/** 範囲に含まれるコミットの数。取得できなければ null。 */
async function countCommits(exec: GitExecutor, repo: string, range: string[]): Promise<number | null> {
    const result = await exec.git(repo, ['rev-list', '--count', ...range]);
    return result.code === 0 ? Number(result.stdout.trim()) : null;
}

/**
 * リポジトリ 1 つの未 push のコミットを調べる。fetch なら、未 push のコミットがあるときにリモートの最新の状態を
 * 取得してから比べ直す（リモート追跡ブランチだけを更新する）。
 */
async function inspectTarget(
    exec: GitExecutor,
    path: string,
    subPath: string | null,
    fetch: boolean
): Promise<{ target: GitPushTarget; route: Route | null }> {
    const target: GitPushTarget = {
        path,
        subPath,
        kind: 'excluded',
        branch: null,
        tip: '',
        destination: null,
        unpushed: 0,
        commits: [],
        commitsTruncated: false,
        issues: [],
    };
    const stop = (kind: GitPushTarget['kind'], issue: GitIssue) => ({
        target: { ...target, kind, issues: [issue] },
        route: null,
    });
    const listCommits = async (range: string[]) => {
        const log = await exec.git(path, [
            'log',
            `--max-count=${UNPUSHED_COMMITS_LIMIT + 1}`,
            ...COMMIT_SUMMARY_ARGS,
            ...range,
        ]);
        const commits = parseCommitSummaries(log.stdout);
        target.commits = commits.slice(0, UNPUSHED_COMMITS_LIMIT);
        target.commitsTruncated = commits.length > UNPUSHED_COMMITS_LIMIT;
    };

    if (await isBare(exec, path)) return stop('excluded', { code: 'bare' });
    const { result: remoteResult, remotes } = await listRemotes(exec, path);
    if (remoteResult.code !== 0) {
        return stop('error', { code: 'list-remotes-failed', detail: firstLine(remoteResult) });
    }
    if (remotes.length === 0) return stop('excluded', { code: 'no-remotes' });
    const head = await exec.git(path, ['rev-parse', '--verify', '-q', 'HEAD']);
    if (head.code !== 0) return stop('excluded', { code: 'no-commits' });
    target.tip = head.stdout.trim();

    target.branch = await getCurrentBranch(exec, path);
    // どのリモートにも無いコミット。push 先を決められないブランチで、知らせる必要があるかを見分ける
    const localOnly = ['HEAD', '--not', '--remotes'];
    const found = target.branch === null ? null : await findRoute(exec, path, target.branch, remotes);
    if (found === null || 'code' in found) {
        const count = await countCommits(exec, path, localOnly);
        if (count === null) return stop('error', { code: 'log-failed' });
        if (count === 0) return { target: { ...target, kind: 'pushed' }, route: null };
        target.unpushed = count;
        await listCommits(localOnly);
        return stop('skipped', found ?? { code: 'detached' });
    }

    let compared = await compareWithRemote(exec, path, found);
    if (compared && compared.ahead > 0 && fetch) {
        const fetched = await exec.git(path, ['fetch', '--recurse-submodules=no', found.remote], {
            timeoutMs: NETWORK_TIMEOUT_MS,
        });
        if (fetched.code !== 0) {
            target.unpushed = compared.ahead;
            await listCommits(compared.range);
            return stop('error', { code: 'fetch-failed', detail: firstLine(fetched) });
        }
        compared = await compareWithRemote(exec, path, found);
    }
    if (compared === null) return stop('error', { code: 'log-failed' });

    const route: Route = { ...found, isNew: compared.isNew };
    target.destination = { remote: route.remote, branch: route.branch, isNew: route.isNew };
    if (compared.ahead === 0) return { target: { ...target, kind: 'pushed' }, route };
    target.unpushed = compared.ahead;
    await listCommits(compared.range);
    if (compared.behind > 0) return stop('skipped', { code: 'push-behind', params: { count: compared.behind } });
    return { target: { ...target, kind: 'push' }, route };
}

/**
 * プロジェクトとそのサブモジュールについて、未 push のコミットを調べる。親が記録したコミットをリモートから
 * 取得できるよう、サブモジュール（深い階層から）→ 親の順に並べる。
 */
export async function scanPush(exec: GitExecutor, project: GitRepoRef): Promise<GitPushProject> {
    const targets: GitPushTarget[] = [];
    const subPaths = await getSubmodulePaths(exec, project.path);
    for (const subPath of subPaths ?? []) {
        targets.push((await inspectTarget(exec, exec.path.join(project.path, subPath), subPath, true)).target);
    }
    const { target: root } = await inspectTarget(exec, project.path, null, true);
    // サブモジュールの一覧を取れない場合は、サブモジュールを表示できないことを親に示す
    if (subPaths === null) root.issues.push({ code: 'list-submodules-failed' });
    targets.push(root);
    return { project, targets };
}

/** push の失敗の理由。拒否の理由の行を優先し、無ければエラーの行を補足に添える。 */
function pushFailure(result: GitExecResult): GitIssue {
    if (/submodule paths contain changes that can\s+not be found on any remote/.test(result.stderr)) {
        return { code: 'push-submodule-unpushed' };
    }
    const lines = result.stderr.split(/\r?\n/).map(line => line.trim());
    const detail =
        lines.find(line => /^!\s*\[/.test(line)) ??
        lines.find(line => /^(?:fatal|error|remote: (?:fatal|error)):/i.test(line)) ??
        firstLine(result);
    return { code: 'push-failed', detail: detail.replace(/\s+/g, ' ') };
}

/**
 * プロジェクトの選んだリポジトリを順に push する（items はサブモジュール → 親の順）。強制はしない。
 * 直前に調べ直し、ブランチ・先端のコミット・push 先のどれかが確認した時と違えば push しない。
 */
export async function applyPush(
    exec: GitExecutor,
    project: GitRepoRef,
    items: GitPushItem[]
): Promise<GitPushOutcome[]> {
    const outcomes: GitPushOutcome[] = [];
    for (const item of items) {
        const subPath = item.path === project.path ? null : exec.path.relative(project.path, item.path);
        const outcome = (status: GitPushOutcome['status'], issues: GitIssue[], commits = 0) =>
            outcomes.push({
                project,
                path: item.path,
                subPath,
                status,
                destination: item.destination,
                commits,
                issues,
            });

        const { target, route } = await inspectTarget(exec, item.path, subPath, false);
        if (target.kind === 'skipped' || target.kind === 'error') {
            outcome(target.kind, target.issues);
            continue;
        }
        if (
            target.kind !== 'push' ||
            route === null ||
            target.branch !== item.branch ||
            target.tip !== item.tip ||
            route.remote !== item.destination.remote ||
            route.branch !== item.destination.branch
        ) {
            outcome('skipped', [{ code: 'changed-since-scan' }]);
            continue;
        }
        // 親の記録したサブモジュールのコミットがどのリモートにも無ければ、git に push を止めさせる
        const result = await exec.git(
            item.path,
            [
                'push',
                '--recurse-submodules=check',
                ...(route.setUpstream ? ['--set-upstream'] : []),
                route.remote,
                `${BRANCH_REF_PREFIX}${target.branch}:${BRANCH_REF_PREFIX}${route.branch}`,
            ],
            { timeoutMs: NETWORK_TIMEOUT_MS }
        );
        if (result.code === 0) outcome('pushed', [], target.unpushed);
        else outcome('error', [pushFailure(result)]);
    }
    return outcomes;
}
