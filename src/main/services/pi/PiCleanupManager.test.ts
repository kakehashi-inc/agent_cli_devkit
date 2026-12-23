import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { dirname, join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentEnvironment } from '../../../shared/agents/types';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import type { WslDetector } from '../common/wsl/WslDetector';
import { PiCleanupManager } from './PiCleanupManager';
import { parsePiCurrentVersion } from './piInstallCleanup';

const ENV: AgentEnvironment = { kind: 'native' };
const OUTPUT = 'pi-bash-0123456789abcdef.log';

let root: string;
let temp: string;
let install: string;
let manager: PiCleanupManager;

function put(path: string, content = 'x'): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
}

const childNames = async (key: string) =>
    ((await manager.scan(ENV)).candidates.find(item => item.key === key)?.children ?? [])
        .map(child => child.name)
        .sort();

beforeEach(() => {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), 'adk-pi-cleanup-test-')));
    const home = join(root, 'home');
    temp = join(root, 'temp');
    install = join(home, '.pi', 'agent', 'install');
    mkdirSync(home);
    mkdirSync(temp);
    vi.stubEnv('USERPROFILE', home);
    vi.stubEnv('HOME', home);
    for (const name of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(name, temp);
    // 向けられなければ、実際のホームに触らないように止める。
    if (homedir() !== home || tmpdir() !== temp) throw new Error('The home directory could not be redirected');
    manager = new PiCleanupManager({} as WslDetector, {} as AgentCliRunner);
});

afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
});

describe('parsePiCurrentVersion', () => {
    it('版の番号だけを受け付ける', () => {
        expect(parsePiCurrentVersion(Buffer.from('1.11.0\n'))).toBe('1.11.0');
        expect(parsePiCurrentVersion(Buffer.from('1.11.0-beta.1+build.2'))).toBe('1.11.0-beta.1+build.2');
        for (const text of ['', 'latest', '1.11', '1.11.0\n1.10.0', '../1.11.0']) {
            expect(parsePiCurrentVersion(Buffer.from(text))).toBeNull();
        }
        expect(parsePiCurrentVersion(null)).toBeNull();
    });
});

describe('旧バージョンの本体', () => {
    beforeEach(() => {
        for (const name of ['1.9.0', '1.10.0', '1.11.0', 'notes']) put(join(install, 'releases', name, 'pi.js'));
    });

    it('使っている版と版でない名前を除いて消す', async () => {
        put(join(install, 'current-version'), '1.11.0\n');
        expect(await childNames('old-releases')).toEqual(['1.10.0', '1.9.0']);
        const report = await manager.deleteSelected(ENV, { dirs: ['old-releases'], childSelections: {} });
        expect(report.skipped).toBeUndefined();
        expect(readdirSync(join(install, 'releases')).sort()).toEqual(['1.11.0', 'notes']);
        expect(existsSync(join(install, 'current-version'))).toBe(true);
    });

    it.each([
        ['ファイルが無い', null],
        ['番号の形でない', 'latest'],
        ['その版のフォルダーが無い', '1.12.0\n'],
    ])('使っている版を特定できなければ何も対象にしない（%s）', async (_reason, content) => {
        if (content !== null) put(join(install, 'current-version'), content);
        expect(await childNames('old-releases')).toEqual([]);
        await manager.deleteSelected(ENV, { dirs: ['old-releases'], childSelections: { 'old-releases': ['1.9.0'] } });
        expect(readdirSync(join(install, 'releases'))).toHaveLength(4);
    });
});

describe('更新の作業フォルダーと一時ファイル', () => {
    it('対象の名前だけを消す', async () => {
        put(join(install, 'staging', 'update-aB3xY9', 'package.json'));
        put(join(install, 'staging', 'keep', 'file'));
        put(join(temp, OUTPUT));
        put(join(temp, 'pi-editor-aB3xY9', 'prompt.md'));
        put(join(temp, 'pi-notes.txt'));
        expect(await childNames('update-staging')).toEqual(['update-aB3xY9']);
        expect(await childNames('temp-files')).toEqual([OUTPUT, 'pi-editor-aB3xY9']);

        const report = await manager.deleteSelected(ENV, {
            dirs: ['update-staging', 'temp-files'],
            childSelections: {},
        });
        expect(report.skipped).toBeUndefined();
        expect(readdirSync(join(install, 'staging'))).toEqual(['keep']);
        expect(readdirSync(temp)).toEqual(['pi-notes.txt']);
    });

    it('すべての項目が初期状態で選ばれず、場所を持つ', async () => {
        const { candidates } = await manager.scan(ENV);
        expect(candidates.filter(item => item.defaultChecked || !item.location)).toEqual([]);
    });
});
