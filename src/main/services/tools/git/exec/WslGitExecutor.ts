import { spawn, type ChildProcess } from 'child_process';
import path from 'path';
import { shellQuotePosix, WSL_CLI_PATH_SETUP } from '../../../../../shared/agents/wsl';
import type { GitDiscovery } from '../../../../../shared/tools/git/types';
import { system32Command } from '../../../../utils/system32Command';
import { stopProcessTree } from '../../../common/cli/stopProcessTree';
import { buildDiscovery, normalizeRootInputs, type RootScan } from './discovery';
import {
    DEFAULT_TIMEOUT_MS,
    GIT_COMMON_ARGS,
    GIT_ENV,
    type GitCommand,
    type GitExecOptions,
    type GitExecResult,
    type GitExecutor,
} from './GitExecutor';

const WSL_EXE = system32Command('wsl.exe');
// 1 件の実行結果の行の先頭。行は「目印 番号 終了コード stdoutのbase64 stderrのbase64」の形。
const FRAME_MARKER = '__AGENT_CLI_DEVKIT_GIT_FRAME__';
// distro の timeout コマンドの設定: 時間切れで TERM を送ってから KILL するまでの秒数と、時間切れの終了コード
const TIMEOUT_KILL_SECONDS = 5;
const TIMEOUT_EXIT_CODE = 124;
// distro の timeout が効くのを待ってからシェルを止めるまでの猶予
const SHELL_TIMEOUT_GRACE_MS = (TIMEOUT_KILL_SECONDS + 10) * 1000;

/** 入力のパスを bash の語にする。先頭の ~ はホームディレクトリとして展開させる。 */
export function shellPathWord(input: string): string {
    if (input === '~') return '"$HOME"';
    if (input.startsWith('~/')) return `"$HOME"/${shellQuotePosix(input.slice(2))}`;
    return shellQuotePosix(input);
}

/**
 * 起点の配下の git リポジトリを探す bash のスクリプト。bash の組み込みの機能だけで再帰し、ディレクトリごとにプロセスを起こさない。
 * 出力は NUL 区切りで、起点ごとに「S<入力の番号>\t<実パス>」（見つからなければ「M<入力の番号>」）と、続けて「R<リポジトリのパス>」を並べる。
 */
export function buildDiscoveryScript(roots: string[]): string {
    const lines = [
        'shopt -s dotglob nullglob',
        '__walk() {',
        '  local d=$1 c',
        '  if [ -d "$d/.git" ]; then printf \'R%s\\0\' "$d"; return; fi',
        '  for c in "$d"/*/; do',
        '    c=${c%/}',
        '    [ -L "$c" ] && continue',
        '    __walk "$c"',
        '  done',
        '}',
    ];
    roots.forEach((root, index) => {
        lines.push(
            `if __r=$(cd -- ${shellPathWord(root)} 2>/dev/null && pwd -P); then ` +
                `printf 'S%s\\t%s\\0' ${index} "$__r"; __walk "$__r"; ` +
                `else printf 'M%s\\0' ${index}; fi`
        );
    });
    return lines.join('\n');
}

/** buildDiscoveryScript の出力を起点ごとの結果にする。 */
export function parseDiscoveryOutput(output: string, roots: string[]): RootScan[] {
    const scans: RootScan[] = roots.map(input => ({ input, resolved: null, repos: [] }));
    let current: RootScan | null = null;
    for (const record of output.split('\0')) {
        if (record.length === 0) continue;
        const kind = record[0];
        const body = record.slice(1);
        if (kind === 'S') {
            const tab = body.indexOf('\t');
            current = scans[Number(body.slice(0, tab))] ?? null;
            if (current) current.resolved = body.slice(tab + 1);
        } else if (kind === 'M') {
            current = null;
        } else if (kind === 'R' && current) {
            current.repos.push(body);
        }
    }
    return scans;
}

interface PendingRun {
    id: number;
    resolve: (result: GitExecResult) => void;
}

/**
 * WSL distro の中で動かし続ける bash（wsl.exe -d <distro> --exec bash -l -s）。
 * 標準入力でスクリプトを 1 件ずつ送り、結果を目印付きの 1 行で受け取る。wsl.exe をコマンドごとに起動する費用を避けるため。
 */
class WslShell {
    private readonly child: ChildProcess;
    private buffer = '';
    private pending: PendingRun | null = null;
    private nextId = 1;
    alive = true;

    constructor(distro: string) {
        this.child = spawn(WSL_EXE, ['-d', distro, '--exec', 'bash', '-l', '-s'], {
            windowsHide: true,
            stdio: ['pipe', 'pipe', 'ignore'],
        });
        this.child.stdout?.setEncoding('latin1');
        this.child.stdout?.on('data', (chunk: string) => this.onData(chunk));
        this.child.on('error', () => this.terminate('WSL shell failed to start'));
        this.child.on('close', () => this.terminate('WSL shell exited'));
        this.child.stdin?.on('error', () => undefined);
        const exports = Object.entries(GIT_ENV)
            .map(([key, value]) => `${key}=${shellQuotePosix(value)}`)
            .join(' ');
        this.child.stdin?.write(
            `set +e; ${WSL_CLI_PATH_SETUP}; export ${exports}\n` +
                `__o=$(mktemp); __e=$(mktemp); trap 'rm -f "$__o" "$__e"' EXIT\n`
        );
    }

    /** スクリプトを実行する。同時に 1 件だけ受け付ける（呼び出し側で順番に呼ぶ）。 */
    run(script: string): Promise<GitExecResult> {
        return new Promise(resolve => {
            if (!this.alive) {
                resolve({ code: null, stdout: '', stderr: 'WSL shell is not running' });
                return;
            }
            const id = this.nextId++;
            this.pending = { id, resolve };
            this.child.stdin?.write(
                `(\n${script}\n) >"$__o" 2>"$__e" </dev/null; __rc=$?; ` +
                    `printf '\\n${FRAME_MARKER} %s %s ' ${id} "$__rc"; base64 -w0 <"$__o"; printf ' '; ` +
                    `base64 -w0 <"$__e"; printf '\\n'\n`
            );
        });
    }

    private onData(chunk: string): void {
        this.buffer += chunk;
        let newline = this.buffer.indexOf('\n');
        while (newline >= 0) {
            const line = this.buffer.slice(0, newline).replace(/\r$/, '');
            this.buffer = this.buffer.slice(newline + 1);
            if (line.startsWith(`${FRAME_MARKER} `)) this.onFrame(line);
            newline = this.buffer.indexOf('\n');
        }
    }

    private onFrame(line: string): void {
        const [, id, rc, out = '', err = ''] = line.split(' ');
        const pending = this.pending;
        if (!pending || pending.id !== Number(id)) return;
        this.pending = null;
        pending.resolve({
            code: Number(rc),
            stdout: Buffer.from(out, 'base64').toString('utf8'),
            stderr: Buffer.from(err, 'base64').toString('utf8'),
        });
    }

    /** シェルを止め、実行中のものには reason を返す。 */
    terminate(reason: string): void {
        if (this.alive) {
            this.alive = false;
            stopProcessTree(this.child);
        }
        const pending = this.pending;
        this.pending = null;
        pending?.resolve({ code: null, stdout: '', stderr: reason });
    }
}

/**
 * WSL distro の中で git / gh を実行する。1 本の常駐シェルで順番に実行するため、並列に使う場合は実行器を複数作る。
 * タイムアウトと中止ではシェルごと止め、次の実行で新しいシェルを起動する。
 */
export class WslGitExecutor implements GitExecutor {
    readonly path = path.posix;
    private shell: WslShell | null = null;
    private queue: Promise<unknown> = Promise.resolve();

    constructor(private readonly distro: string) {}

    /** bash のスクリプトを実行する（結果は終了コードと出力）。 */
    script(script: string, options: GitExecOptions = {}): Promise<GitExecResult> {
        const task = this.queue.then(() => this.runNow(script, options));
        this.queue = task.catch(() => undefined);
        return task;
    }

    private runNow(script: string, options: GitExecOptions): Promise<GitExecResult> {
        if (options.signal?.aborted) return Promise.resolve({ code: null, stdout: '', stderr: 'cancelled' });
        if (!this.shell || !this.shell.alive) this.shell = new WslShell(this.distro);
        const shell = this.shell;
        const timer = setTimeout(() => shell.terminate('timeout'), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
        const onAbort = () => shell.terminate('cancelled');
        options.signal?.addEventListener('abort', onAbort, { once: true });
        return shell.run(script).finally(() => {
            clearTimeout(timer);
            options.signal?.removeEventListener('abort', onAbort);
        });
    }

    git(cwd: string, args: string[], options?: GitExecOptions): Promise<GitExecResult> {
        return this.command(cwd, 'git', [...GIT_COMMON_ARGS, ...args], options);
    }

    /**
     * cwd で git / gh を実行する。シェルを止めても distro 側のプロセスが残らないよう、タイムアウトは distro の
     * timeout コマンドで先に効かせ（終了コード 124）、シェルを止めるのはそれでも終わらない場合だけにする。
     */
    async command(
        cwd: string | null,
        command: GitCommand,
        args: string[],
        options: GitExecOptions = {}
    ): Promise<GitExecResult> {
        const dir = cwd === null ? '~' : shellQuotePosix(cwd);
        const line = [command, ...args].map(shellQuotePosix).join(' ');
        const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        const seconds = Math.max(1, Math.ceil(timeoutMs / 1000));
        const limited =
            `if command -v timeout >/dev/null 2>&1; then exec timeout -k ${TIMEOUT_KILL_SECONDS} ${seconds} ${line}; ` +
            `else exec ${line}; fi`;
        const result = await this.script(`cd -- ${dir} && { ${limited}; }`, {
            ...options,
            timeoutMs: timeoutMs + SHELL_TIMEOUT_GRACE_MS,
        });
        if (result.code === TIMEOUT_EXIT_CODE && !result.stderr.trim()) return { ...result, stderr: 'timeout' };
        return result;
    }

    async discover(roots: string[], signal?: AbortSignal): Promise<GitDiscovery> {
        const inputs = normalizeRootInputs(roots);
        if (inputs.length === 0) return buildDiscovery([], [], this.path);
        const result = await this.script(buildDiscoveryScript(inputs), { signal, timeoutMs: 10 * 60_000 });
        const warnings = result.code === 0 ? [] : [result.stderr.trim() || 'discovery failed'];
        return buildDiscovery(parseDiscoveryOutput(result.stdout, inputs), warnings, this.path);
    }

    async dirsExist(paths: string[]): Promise<boolean[]> {
        if (paths.length === 0) return [];
        const checks = paths
            .map(input => `if [ -d ${shellPathWord(input.trim())} ]; then printf 1; else printf 0; fi`)
            .join('; ');
        const result = await this.script(checks);
        return paths.map((_, index) => result.stdout[index] === '1');
    }

    async filesExist(paths: string[]): Promise<boolean[]> {
        if (paths.length === 0) return [];
        const checks = paths
            .map(target => `if [ -f ${shellQuotePosix(target)} ]; then printf 1; else printf 0; fi`)
            .join('; ');
        const result = await this.script(checks);
        return paths.map((_, index) => result.stdout[index] === '1');
    }

    dispose(): void {
        this.shell?.terminate('disposed');
        this.shell = null;
    }
}
