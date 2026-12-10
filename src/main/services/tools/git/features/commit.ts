// コミット: 未コミットの変更を、サブモジュール → 親の順にコミットする
import type {
    GitChangeEntry,
    GitCommitItem,
    GitCommitOptions,
    GitCommitOutcome,
    GitCommitProject,
    GitCommitTarget,
    GitIssue,
    GitRepoRef,
} from '../../../../../shared/tools/git/types';
import { firstLine, type GitExecutor } from '../exec/GitExecutor';
import { changesFingerprint, countChanges, parseStatusV1 } from '../gitParsers';
import { getSubmodulePaths, isBare, isOnBranch, listGitlinks } from '../gitRepoOps';

/** 未コミットの変更の一覧。取得に失敗した場合は null。 */
async function collectChanges(exec: GitExecutor, repo: string, options: GitCommitOptions) {
    const args = ['status', '--porcelain', '-z'];
    if (options.ignoreSubmodules) args.push('--ignore-submodules=all');
    const result = await exec.git(repo, args);
    return result.code === 0 ? parseStatusV1(result.stdout) : null;
}

/** コミットの作成者（user.name と user.email のどちらかが未設定なら null）。 */
async function getAuthor(exec: GitExecutor, repo: string) {
    const name = (await exec.git(repo, ['config', 'user.name'])).stdout.trim();
    const email = (await exec.git(repo, ['config', 'user.email'])).stdout.trim();
    return name && email ? { name, email } : null;
}

/** 1 つのリポジトリについて、コミットできる変更を調べる。 */
async function inspectTarget(
    exec: GitExecutor,
    path: string,
    subPath: string | null,
    options: GitCommitOptions
): Promise<GitCommitTarget> {
    const target: GitCommitTarget = {
        path,
        subPath,
        kind: 'clean',
        detached: false,
        counts: { staged: 0, unstaged: 0, untracked: 0, conflicted: 0 },
        entries: [],
        author: null,
        issues: [],
        fingerprint: '',
    };
    if (await isBare(exec, path)) return { ...target, kind: 'skipped', issues: [{ code: 'bare' }] };
    // detached HEAD も対象にするが、コミットがどのブランチにも属さないため画面で注意を出す
    target.detached = !(await isOnBranch(exec, path));

    const entries = await collectChanges(exec, path, options);
    if (entries === null) return { ...target, kind: 'error', issues: [{ code: 'status-failed' }] };
    target.entries = entries;
    target.counts = countChanges(entries);
    target.fingerprint = changesFingerprint(entries);
    target.author = await getAuthor(exec, path);
    if (entries.length === 0) return target;
    if (target.counts.conflicted > 0) {
        return {
            ...target,
            kind: 'skipped',
            issues: [{ code: 'conflicts', params: { count: target.counts.conflicted } }],
        };
    }
    if (!target.author) target.issues.push({ code: 'author-missing' });
    return { ...target, kind: 'changes' };
}

/**
 * プロジェクトとそのサブモジュールについて、コミットできる変更を調べる。
 * サブモジュールのコミットで生じる参照の更新を親でコミットできるよう、サブモジュール（深い階層から）→ 親の順に並べる。
 */
export async function scanCommit(
    exec: GitExecutor,
    project: GitRepoRef,
    options: GitCommitOptions
): Promise<GitCommitProject> {
    const targets: GitCommitTarget[] = [];
    let submodulesFailed = false;
    if (!options.ignoreSubmodules) {
        const subPaths = await getSubmodulePaths(exec, project.path);
        submodulesFailed = subPaths === null;
        for (const subPath of subPaths ?? []) {
            targets.push(await inspectTarget(exec, exec.path.join(project.path, subPath), subPath, options));
        }
    }
    const root = await inspectTarget(exec, project.path, null, options);
    // サブモジュールの一覧を取れない場合は、サブモジュールを表示できないことを親に示す
    if (submodulesFailed) root.issues.push({ code: 'list-submodules-failed' });
    targets.push(root);
    return { project, targets };
}

/**
 * 確認した時の変更に対して、今の変更が増えていないか。増えた変更は、この実行でコミットしたサブモジュール
 * （またはそれを含むサブモジュール）の参照の更新だけを認める。
 */
function onlyExpectedChanges(
    exec: GitExecutor,
    repo: string,
    scanned: string,
    current: GitChangeEntry[],
    committed: Set<string>
): boolean {
    if (changesFingerprint(current) === scanned) return true;
    const known = new Set(scanned.split('\n'));
    const sep = exec.path.sep;
    return current.every(entry => {
        if (known.has(changesFingerprint([entry]))) return true;
        const absolute = exec.path.join(repo, entry.path);
        return [...committed].some(path => path === absolute || path.startsWith(absolute + sep));
    });
}

/**
 * プロジェクトの選んだリポジトリを順にコミットする（items はサブモジュール → 親の順）。
 * 直前に変更を調べ直し、確認した時に無かった変更が増えていれば（この実行で生じた参照の更新を除き）コミットしない。
 */
export async function applyCommit(
    exec: GitExecutor,
    project: GitRepoRef,
    items: GitCommitItem[],
    options: GitCommitOptions
): Promise<GitCommitOutcome[]> {
    const outcomes: GitCommitOutcome[] = [];
    const committed = new Set<string>();
    for (const item of items) {
        const subPath = item.path === project.path ? null : exec.path.relative(project.path, item.path);
        const outcome = (
            status: GitCommitOutcome['status'],
            issues: GitIssue[],
            changes = 0,
            hash: string | null = null
        ) => outcomes.push({ project, path: item.path, subPath, status, changes, hash, issues });

        const message = item.message.trim();
        if (!message) {
            outcome('skipped', [{ code: 'no-message' }]);
            continue;
        }
        const target = await inspectTarget(exec, item.path, subPath, options);
        if (target.kind === 'skipped' || target.kind === 'error') {
            outcome(target.kind, target.issues);
            continue;
        }
        if (
            target.entries.length === 0 ||
            !onlyExpectedChanges(exec, item.path, item.fingerprint, target.entries, committed)
        ) {
            outcome('skipped', [{ code: 'changed-since-scan' }]);
            continue;
        }

        // 未追跡ファイルの追加と削除を含めてステージする（.gitignore の対象は含まれない）
        const staged = await exec.git(item.path, ['add', '-A']);
        if (staged.code !== 0) {
            outcome('error', [{ code: 'stage-failed', detail: firstLine(staged) }]);
            continue;
        }
        // サブモジュールを対象外にした場合、add -A がステージしたサブモジュールの参照の更新を戻す
        // （確認の一覧に出ていない変更をコミットしないため）
        if (options.ignoreSubmodules) {
            const gitlinks = await listGitlinks(exec, item.path);
            const unstaged =
                gitlinks === null
                    ? null
                    : gitlinks.length === 0
                      ? { code: 0 }
                      : await exec.git(item.path, ['reset', '-q', '--', ...gitlinks]);
            if (unstaged === null || unstaged.code !== 0) {
                await exec.git(item.path, ['reset', '-q']);
                outcome('error', [{ code: 'stage-failed' }]);
                continue;
            }
        }
        // ステージできる変更が無い（サブモジュールの作業ツリーの中の変更だけ）場合はコミットしない
        if ((await exec.git(item.path, ['diff', '--cached', '--quiet'])).code === 0) {
            outcome('skipped', [{ code: 'nothing-to-stage' }]);
            continue;
        }
        const result = await exec.git(item.path, ['commit', '-m', message]);
        if (result.code !== 0) {
            outcome('error', [{ code: 'commit-failed', detail: firstLine(result) }]);
            continue;
        }
        const hash = await exec.git(item.path, ['rev-parse', '--short', 'HEAD']);
        committed.add(item.path);
        outcome('committed', [], target.entries.length, hash.code === 0 ? hash.stdout.trim() : null);
    }
    return outcomes;
}
