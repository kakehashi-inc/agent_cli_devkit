import { describe, expect, it } from 'vitest';
import { compareVersions, parseVersion, versionStateOf } from './version';

describe('parseVersion', () => {
    it.each([
        ['2.1.356 (Claude Code)', '2.1.356'],
        ['codex-cli 0.179.0', '0.179.0'],
        ['1.6.2\n', '1.6.2'],
        ['grok 1.0.112 (87734434fd21)', '1.0.112'],
        ['opencode v2.6.6', '2.6.6'],
        ['rust-v0.180.0', '0.180.0'],
        ['0.151.0-alpha.2', '0.151.0-alpha.2'],
    ])('%s から版を取り出す', (text, expected) => {
        expect(parseVersion(text)).toBe(expected);
    });

    it('版が無ければ null を返す', () => {
        expect(parseVersion('<html>error</html>')).toBeNull();
    });
});

describe('compareVersions', () => {
    it.each([
        ['1.9.0', '1.10.0'],
        ['0.99.9', '1.0.0'],
        ['1.0.0-alpha.2', '1.0.0-alpha.10'],
        ['1.0.0-alpha', '1.0.0-alpha.1'],
        ['1.0.0-1', '1.0.0-alpha'],
        ['1.0.0-beta.1', '1.0.0'],
    ])('%s は %s より古い', (older, newer) => {
        expect(compareVersions(older, newer)).toBeLessThan(0);
        expect(compareVersions(newer, older)).toBeGreaterThan(0);
    });

    it('同じ版は 0 を返す', () => {
        expect(compareVersions('1.2.3-beta.1', '1.2.3-beta.1')).toBe(0);
    });
});

describe('versionStateOf', () => {
    it.each([
        ['1.0.0', '1.0.1', 'available'],
        ['1.0.1', '1.0.1', 'current'],
        ['1.0.2', '1.0.1', 'ahead'],
        ['1.0.0', null, 'unknown'],
        [null, '1.0.1', 'error'],
    ])('%s と %s は %s', (current, latest, expected) => {
        expect(versionStateOf({ current, latest })).toBe(expected);
    });
});
