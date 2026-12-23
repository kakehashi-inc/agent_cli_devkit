import { chmod, mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseLoginShellPath, readLoginShellPath } from './loginShellPath';

const START = '__AGENT_CLI_DEVKIT_PATH_START__';
const END = '__AGENT_CLI_DEVKIT_PATH_END__';

describe('parseLoginShellPath', () => {
    it('reads the PATH between the markers and ignores output from startup files', () => {
        const stdout = `Welcome!\n${START}\n/a/bin:/b/bin::/c/bin\n${END}\nbye\n`;
        expect(parseLoginShellPath(stdout)).toEqual(['/a/bin', '/b/bin', '/c/bin']);
    });

    it('uses the last start marker when a startup file echoes the command', () => {
        const stdout = `echo ${START}; printenv PATH\n${START}\n/a/bin\n${END}\n`;
        expect(parseLoginShellPath(stdout)).toEqual(['/a/bin']);
    });

    it('returns an empty list when a marker is missing', () => {
        expect(parseLoginShellPath('/a/bin\n')).toEqual([]);
        expect(parseLoginShellPath(`${START}\n/a/bin\n`)).toEqual([]);
    });
});

describe.skipIf(process.platform === 'win32')('readLoginShellPath', () => {
    let dir: string;

    beforeEach(async () => {
        dir = await mkdtemp(join(tmpdir(), 'login-shell-path-'));
    });

    afterEach(async () => {
        await rm(dir, { recursive: true, force: true });
    });

    async function fakeShell(body: string): Promise<string> {
        const file = join(dir, 'shell');
        await writeFile(file, `#!/bin/sh\n${body}\n`);
        await chmod(file, 0o755);
        return file;
    }

    it('returns the PATH the shell has after its startup files', async () => {
        const shell = await fakeShell('echo "from startup"; PATH=/from/rc:$PATH; export PATH; eval "$2"');
        expect((await readLoginShellPath(shell))[0]).toBe('/from/rc');
    });

    it('starts the shell as an interactive login shell', async () => {
        const shell = await fakeShell(`[ "$1" = -ilc ] && echo ${START} && echo /ok && echo ${END}`);
        expect(await readLoginShellPath(shell)).toEqual(['/ok']);
    });

    it('returns an empty list when the shell is missing or does not finish in time', async () => {
        expect(await readLoginShellPath(join(dir, 'missing'))).toEqual([]);
        const shell = await fakeShell('sleep 10');
        const started = Date.now();
        expect(await readLoginShellPath(shell, 200)).toEqual([]);
        expect(Date.now() - started).toBeLessThan(5000);
    });
});
