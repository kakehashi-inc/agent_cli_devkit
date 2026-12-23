import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, posix } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GROK_OLD_VERSION_CLEANUP_KEYS } from '../../../shared/agents/grok/constants';
import type { CleanupProbe, ProbeEntry } from '../common/cleanup/CleanupProbe';
import type { WslDetector } from '../common/wsl/WslDetector';
import type { GrokCleanupContext } from './grokCleanupRows';
import { findEmbeddedTexts } from './grokEmbeddedText';
import { compareVersions, GROK_OLD_VERSION_CLEANUPS, isMovedAside, oldBinaries } from './grokOldVersions';

const GROK = '/home/me/.grok';
const CURRENT = `${'a'.repeat(63)}1`;
const OLD = `${'b'.repeat(63)}2`;

/** ディレクトリごとのエントリと、リンクの実体を返す Linux の環境。 */
function linuxContext(
    dirs: Record<string, { name: string; type?: ProbeEntry['type']; mtimeMs?: number }[]>,
    links: Record<string, string> = {},
    output = ''
): GrokCleanupContext {
    const probe: Partial<CleanupProbe> = {
        os: 'linux',
        homeDir: async () => '/home/me',
        join: posix.join,
        list: async (dir, match) =>
            (dirs[dir] ?? [])
                .filter(({ name }) => match(name))
                .map(({ name, type = 'file', mtimeMs = 1 }) => ({
                    name,
                    path: posix.join(dir, name),
                    type,
                    size: 1,
                    fileCount: 1,
                    mtimeMs,
                    ownedBySelf: true,
                })),
        realPaths: async paths => paths.map(path => links[path] ?? path),
    };
    const detector: Partial<WslDetector> = { runInDistro: async () => Buffer.from(output) };
    return { env: { kind: 'wsl', distro: 'test' }, probe, detector } as unknown as GrokCleanupContext;
}

const rowNames = async (key: string, context: GrokCleanupContext) =>
    (await GROK_OLD_VERSION_CLEANUPS[key].rows(context)).map(row => row.name).sort();

describe('実行ファイルの名前', () => {
    it('更新で退避された名前を見分ける', () => {
        for (const name of [
            'grok.exe.old',
            'agent.exe.old.12-3.old',
            'grove.exe.stale',
            'gork.exe.stale-1',
            'grok.rollback.bak',
        ]) {
            expect(isMovedAside(name)).toBe(true);
        }
        for (const name of ['grok.exe', 'agent-host.version', 'grok-old', 'stale.exe', 'grok.bak']) {
            expect(isMovedAside(name)).toBe(false);
        }
    });

    it('番号は数値として比べる', () => {
        expect(['2.10.0', '2.9.0.windows.1', '2.9.0'].sort(compareVersions)).toEqual([
            '2.9.0',
            '2.9.0.windows.1',
            '2.10.0',
        ]);
    });

    it('起動に使うファイルを残し、参照先が分からなければ退避分だけを対象にする', () => {
        const names = ['grok', 'grok-1.0.0', 'grok-1.1.0', 'grok-1.2.0', 'agent.old'];
        expect(oldBinaries(names, new Set(['grok-1.1.0']))).toEqual(['agent.old', 'grok-1.0.0']);
        expect(oldBinaries(names, null)).toEqual(['agent.old']);
    });
});

describe('Linux の downloads', () => {
    const downloads = [{ name: 'agent-host-2.0.21-linux-x86_64' }, { name: 'agent-host-2.0.25-linux-x86_64' }];
    const bin = [
        { name: 'agent-host', type: 'other' as const },
        { name: 'grok', type: 'other' as const },
    ];

    it('bin のリンクの実体を残し、ほかの版を対象にする', async () => {
        const target = `${GROK}/downloads/agent-host-2.0.25-linux-x86_64`;
        const context = linuxContext(
            { [`${GROK}/downloads`]: downloads, [`${GROK}/bin`]: bin },
            { [`${GROK}/bin/agent-host`]: target, [`${GROK}/bin/grok`]: target }
        );
        expect(await rowNames(GROK_OLD_VERSION_CLEANUP_KEYS.DOWNLOADS, context)).toEqual([
            'agent-host-2.0.21-linux-x86_64',
        ]);
    });

    it('bin のリンクが downloads を指していなければ、何も対象にしない', async () => {
        const context = linuxContext(
            { [`${GROK}/downloads`]: downloads, [`${GROK}/bin`]: bin },
            { [`${GROK}/bin/agent-host`]: '/opt/grok/agent-host', [`${GROK}/bin/grok`]: '/opt/grok/agent-host' }
        );
        expect(await rowNames(GROK_OLD_VERSION_CLEANUP_KEYS.DOWNLOADS, context)).toEqual([]);
    });
});

describe('Linux の実行環境', () => {
    const dirs = (oldUsedAt: number) => ({
        [`${GROK}/bin`]: [{ name: 'grok', type: 'other' as const }],
        [`${GROK}/runtime`]: [
            { name: CURRENT, type: 'dir' as const, mtimeMs: 10 },
            { name: OLD, type: 'dir' as const, mtimeMs: 5 },
            { name: `.lock-${OLD}`, mtimeMs: oldUsedAt },
        ],
    });
    const links = { [`${GROK}/bin/grok`]: `${GROK}/downloads/agent-host` };
    const key = GROK_OLD_VERSION_CLEANUP_KEYS.RUNTIME;

    it('埋め込まれたものを残し、調べ終えられなければ何も対象にしない', async () => {
        expect(await rowNames(key, linuxContext(dirs(5), links, `${CURRENT}\nSCANNED\n`))).toEqual([OLD]);
        expect(await rowNames(key, linuxContext(dirs(5), links, `${CURRENT}\n`))).toEqual([]);
        expect(await rowNames(key, linuxContext(dirs(5), links, 'SCANNED\n'))).toEqual([]);
    });

    it('最後に使われたものは、埋め込まれていなくても残す', async () => {
        expect(await rowNames(key, linuxContext(dirs(20), links, `${CURRENT}\nSCANNED\n`))).toEqual([]);
    });
});

describe('findEmbeddedTexts', () => {
    let dir: string;

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), 'adk-grok-embedded-test-'));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        rmSync(dir, { recursive: true, force: true });
    });

    it('読み取りの区切りをまたぐ文字列も見つけ、読めないファイルがあれば null を返す', async () => {
        const path = join(dir, 'grok');
        const chunk = 4 * 1024 * 1024;
        writeFileSync(path, Buffer.concat([Buffer.alloc(chunk - 30), Buffer.from(CURRENT), Buffer.alloc(100)]));
        const find = (paths: string[]) =>
            findEmbeddedTexts({ kind: 'native' }, {} as WslDetector, paths, [CURRENT, OLD]);
        expect(await find([path])).toEqual(new Set([CURRENT]));
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        expect(await find([path, join(dir, 'missing')])).toBeNull();
    });
});
