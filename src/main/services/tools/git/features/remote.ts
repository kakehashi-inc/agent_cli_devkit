// リモートURL管理: リモートとサブモジュールの URL の一覧と置換
import { isValidRemoteUrl } from '../../../../../shared/tools/git/remoteUrl';
import type {
    GitRemoteChange,
    GitRemoteEntry,
    GitRemoteOutcome,
    GitRemoteRepo,
    GitRepoRef,
} from '../../../../../shared/tools/git/types';
import { firstLine, type GitExecutor } from '../exec/GitExecutor';
import { parseConfigEntries } from '../gitParsers';
import { hasGitmodules } from '../gitRepoOps';

/** .gitmodules の git config -z --get-regexp の出力からサブモジュール（名前・パス・URL）を取り出す。 */
export function parseGitmodules(output: string): GitRemoteEntry[] {
    const byName = new Map<string, { path: string | null; url: string | null }>();
    for (const { key, value } of parseConfigEntries(output)) {
        const matched = /^submodule\.(.+)\.(path|url)$/.exec(key);
        if (!matched) continue;
        const item = byName.get(matched[1]) ?? { path: null, url: null };
        if (matched[2] === 'path') item.path = value;
        else item.url = value;
        byName.set(matched[1], item);
    }
    return [...byName.entries()]
        .filter(([, item]) => item.url !== null)
        .map(([name, item]) => ({ kind: 'submodule', name, path: item.path, url: item.url ?? '' }));
}

/** リポジトリ 1 つのリモートとサブモジュールの URL を読む。 */
export async function scanRemote(exec: GitExecutor, repo: GitRepoRef): Promise<GitRemoteRepo> {
    const entries: GitRemoteEntry[] = [];
    const issues: GitRemoteRepo['issues'] = [];
    // 該当するキーが無い場合の終了コードは 1
    const remotes = await exec.git(repo.path, ['config', '-z', '--local', '--get-regexp', '^remote\\..*\\.url$']);
    if (remotes.code === 0) {
        for (const { key, value } of parseConfigEntries(remotes.stdout)) {
            entries.push({ kind: 'remote', name: key.slice('remote.'.length, -'.url'.length), path: null, url: value });
        }
    } else if (remotes.code !== 1) {
        issues.push({ code: 'remote-config-failed', detail: firstLine(remotes) });
    }

    if (await hasGitmodules(exec, repo.path)) {
        const modules = await exec.git(repo.path, [
            'config',
            '-z',
            '-f',
            '.gitmodules',
            '--get-regexp',
            '^submodule\\..*\\.(path|url)$',
        ]);
        if (modules.code === 0) entries.push(...parseGitmodules(modules.stdout));
        else if (modules.code !== 1) issues.push({ code: 'remote-config-failed', detail: firstLine(modules) });
    }
    return { repo, entries, issues };
}

/** 変更前の URL を今の設定から読む。 */
async function currentUrl(exec: GitExecutor, change: GitRemoteChange): Promise<string | null> {
    const args =
        change.kind === 'remote'
            ? ['config', '--local', '--get', `remote.${change.name}.url`]
            : ['config', '-f', '.gitmodules', '--get', `submodule.${change.name}.url`];
    const result = await exec.git(change.repoPath, args);
    return result.code === 0 ? result.stdout.replace(/\r?\n$/, '') : null;
}

/**
 * リポジトリ 1 つの URL を変更する。確認した時から URL が変わっていれば変更しない。
 * サブモジュールの URL を変えた場合は、最後に submodule sync --recursive で .git/config へ反映する。
 */
export async function applyRemoteChanges(exec: GitExecutor, changes: GitRemoteChange[]): Promise<GitRemoteOutcome[]> {
    const outcomes: GitRemoteOutcome[] = [];
    const changedSubmodules: GitRemoteOutcome[] = [];
    for (const change of changes) {
        if (!isValidRemoteUrl(change.to)) {
            outcomes.push({ change, ok: false, issue: { code: 'invalid-url', params: { url: change.to } } });
            continue;
        }
        if ((await currentUrl(exec, change)) !== change.from) {
            outcomes.push({ change, ok: false, issue: { code: 'changed-since-scan' } });
            continue;
        }
        const args =
            change.kind === 'remote'
                ? ['remote', 'set-url', change.name, change.to]
                : ['submodule', 'set-url', '--', change.path ?? change.name, change.to];
        const result = await exec.git(change.repoPath, args);
        const outcome: GitRemoteOutcome = {
            change,
            ok: result.code === 0,
            issue: result.code === 0 ? null : { code: 'set-url-failed', detail: firstLine(result) },
        };
        outcomes.push(outcome);
        if (outcome.ok && change.kind === 'submodule') changedSubmodules.push(outcome);
    }

    if (changedSubmodules.length > 0) {
        const repoPath = changedSubmodules[0].change.repoPath;
        const synced = await exec.git(repoPath, ['submodule', 'sync', '--recursive']);
        if (synced.code !== 0) {
            for (const outcome of changedSubmodules) {
                outcome.issue = { code: 'submodule-sync-failed', detail: firstLine(synced) };
            }
        }
    }
    return outcomes;
}
