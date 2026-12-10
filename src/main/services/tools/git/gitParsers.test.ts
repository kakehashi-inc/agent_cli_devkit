import { describe, expect, it } from 'vitest';
import {
    changesFingerprint,
    countChanges,
    countLines,
    isSubmoduleCommitOnly,
    parseStatusV1,
    parseStatusV2,
    parseSubmoduleStatus,
} from './gitParsers';

const HASH = '0123456789abcdef0123456789abcdef01234567';

describe('parseStatusV2', () => {
    it('reads ordinary, renamed, conflicted and untracked entries', () => {
        const output = [
            `1 .M N... 100644 100644 100644 ${HASH} ${HASH} src/a file.ts`,
            `2 R. N... 100644 100644 100644 ${HASH} ${HASH} R100 new name.ts`,
            'old name.ts',
            `u UU N... 100644 100644 100644 100644 ${HASH} ${HASH} ${HASH} conflict.ts`,
            '? new.txt',
            '! ignored.log',
            '',
        ].join('\0');
        const entries = parseStatusV2(output);
        expect(entries.map(entry => [entry.xy, entry.path])).toEqual([
            ['.M', 'src/a file.ts'],
            ['R.', 'new name.ts'],
            ['UU', 'conflict.ts'],
            ['??', 'new.txt'],
        ]);
        expect(entries.every(entry => !entry.submodule)).toBe(true);
    });

    it('reads the submodule flags', () => {
        const output = [
            `1 .M SC.. 160000 160000 160000 ${HASH} ${HASH} libs/only-commit`,
            `1 .M SCM. 160000 160000 160000 ${HASH} ${HASH} libs/with-files`,
            `1 .M S..U 160000 160000 160000 ${HASH} ${HASH} libs/untracked`,
        ].join('\0');
        const [onlyCommit, withFiles, untracked] = parseStatusV2(output);
        expect(onlyCommit).toMatchObject({ submodule: true, commitChanged: true, modified: false, untracked: false });
        expect(isSubmoduleCommitOnly(onlyCommit)).toBe(true);
        expect(withFiles).toMatchObject({ submodule: true, commitChanged: true, modified: true });
        expect(isSubmoduleCommitOnly(withFiles)).toBe(false);
        expect(untracked).toMatchObject({ submodule: true, commitChanged: false, untracked: true });
        expect(isSubmoduleCommitOnly(untracked)).toBe(false);
    });
});

describe('parseStatusV1', () => {
    it('reads entries and keeps the original path of renames', () => {
        const output = [' M a.ts', 'R  b.ts', 'old b.ts', '?? c d.txt', ''].join('\0');
        expect(parseStatusV1(output)).toEqual([
            { xy: ' M', path: 'a.ts' },
            { xy: 'R ', path: 'b.ts', origPath: 'old b.ts' },
            { xy: '??', path: 'c d.txt' },
        ]);
    });
});

describe('countChanges', () => {
    it('counts staged, unstaged, untracked and conflicted changes', () => {
        expect(
            countChanges([
                { xy: 'M ', path: 'staged' },
                { xy: ' M', path: 'unstaged' },
                { xy: 'MM', path: 'both' },
                { xy: '??', path: 'new' },
                { xy: 'UU', path: 'conflict' },
                { xy: 'AA', path: 'conflict2' },
            ])
        ).toEqual({ staged: 2, unstaged: 2, untracked: 1, conflicted: 2 });
    });
});

describe('changesFingerprint', () => {
    it('does not depend on the order of entries', () => {
        const a = [
            { xy: ' M', path: 'a' },
            { xy: '??', path: 'b' },
        ];
        expect(changesFingerprint(a)).toBe(changesFingerprint([...a].reverse()));
    });

    it('changes when an entry is added or its state changes', () => {
        const base = changesFingerprint([{ xy: ' M', path: 'a' }]);
        expect(changesFingerprint([{ xy: 'M ', path: 'a' }])).not.toBe(base);
        expect(
            changesFingerprint([
                { xy: ' M', path: 'a' },
                { xy: '??', path: 'b' },
            ])
        ).not.toBe(base);
    });
});

describe('parseSubmoduleStatus', () => {
    it('reads the state and path of each submodule', () => {
        const output = [
            ` ${HASH} libs/same (heads/main)`,
            `+${HASH} libs/moved (v1.0-3-gabc)`,
            `-${HASH} libs/not-initialized`,
            `U${HASH} libs/conflict`,
        ].join('\n');
        expect(parseSubmoduleStatus(output)).toEqual([
            { path: 'libs/same', state: ' ' },
            { path: 'libs/moved', state: '+' },
            { path: 'libs/not-initialized', state: '-' },
            { path: 'libs/conflict', state: 'U' },
        ]);
    });
});

describe('countLines', () => {
    it('counts non-empty output lines', () => {
        expect(countLines('')).toBe(0);
        expect(countLines('a\nb\n')).toBe(2);
        expect(countLines('a\r\nb')).toBe(2);
    });
});
