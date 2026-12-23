import { spawn } from 'child_process';
import { userInfo } from 'os';
import { delimiter } from 'path';

// The shell prints PATH between these lines, so output from the user's startup files is left out.
const START_MARKER = '__AGENT_CLI_DEVKIT_PATH_START__';
const END_MARKER = '__AGENT_CLI_DEVKIT_PATH_END__';
const READ_SCRIPT = `echo ${START_MARKER}; printenv PATH; echo ${END_MARKER}`;
const READ_TIMEOUT_MS = 15_000;
// Upper limit of the output kept while reading (startup files may print a lot).
const MAX_OUTPUT_BYTES = 1024 * 1024;

let entries: Promise<string[]> | null = null;

/** The PATH entries printed between the markers, or an empty list when a marker is missing. */
export function parseLoginShellPath(stdout: string): string[] {
    const start = stdout.lastIndexOf(`${START_MARKER}\n`);
    const end = stdout.indexOf(END_MARKER, start);
    if (start < 0 || end < 0) return [];
    return stdout
        .slice(start + START_MARKER.length + 1, end)
        .trim()
        .split(delimiter)
        .filter(entry => entry.length > 0);
}

/** The user's login shell: SHELL, else the account's shell, else /bin/sh. */
function userShell(): string {
    if (process.env.SHELL) return process.env.SHELL;
    try {
        return userInfo().shell || '/bin/sh';
    } catch {
        return '/bin/sh';
    }
}

/**
 * Run the shell as an interactive login shell, so that it reads the same startup files as a terminal, and
 * return the PATH it ends up with. Returns an empty list when the shell fails, times out, or prints no PATH.
 * The shell runs in its own process group, which is stopped as a whole on timeout.
 */
export function readLoginShellPath(shell: string, timeoutMs = READ_TIMEOUT_MS): Promise<string[]> {
    return new Promise(resolve => {
        const chunks: Buffer[] = [];
        let size = 0;
        let settled = false;
        const finish = (result: string[]) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(result);
        };
        const child = spawn(shell, ['-ilc', READ_SCRIPT], {
            stdio: ['ignore', 'pipe', 'ignore'],
            detached: true,
            env: process.env,
        });
        const stop = () => {
            try {
                if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
            } catch {
                child.kill('SIGKILL');
            }
            finish([]);
        };
        const timer = setTimeout(stop, timeoutMs);
        child.stdout?.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_OUTPUT_BYTES) {
                stop();
                return;
            }
            chunks.push(chunk);
        });
        child.on('error', () => finish([]));
        child.on('close', () => finish(parseLoginShellPath(Buffer.concat(chunks).toString('utf8'))));
    });
}

/**
 * Start reading the PATH of the user's login shell, once per app run. Apps started from the Finder, the Dock,
 * or a desktop launcher do not run the shell startup files, so folders those files add to PATH are missing
 * from the inherited PATH. Does nothing on Windows.
 */
export function loadLoginShellPath(): void {
    if (process.platform === 'win32' || entries !== null) return;
    entries = readLoginShellPath(userShell());
}

/**
 * The PATH entries read by loadLoginShellPath.
 * Empty when the read has not been started, failed, or the platform is Windows.
 */
export function loginShellPathEntries(): Promise<string[]> {
    return entries ?? Promise.resolve([]);
}
