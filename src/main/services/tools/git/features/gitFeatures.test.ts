// 実際の git を一時ディレクトリで動かし、各機能の判定と実行を確かめる
import { execFileSync } from 'child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GitRepoRef } from '../../../../../shared/tools/git/types';
import { NativeGitExecutor } from '../exec/NativeGitExecutor';
import { applyBranchDeletions, scanBranches } from './branchCleanup';
import { applyCommit, scanCommit } from './commit';
import { applyPull, scanPull } from './pull';
import { applyReset, scanReset } from './reset';

const TEST_TIMEOUT_MS = 60_000;

let base: string;
const exec = new NativeGitExecutor();

/** 一時ディレクトリの中で git を実行する（ファイルの URL のサブモジュールを許可する）。 */
function git(cwd: string, ...args: string[]): string {
    return execFileSync('git', ['-c', 'protocol.file.allow=always', ...args], {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }).trim();
}

/** 作成者と署名の設定を持つリポジトリとして整える。 */
function configure(repo: string): void {
    git(repo, 'config', 'user.name', 'Test User');
    git(repo, 'config', 'user.email', 'test@example.com');
    git(repo, 'config', 'commit.gpgsign', 'false');
    git(repo, 'config', 'core.autocrlf', 'false');
}

/** ファイルを書いてコミットする。 */
function commitFile(repo: string, name: string, content: string): void {
    writeFileSync(path.join(repo, name), content);
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', `update ${name}`);
}

/** bare のリモートと、それを clone した 2 つの作業リポジトリを作る。 */
function createRemoteWithClones(name: string): { remote: string; work: string; other: string } {
    const dir = path.join(base, name);
    mkdirSync(dir);
    const remote = path.join(dir, 'remote.git');
    git(dir, 'init', '-q', '--bare', '-b', 'main', remote);
    const seed = path.join(dir, 'seed');
    git(dir, 'init', '-q', '-b', 'main', seed);
    configure(seed);
    commitFile(seed, 'README.md', 'seed\n');
    git(seed, 'remote', 'add', 'origin', remote);
    git(seed, 'push', '-q', '-u', 'origin', 'main');
    const work = path.join(dir, 'work');
    const other = path.join(dir, 'other');
    git(dir, 'clone', '-q', remote, work);
    git(dir, 'clone', '-q', remote, other);
    configure(work);
    configure(other);
    return { remote, work, other };
}

const ref = (repoPath: string): GitRepoRef => ({
    root: path.dirname(repoPath),
    path: repoPath,
    relative: path.basename(repoPath),
});

beforeAll(() => {
    base = mkdtempSync(path.join(tmpdir(), 'git-tools-test-'));
});

afterAll(() => {
    exec.dispose();
    rmSync(base, { recursive: true, force: true });
});

describe('discovery', () => {
    it(
        'finds repositories without descending into them',
        async () => {
            const root = path.join(base, 'discovery');
            for (const repo of ['a', 'a/nested', 'b/c']) {
                mkdirSync(path.join(root, repo), { recursive: true });
                git(path.join(root, repo), 'init', '-q');
            }
            mkdirSync(path.join(root, 'plain'));
            const discovery = await exec.discover([root, path.join(base, 'missing')]);
            expect(discovery.repos.map(repo => repo.relative.split(path.sep).join('/'))).toEqual(['a', 'b/c']);
            expect(discovery.roots.map(item => item.resolved === null)).toEqual([false, true]);
        },
        TEST_TIMEOUT_MS
    );
});

describe('pull', () => {
    it(
        'plans, pulls and then reports up to date',
        async () => {
            const { work, other } = createRemoteWithClones('pull');
            commitFile(other, 'a.txt', 'a\n');
            git(other, 'push', '-q');

            const plan = await scanPull(exec, ref(work));
            expect(plan.kind).toBe('pull');
            expect(plan.unpulled).toBe(1);
            expect(plan.hasSubmodules).toBe(false);

            const outcome = await applyPull(exec, ref(work));
            expect(outcome.status).toBe('updated');
            expect(outcome.commits).toBe(1);
            expect(outcome.hasSubmodules).toBe(false);
            expect((await scanPull(exec, ref(work))).kind).toBe('latest');
        },
        TEST_TIMEOUT_MS
    );

    it(
        'skips a dirty working tree and a branch without upstream',
        async () => {
            const { work, other } = createRemoteWithClones('pull-skip');
            commitFile(other, 'a.txt', 'a\n');
            git(other, 'push', '-q');
            writeFileSync(path.join(work, 'README.md'), 'local edit\n');

            const dirty = await scanPull(exec, ref(work));
            expect(dirty.kind).toBe('skipped');
            expect(dirty.issues.map(issue => issue.code)).toContain('not-clean');

            git(work, 'checkout', '-q', '--', 'README.md');
            git(work, 'checkout', '-q', '-b', 'local-only');
            const noUpstream = await scanPull(exec, ref(work));
            expect(noUpstream.kind).toBe('skipped');
            expect(noUpstream.issues.map(issue => issue.code)).toContain('no-upstream');
        },
        TEST_TIMEOUT_MS
    );
});

describe('reset', () => {
    it(
        'does not discard changes that appeared after the check',
        async () => {
            const { work } = createRemoteWithClones('reset');
            const options = { includeUntracked: true, ignoreSubmodules: false };
            writeFileSync(path.join(work, 'README.md'), 'edited\n');

            const plan = await scanReset(exec, ref(work), options);
            expect(plan.kind).toBe('reset');
            writeFileSync(path.join(work, 'new.txt'), 'appeared later\n');

            const skipped = await applyReset(exec, ref(work), options, plan.fingerprint);
            expect(skipped.status).toBe('skipped');
            expect(skipped.issues.map(issue => issue.code)).toEqual(['changed-since-scan']);

            const again = await scanReset(exec, ref(work), options);
            const done = await applyReset(exec, ref(work), options, again.fingerprint);
            expect(done.status).toBe('reset');
            expect(done.hasSubmodules).toBe(false);
            expect(git(work, 'status', '--porcelain')).toBe('');
        },
        TEST_TIMEOUT_MS
    );

    it(
        'detects further edits to an already changed file',
        async () => {
            const { work } = createRemoteWithClones('reset-content');
            const options = { includeUntracked: false, ignoreSubmodules: false };
            writeFileSync(path.join(work, 'README.md'), 'first edit\n');
            const plan = await scanReset(exec, ref(work), options);
            writeFileSync(path.join(work, 'README.md'), 'second edit\n');

            const skipped = await applyReset(exec, ref(work), options, plan.fingerprint);
            expect(skipped.status).toBe('skipped');
            expect(git(work, 'status', '--porcelain')).toBe('M README.md');
        },
        TEST_TIMEOUT_MS
    );

    it(
        'lists the files that will be discarded inside submodules',
        async () => {
            const { remote: subRemote } = createRemoteWithClones('reset-sub');
            const { work: parent } = createRemoteWithClones('reset-parent');
            git(parent, 'submodule', 'add', '-q', subRemote, 'libs/sub');
            git(parent, 'commit', '-q', '-m', 'add submodule');
            const sub = path.join(parent, 'libs', 'sub');
            writeFileSync(path.join(sub, 'README.md'), 'edited inside\n');
            writeFileSync(path.join(sub, 'new.txt'), 'untracked inside\n');

            const options = { includeUntracked: true, ignoreSubmodules: false };
            const plan = await scanReset(exec, ref(parent), options);
            expect(plan.kind).toBe('reset');
            expect(plan.hasSubmodules).toBe(true);
            expect(plan.submoduleMoves).toEqual([]);
            expect(plan.tracked.map(entry => entry.path)).toContain('libs/sub/README.md');
            expect(plan.untracked.map(entry => entry.path)).toContain('libs/sub/new.txt');

            writeFileSync(path.join(sub, 'later.txt'), 'appeared later\n');
            const skipped = await applyReset(exec, ref(parent), options, plan.fingerprint);
            expect(skipped.status).toBe('skipped');
        },
        TEST_TIMEOUT_MS
    );
});

describe('branch cleanup', () => {
    it(
        'finds branches gone from the remote and branches no remote has, tells merged ones, then deletes them',
        async () => {
            const { work, other } = createRemoteWithClones('branch');
            // マージせずにリモートから消したブランチ
            git(work, 'checkout', '-q', '-b', 'feature');
            commitFile(work, 'feature.txt', 'f\n');
            git(work, 'push', '-q', '-u', 'origin', 'feature');
            // マージコミットで取り込んでから消したブランチ
            git(work, 'checkout', '-q', '-b', 'done', 'main');
            commitFile(work, 'done.txt', 'd\n');
            git(work, 'push', '-q', '-u', 'origin', 'done');
            // squash で取り込んでから消したブランチ
            git(work, 'checkout', '-q', '-b', 'squashed', 'main');
            commitFile(work, 'squashed-1.txt', 's1\n');
            commitFile(work, 'squashed-2.txt', 's2\n');
            git(work, 'push', '-q', '-u', 'origin', 'squashed');
            // 一度も push していないブランチ
            git(work, 'checkout', '-q', '-b', 'local', 'main');
            commitFile(work, 'local.txt', 'l\n');
            git(work, 'checkout', '-q', 'main');

            git(other, 'fetch', '-q');
            git(other, 'merge', '-q', '--no-ff', '-m', 'merge done', 'origin/done');
            git(other, 'merge', '-q', '--squash', 'origin/squashed');
            git(other, 'commit', '-q', '-m', 'squash squashed');
            git(other, 'push', '-q', 'origin', 'main');
            git(other, 'push', '-q', 'origin', '--delete', 'feature', 'done', 'squashed');

            const project = await scanBranches(exec, ref(work));
            const repo = project.repos[0];
            expect(repo.kind).toBe('candidates');
            const byName = new Map(repo.candidates.map(candidate => [candidate.name, candidate]));
            expect(byName.get('feature')?.upstream).toBe('refs/remotes/origin/feature');
            expect(byName.get('feature')?.base).toBe('refs/remotes/origin/main');
            expect(byName.get('feature')?.merged).toBe(false);
            expect(byName.get('feature')?.unmergedCommits.map(commit => commit.subject)).toEqual([
                'update feature.txt',
            ]);
            expect(byName.get('done')?.merged).toBe(true);
            expect(byName.get('squashed')?.merged).toBe(true);
            expect(byName.get('local')?.upstream).toBeNull();
            expect(byName.get('local')?.merged).toBe(false);
            expect(byName.has('main')).toBe(false);

            // origin/HEAD が無ければリモートに既定ブランチを問い合わせる
            git(work, 'remote', 'set-head', 'origin', '-d');
            const rescanned = await scanBranches(exec, ref(work));
            expect(
                rescanned.repos[0].candidates.every(candidate => candidate.base === 'refs/remotes/origin/main')
            ).toBe(true);

            const outcome = await applyBranchDeletions(
                exec,
                repo.path,
                repo.candidates.map(candidate => ({ repoPath: repo.path, branch: candidate.name, tip: candidate.tip }))
            );
            expect(outcome.deleted.sort()).toEqual(['done', 'feature', 'local', 'squashed']);
            expect(git(work, 'branch', '--format=%(refname:short)')).toBe('main');
        },
        TEST_TIMEOUT_MS
    );
});

describe('commit', () => {
    it(
        'commits a submodule first and then the reference update in the parent',
        async () => {
            const { remote: subRemote } = createRemoteWithClones('commit-sub');
            const { work: parent } = createRemoteWithClones('commit-parent');
            git(parent, 'submodule', 'add', '-q', subRemote, 'libs/sub');
            git(parent, 'commit', '-q', '-m', 'add submodule');
            const sub = path.join(parent, 'libs', 'sub');
            configure(sub);
            writeFileSync(path.join(sub, 'change.txt'), 'inside submodule\n');

            const options = { ignoreSubmodules: false };
            const project = await scanCommit(exec, ref(parent), options);
            expect(
                project.targets.map(target => [target.subPath?.split(path.sep).join('/') ?? null, target.kind])
            ).toEqual([
                ['libs/sub', 'changes'],
                [null, 'changes'],
            ]);

            const outcomes = await applyCommit(
                exec,
                ref(parent),
                project.targets.map(target => ({
                    path: target.path,
                    message: 'commit test',
                    fingerprint: target.fingerprint,
                })),
                options
            );
            expect(outcomes.map(outcome => outcome.status)).toEqual(['committed', 'committed']);
            expect(outcomes.every(outcome => outcome.hash)).toBe(true);
            expect(git(parent, 'status', '--porcelain')).toBe('');
            expect(git(sub, 'status', '--porcelain')).toBe('');
        },
        TEST_TIMEOUT_MS
    );

    it(
        'does not commit submodule reference updates when submodules are left out',
        async () => {
            const { remote: subRemote } = createRemoteWithClones('commit-ignore-sub');
            const { work: parent } = createRemoteWithClones('commit-ignore-parent');
            git(parent, 'submodule', 'add', '-q', subRemote, 'libs/sub');
            git(parent, 'commit', '-q', '-m', 'add submodule');
            const sub = path.join(parent, 'libs', 'sub');
            configure(sub);
            commitFile(sub, 'moved.txt', 'new commit in submodule\n');
            writeFileSync(path.join(parent, 'README.md'), 'parent edit\n');

            const options = { ignoreSubmodules: true };
            const project = await scanCommit(exec, ref(parent), options);
            expect(project.targets.map(target => target.entries.map(entry => entry.path))).toEqual([['README.md']]);

            const [outcome] = await applyCommit(
                exec,
                ref(parent),
                [{ path: parent, message: 'parent only', fingerprint: project.targets[0].fingerprint }],
                options
            );
            expect(outcome.status).toBe('committed');
            expect(git(parent, 'show', '--name-only', '--format=', 'HEAD')).toBe('README.md');
            expect(git(parent, 'status', '--porcelain')).toBe('M libs/sub');
        },
        TEST_TIMEOUT_MS
    );

    it(
        'skips an item without a message',
        async () => {
            const { work } = createRemoteWithClones('commit-empty');
            writeFileSync(path.join(work, 'README.md'), 'edited\n');
            const project = await scanCommit(exec, ref(work), { ignoreSubmodules: false });
            const [outcome] = await applyCommit(
                exec,
                ref(work),
                [{ path: work, message: '  ', fingerprint: project.targets[0].fingerprint }],
                { ignoreSubmodules: false }
            );
            expect(outcome.status).toBe('skipped');
            expect(outcome.issues.map(issue => issue.code)).toEqual(['no-message']);
        },
        TEST_TIMEOUT_MS
    );
});
