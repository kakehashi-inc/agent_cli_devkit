// ミラー複製: リポジトリのすべての ref を別のリモートへ複製する（GitHub に新規作成してから複製することもできる）
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { githubHttpsUrl, isValidGithubRepoPath, isValidRemoteUrl } from '../../../../../shared/tools/git/remoteUrl';
import type {
    GitGhStatus,
    GitMirrorRequest,
    GitMirrorResult,
    GitMirrorStep,
} from '../../../../../shared/tools/git/types';
import { firstLine, NETWORK_TIMEOUT_MS, type GitExecutor } from '../exec/GitExecutor';
import type { GitRunContext } from '../GitRunContext';

// 一時ディレクトリの名前の先頭
const TEMP_PREFIX = 'agent-cli-devkit-mirror-';

/** 一時ディレクトリを作る場所（OS の一時ディレクトリ）。 */
export function mirrorTempRoot(): string {
    return tmpdir();
}

/** 一時ディレクトリを中身ごと削除する（失敗しても reject しない）。 */
async function removeTempDir(target: string): Promise<void> {
    try {
        await rm(target, { recursive: true, force: true, maxRetries: 3 });
    } catch (error) {
        console.warn('Failed to remove the mirror temporary directory:', error);
    }
}

/** gh（GitHub CLI）が使えるか、GitHub に認証済みかを調べる。 */
export async function checkGh(exec: GitExecutor): Promise<GitGhStatus> {
    const version = await exec.command(null, 'gh', ['--version']);
    if (version.code !== 0) return { installed: false, authenticated: false, detail: firstLine(version) };
    const auth = await exec.command(null, 'gh', ['auth', 'status']);
    const detail = (auth.stderr + auth.stdout).trim();
    return { installed: true, authenticated: auth.code === 0, detail };
}

/** 作成するリポジトリの 'owner/name'。 */
function githubRepoPath(request: GitMirrorRequest): string {
    return `${request.github.owner.trim()}/${request.github.name.trim()}`;
}

/**
 * ミラー複製を実行する。複製元を一時ディレクトリへ clone --mirror し、複製先へ push --mirror する。
 * mode = github のときは、先に gh repo create で複製先を作る。一時ディレクトリは keepTemp でなければ最後に削除する。
 */
export async function runMirror(
    exec: GitExecutor,
    request: GitMirrorRequest,
    ctx: GitRunContext
): Promise<GitMirrorResult> {
    const options = { signal: ctx.signal, timeoutMs: NETWORK_TIMEOUT_MS * 2 };
    const fail = (failedStep: GitMirrorStep | null, detail: string, toUrl = ''): GitMirrorResult => ({
        ok: false,
        failedStep,
        detail,
        toUrl,
        keptTempDir: null,
        cancelled: ctx.cancelled,
    });

    if (!isValidRemoteUrl(request.fromUrl)) return fail(null, `invalid url: ${request.fromUrl}`);
    let toUrl = request.toUrl.trim();
    if (request.mode === 'github') {
        const repoPath = githubRepoPath(request);
        if (!isValidGithubRepoPath(repoPath)) return fail(null, `invalid repository name: ${repoPath}`);
        ctx.log('create-repo');
        const args = ['repo', 'create', repoPath, request.github.visibility === 'public' ? '--public' : '--private'];
        if (request.github.description.trim()) args.push('--description', request.github.description.trim());
        const created = await exec.command(null, 'gh', args, options);
        if (created.code !== 0) return fail('create-repo', firstLine(created));
        toUrl = githubHttpsUrl(repoPath);
    } else if (!isValidRemoteUrl(toUrl)) {
        return fail(null, `invalid url: ${toUrl}`);
    }

    let tempDir: string;
    try {
        tempDir = await mkdtemp(path.join(mirrorTempRoot(), TEMP_PREFIX));
    } catch (error) {
        return fail('clone', String(error), toUrl);
    }
    const repoDir = path.join(tempDir, 'repo.git');
    let result: GitMirrorResult;
    ctx.log('clone');
    const cloned = await exec.git(tempDir, ['clone', '--mirror', request.fromUrl, repoDir], options);
    if (cloned.code !== 0) {
        result = fail('clone', firstLine(cloned), toUrl);
    } else {
        ctx.log('push');
        const pushed = await exec.git(repoDir, ['push', '--mirror', toUrl], options);
        result =
            pushed.code !== 0
                ? fail('push', firstLine(pushed), toUrl)
                : { ok: true, failedStep: null, detail: '', toUrl, keptTempDir: null, cancelled: false };
    }

    if (request.keepTemp) {
        result.keptTempDir = tempDir;
    } else {
        ctx.log('cleanup');
        await removeTempDir(tempDir);
    }
    return result;
}
