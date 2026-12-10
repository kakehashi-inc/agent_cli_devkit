import { describe, expect, it } from 'vitest';
import { parseConfigEntries } from '../gitParsers';
import { isIsoDate, parseHistory } from './history';
import { parseGitmodules } from './remote';

describe('parseHistory', () => {
    it('reads date, hash, author and subject separated by \\x1f', () => {
        const output = [
            '2026-12-01 09:00:00\x1fabc1234\x1fAlice\x1fFix: a | b',
            '2026-12-01 10:30:00\x1fdef5678\x1fBob Smith\x1fsubject with \x1f inside',
            '',
        ].join('\n');
        expect(parseHistory(output)).toEqual([
            { date: '2026-12-01 09:00:00', hash: 'abc1234', author: 'Alice', subject: 'Fix: a | b' },
            { date: '2026-12-01 10:30:00', hash: 'def5678', author: 'Bob Smith', subject: 'subject with \x1f inside' },
        ]);
    });

    it('validates YYYY-MM-DD dates', () => {
        expect(isIsoDate('2026-12-10')).toBe(true);
        expect(isIsoDate('2026-1-10')).toBe(false);
        expect(isIsoDate('2026-12-10; rm -rf')).toBe(false);
    });
});

describe('parseConfigEntries and parseGitmodules', () => {
    it('reads key and value pairs from NUL-separated output', () => {
        expect(parseConfigEntries('remote.origin.url\nhttps://x/y\0remote.up.url\ngit@h:p\0')).toEqual([
            { key: 'remote.origin.url', value: 'https://x/y' },
            { key: 'remote.up.url', value: 'git@h:p' },
        ]);
    });

    it('reads submodule names (including spaces), paths and URLs and skips entries without a URL', () => {
        const output = [
            'submodule.libs/a.path\nlibs/a',
            'submodule.libs/a.url\nhttps://github.com/org/a.git',
            'submodule.third party/b.url\ngit@github.com:org/b.git',
            'submodule.c.path\nlibs/c',
            '',
        ].join('\0');
        expect(parseGitmodules(output)).toEqual([
            { kind: 'submodule', name: 'libs/a', path: 'libs/a', url: 'https://github.com/org/a.git' },
            { kind: 'submodule', name: 'third party/b', path: null, url: 'git@github.com:org/b.git' },
        ]);
    });
});
