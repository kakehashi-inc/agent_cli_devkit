import { describe, expect, it } from 'vitest';
import type { GitHistoryRepo } from '@shared/tools/git/types';
import { filterHistory, historyCsv, historyRowsByProject, mergeHistory, presetRange, toIsoDate } from './historyFormat';

describe('presetRange', () => {
    // 2026-12-10 is a Thursday
    const today = new Date(2026, 11, 10, 15, 30);

    it('computes each preset with weeks starting on Monday', () => {
        expect(presetRange('today', today)).toEqual({ since: '2026-12-10', until: '2026-12-10' });
        expect(presetRange('yesterday', today)).toEqual({ since: '2026-12-09', until: '2026-12-09' });
        expect(presetRange('thisWeek', today)).toEqual({ since: '2026-12-07', until: '2026-12-10' });
        expect(presetRange('lastWeek', today)).toEqual({ since: '2026-11-30', until: '2026-12-06' });
        expect(presetRange('thisMonth', today)).toEqual({ since: '2026-12-01', until: '2026-12-10' });
        expect(presetRange('lastMonth', today)).toEqual({ since: '2026-11-01', until: '2026-11-30' });
    });

    it('treats Sunday as the last day of the week', () => {
        const sunday = new Date(2026, 11, 13);
        expect(presetRange('thisWeek', sunday)).toEqual({ since: '2026-12-07', until: '2026-12-13' });
    });

    it('formats dates in local time', () => {
        expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    });
});

const repos: GitHistoryRepo[] = [
    {
        repo: { root: '/src', path: '/src/b', relative: 'b' },
        entries: [
            { date: '2026-12-10 09:00:00', hash: 'b1', author: 'Alice', subject: 'Add feature' },
            { date: '2026-12-10 11:00:00', hash: 'b2', author: 'Bob', subject: 'Fix bug' },
        ],
        issues: [],
    },
    {
        repo: { root: '/src', path: '/src/a', relative: 'a' },
        entries: [{ date: '2026-12-10 09:00:00', hash: 'a1', author: 'alice', subject: 'Fix typo' }],
        issues: [],
    },
];

describe('history filtering and merging', () => {
    it('filters by author and keywords, ignoring case', () => {
        const byAuthor = filterHistory(repos, 'ALICE', '');
        expect(byAuthor.flatMap(repo => repo.entries.map(entry => entry.hash))).toEqual(['b1', 'a1']);
        const byKeyword = filterHistory(repos, '', 'fix BUG');
        expect(byKeyword.flatMap(repo => repo.entries.map(entry => entry.hash))).toEqual(['b2']);
    });

    it('merges by date, then project', () => {
        expect(mergeHistory(repos).map(row => row.hash)).toEqual(['a1', 'b1', 'b2']);
    });

    it('keeps the per-project order', () => {
        expect(historyRowsByProject(repos).map(row => row.hash)).toEqual(['b1', 'b2', 'a1']);
    });
});

describe('historyCsv', () => {
    const headers = {
        date: 'date',
        root: 'root',
        project: 'project',
        hash: 'hash',
        author: 'author',
        subject: 'subject',
    };

    it('writes a BOM, a header row and CRLF line endings', () => {
        const csv = historyCsv(mergeHistory([repos[1]]), 'global', headers);
        expect(csv).toBe(
            '\uFEFFdate,root,project,hash,author,subject\r\n2026-12-10 09:00:00,/src,a,a1,alice,Fix typo\r\n'
        );
    });

    it('puts the search path and project first when grouped by project', () => {
        const csv = historyCsv(historyRowsByProject([repos[1]]), 'project', headers);
        expect(csv).toBe(
            '\uFEFFroot,project,date,hash,author,subject\r\n/src,a,2026-12-10 09:00:00,a1,alice,Fix typo\r\n'
        );
    });

    it('quotes special characters and guards formulas', () => {
        const row = { ...repos[1].entries[0], subject: 'say "hi", then\nleave', author: '=cmd', repo: repos[1].repo };
        const line = historyCsv([row], 'global', headers).split('\r\n')[1];
        expect(line).toBe(`2026-12-10 09:00:00,/src,a,a1,'=cmd,"say ""hi"", then\nleave"`);
    });

    it('rolls lastMonth over the year boundary', () => {
        expect(presetRange('lastMonth', new Date(2027, 0, 15))).toEqual({ since: '2026-12-01', until: '2026-12-31' });
    });
});
