import { spawn } from 'child_process';
import type { Dirent } from 'fs';
import { readdir, realpath, stat } from 'fs/promises';
import { homedir } from 'os';
import path from 'path';
import type { GitDiscovery } from '../../../../../shared/tools/git/types';
import { nativeCliEnvironment } from '../../../common/cli/nativeCliEnvironment';
import { stopProcessTree } from '../../../common/cli/stopProcessTree';
import { buildDiscovery, normalizeRootInputs, type RootScan } from './discovery';
import {
    DEFAULT_TIMEOUT_MS,
    expandHome,
    GIT_COMMON_ARGS,
    GIT_ENV,
    type GitCommand,
    type GitExecOptions,
    type GitExecResult,
    type GitExecutor,
} from './GitExecutor';

// 出力の上限（stdout と stderr の合計）。超えたらプロセスを止める。
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/** ホスト OS で git / gh を実行する。コマンドごとにプロセスを起動するため、同時に複数の実行を受け付ける。 */
export class NativeGitExecutor implements GitExecutor {
    readonly path = path;
    private environment: Promise<NodeJS.ProcessEnv> | null = null;

    private env(): Promise<NodeJS.ProcessEnv> {
        if (!this.environment) {
            this.environment = nativeCliEnvironment().then(base => ({ ...base, ...GIT_ENV }));
        }
        return this.environment;
    }

    git(cwd: string, args: string[], options?: GitExecOptions): Promise<GitExecResult> {
        return this.command(cwd, 'git', [...GIT_COMMON_ARGS, ...args], options);
    }

    async command(
        cwd: string | null,
        command: GitCommand,
        args: string[],
        options: GitExecOptions = {}
    ): Promise<GitExecResult> {
        const env = await this.env();
        return new Promise(resolve => {
            if (options.signal?.aborted) {
                resolve({ code: null, stdout: '', stderr: 'cancelled' });
                return;
            }
            let child: ReturnType<typeof spawn>;
            try {
                child = spawn(command, args, {
                    cwd: cwd ?? homedir(),
                    env,
                    windowsHide: true,
                    stdio: ['ignore', 'pipe', 'pipe'],
                });
            } catch (error) {
                resolve({ code: null, stdout: '', stderr: String(error) });
                return;
            }
            const stdout: Buffer[] = [];
            const stderr: Buffer[] = [];
            let size = 0;
            let stopped: string | null = null;
            let settled = false;
            const stop = (reason: string) => {
                if (stopped !== null || settled) return;
                stopped = reason;
                stopProcessTree(child);
            };
            const timer = setTimeout(() => stop('timeout'), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
            const onAbort = () => stop('cancelled');
            options.signal?.addEventListener('abort', onAbort, { once: true });
            const collect = (chunks: Buffer[]) => (chunk: Buffer) => {
                size += chunk.length;
                if (size > MAX_OUTPUT_BYTES) {
                    stop('output too large');
                    return;
                }
                chunks.push(chunk);
            };
            child.stdout?.on('data', collect(stdout));
            child.stderr?.on('data', collect(stderr));
            const finish = (code: number | null, error?: string) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                options.signal?.removeEventListener('abort', onAbort);
                const err = Buffer.concat(stderr).toString('utf8');
                resolve({
                    code: stopped === null ? code : null,
                    stdout: Buffer.concat(stdout).toString('utf8'),
                    stderr: stopped ?? error ?? err,
                });
            };
            child.on('error', error => finish(null, String(error)));
            child.on('close', code => finish(code));
        });
    }

    async discover(roots: string[], signal?: AbortSignal): Promise<GitDiscovery> {
        const warnings: string[] = [];
        const scans: RootScan[] = [];
        for (const input of normalizeRootInputs(roots)) {
            const expanded = expandHome(input, homedir(), path.join);
            let resolved: string | null = null;
            if (path.isAbsolute(expanded)) {
                try {
                    const real = await realpath(expanded);
                    if ((await stat(real)).isDirectory()) resolved = real;
                } catch {
                    resolved = null;
                }
            }
            const repos: string[] = [];
            if (resolved !== null) await walk(resolved, repos, warnings, signal);
            scans.push({ input, resolved, repos });
        }
        return buildDiscovery(scans, warnings, path);
    }

    async dirsExist(paths: string[]): Promise<boolean[]> {
        return Promise.all(
            paths.map(async input => {
                const expanded = expandHome(input.trim(), homedir(), path.join);
                if (!path.isAbsolute(expanded)) return false;
                try {
                    return (await stat(expanded)).isDirectory();
                } catch {
                    return false;
                }
            })
        );
    }

    async filesExist(paths: string[]): Promise<boolean[]> {
        return Promise.all(
            paths.map(async target => {
                try {
                    return (await stat(target)).isFile();
                } catch {
                    return false;
                }
            })
        );
    }

    dispose(): void {
        // コマンドごとにプロセスを起動するため、解放する資源は無い。
    }
}

/**
 * dir の配下から git リポジトリ（.git ディレクトリを持つディレクトリ）を探す。
 * リポジトリを見つけたらその配下には降りず、シンボリックリンクはたどらない。読めないディレクトリは warnings に記録する。
 */
async function walk(dir: string, repos: string[], warnings: string[], signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return;
    let entries: Dirent[];
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code ?? 'EIO';
        warnings.push(`${dir} (${code})`);
        return;
    }
    if (entries.some(entry => entry.name === '.git' && entry.isDirectory())) {
        repos.push(dir);
        return;
    }
    for (const entry of entries) {
        if (entry.isDirectory()) await walk(path.join(dir, entry.name), repos, warnings, signal);
    }
}
