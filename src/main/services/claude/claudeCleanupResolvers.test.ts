import { describe, expect, it } from 'vitest';
import {
    currentVersions,
    isClaudeTempFileName,
    isClaudeTempRootFileName,
    isFetchedCacheName,
    isHeapDumpName,
    isPluginSetAsideName,
    isSettingsBackupName,
} from './claudeCleanupResolvers';

const SESSION = '11111111-aaaa-4aaa-8aaa-000000000001';

describe('isClaudeTempFileName', () => {
    it.each([
        'claude-pdf-aB3dE6',
        'claude-upload-aB3dE6',
        `claude-paste-${'a'.repeat(32)}`,
        'cc-history-prefetch-12345',
        `claude-runner-fetch-${SESSION}`,
        'claude-seed-index-120-abc',
        'claude-seed-admin-120-k3-abc',
        'claude-ssh-config-Xy12ab',
        'claude-pwd-ps-1a2b',
        'claude-1a2b-cwd',
        'claude-chrome-screenshots-aB3dE6',
        'claude-settings-0f3a.json',
    ])('%s は一時物', name => {
        expect(isClaudeTempFileName(name)).toBe(true);
    });

    it.each(['claude', 'claude-1000', 'claude-pdf-toolkit', 'claude-notes.md', 'my-claude-1a2b-cwd', 'cc-daemon-1000'])(
        '%s は一時物ではない',
        name => {
            expect(isClaudeTempFileName(name)).toBe(false);
        }
    );
});

describe('ファイル名の判定', () => {
    it('Claude Code の名前が付かない一時物は、一時ルートの中だけで見分ける', () => {
        for (const name of ['srt-1a2b', 'plugin-tool-staging']) {
            expect(isClaudeTempRootFileName(name)).toBe(true);
            expect(isClaudeTempFileName(name)).toBe(false);
        }
        expect(isClaudeTempRootFileName('bundled-skills')).toBe(false);
    });

    it('設定の控えに、設定そのものとこのアプリの控えを含めない', () => {
        expect(isSettingsBackupName('settings.json.doctor-backup-20260722')).toBe(true);
        for (const name of ['settings.json', 'settings.json.bak', 'settings.local.json']) {
            expect(isSettingsBackupName(name)).toBe(false);
        }
    });

    it('ヒープダンプはセッション ID のものだけ', () => {
        expect(isHeapDumpName(`${SESSION}.heapsnapshot`)).toBe(true);
        expect(isHeapDumpName(`${SESSION}-diagnostics.json`)).toBe(true);
        expect(isHeapDumpName('Heap-20260101-000000-1-0.heapsnapshot')).toBe(false);
        expect(isHeapDumpName('app-diagnostics.json')).toBe(false);
    });

    it('取得し直せる写しに、設定・導入の記録・承認の記録を含めない', () => {
        expect(isFetchedCacheName('plugin-directory-cache-v2.json')).toBe(true);
        expect(isFetchedCacheName('policy-limits.json.stamp.json')).toBe(true);
        for (const name of [
            'settings.json',
            'installed_plugins.json',
            'known_marketplaces.json',
            'remote-settings-consent.json',
            '.credentials.json',
        ]) {
            expect(isFetchedCacheName(name)).toBe(false);
        }
    });

    it('プラグインの控えに、導入の記録そのものを含めない', () => {
        expect(isPluginSetAsideName('installed_plugins.set-aside.2026-12-01.ab12.json')).toBe(true);
        expect(isPluginSetAsideName('installed_plugins.unreadable.2026-12-01.ab12.kept')).toBe(true);
        expect(isPluginSetAsideName('.set-aside')).toBe(true);
        expect(isPluginSetAsideName('installed_plugins.json')).toBe(false);
    });
});

describe('currentVersions', () => {
    const version = (name: string, size: number) => ({ name, size, realPath: `/v/${name}` });

    it('最も新しい版を残す', () => {
        expect([...currentVersions([version('2.1.99', 1), version('2.1.100', 2)], [])]).toEqual(['2.1.100']);
    });

    it('リンクの指す先の版と、大きさの同じ複製の元の版も残す', () => {
        const versions = [version('2.1.1', 1), version('2.1.2', 2), version('2.1.3', 3)];
        expect(currentVersions(versions, [{ realPath: '/v/2.1.1', copySize: null }])).toEqual(
            new Set(['2.1.1', '2.1.3'])
        );
        expect(currentVersions(versions, [{ realPath: '/bin/claude.exe', copySize: 2 }])).toEqual(
            new Set(['2.1.2', '2.1.3'])
        );
    });

    it('版が無ければ何も返さない', () => {
        expect(currentVersions([], [{ realPath: null, copySize: 1 }]).size).toBe(0);
    });
});
