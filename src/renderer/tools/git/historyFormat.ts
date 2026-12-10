// コミット履歴の期間の既定値と、表示・CSV 用の整形
import type { GitHistoryEntry, GitHistoryRepo, GitRepoRef } from '@shared/tools/git/types';

export type HistoryPreset = 'today' | 'yesterday' | 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth';
export const HISTORY_PRESETS: HistoryPreset[] = [
    'today',
    'yesterday',
    'thisWeek',
    'lastWeek',
    'thisMonth',
    'lastMonth',
];

/** 日付をローカル時刻の YYYY-MM-DD にする。 */
export function toIsoDate(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 期間のプリセットを、today を基準にした開始日と終了日にする（週は月曜始まり）。 */
export function presetRange(preset: HistoryPreset, today: Date): { since: string; until: string } {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const offset = (base: Date, days: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
    // 月曜日を 0 とした曜日
    const weekday = (day.getDay() + 6) % 7;
    switch (preset) {
        case 'today':
            return { since: toIsoDate(day), until: toIsoDate(day) };
        case 'yesterday': {
            const yesterday = offset(day, -1);
            return { since: toIsoDate(yesterday), until: toIsoDate(yesterday) };
        }
        case 'thisWeek':
            return { since: toIsoDate(offset(day, -weekday)), until: toIsoDate(day) };
        case 'lastWeek':
            return { since: toIsoDate(offset(day, -weekday - 7)), until: toIsoDate(offset(day, -weekday - 1)) };
        case 'thisMonth':
            return { since: toIsoDate(new Date(day.getFullYear(), day.getMonth(), 1)), until: toIsoDate(day) };
        case 'lastMonth':
            return {
                since: toIsoDate(new Date(day.getFullYear(), day.getMonth() - 1, 1)),
                until: toIsoDate(new Date(day.getFullYear(), day.getMonth(), 0)),
            };
    }
}

export interface HistoryRow extends GitHistoryEntry {
    repo: GitRepoRef;
}

/** 作者と件名・hash の絞り込み（空白区切りの語はすべて含むものだけ残す。大文字小文字は区別しない）。 */
export function filterHistory(repos: GitHistoryRepo[], author: string, keyword: string): GitHistoryRepo[] {
    const authorTerm = author.trim().toLowerCase();
    const terms = keyword.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return repos.map(repo => ({
        ...repo,
        entries: repo.entries.filter(entry => {
            if (authorTerm && !entry.author.toLowerCase().includes(authorTerm)) return false;
            const text = `${entry.subject} ${entry.hash}`.toLowerCase();
            return terms.every(term => text.includes(term));
        }),
    }));
}

/** すべてのプロジェクトのコミットを日時順に並べる（同じ日時はプロジェクト・hash の順）。 */
export function mergeHistory(repos: GitHistoryRepo[]): HistoryRow[] {
    const rows = repos.flatMap(repo => repo.entries.map(entry => ({ ...entry, repo: repo.repo })));
    const key = (row: HistoryRow) => `${row.date}\u0000${row.repo.relative}\u0000${row.hash}`;
    return rows.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

/** プロジェクト別の並び（プロジェクトごとに、その中は日時順）の行にする。 */
export function historyRowsByProject(repos: GitHistoryRepo[]): HistoryRow[] {
    return repos.flatMap(repo => repo.entries.map(entry => ({ ...entry, repo: repo.repo })));
}

// 表計算ソフトが数式として読む先頭の文字
const FORMULA_PREFIX = /^[=+@\t\r-]/;
// " で囲む必要がある文字
const NEEDS_QUOTE = /[",\r\n]/;
// 表計算ソフトが UTF-8 と判別するための BOM
const BOM = '\uFEFF';
const CRLF = '\r\n';

/** CSV の 1 つの値（数式として読まれないよう先頭に ' を付け、必要なら " で囲む）。 */
function csvCell(value: string): string {
    const text = FORMULA_PREFIX.test(value) ? `'${value}` : value;
    return NEEDS_QUOTE.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// 履歴の表示のしかた（プロジェクト別・全体を時系列）
export type HistoryMode = 'project' | 'global';
export type HistoryCsvColumn = 'date' | 'root' | 'project' | 'hash' | 'author' | 'subject';

// CSV の列の並び。プロジェクト別はプロジェクトでまとまっていることが見てわかるよう、探索パスとプロジェクトを先頭に置く
const CSV_COLUMNS: Record<HistoryMode, HistoryCsvColumn[]> = {
    project: ['root', 'project', 'date', 'hash', 'author', 'subject'],
    global: ['date', 'root', 'project', 'hash', 'author', 'subject'],
};

/** 行の列の値。 */
function csvValue(row: HistoryRow, column: HistoryCsvColumn): string {
    switch (column) {
        case 'date':
            return row.date;
        case 'root':
            return row.repo.root;
        case 'project':
            return row.repo.relative;
        case 'hash':
            return row.hash;
        case 'author':
            return row.author;
        case 'subject':
            return row.subject;
    }
}

/**
 * 履歴を CSV にする（列の並びは mode ごとの CSV_COLUMNS、見出しは headers）。
 * 表計算ソフトで文字化けしないよう UTF-8 の BOM を付け、改行は CRLF にする。
 */
export function historyCsv(rows: HistoryRow[], mode: HistoryMode, headers: Record<HistoryCsvColumn, string>): string {
    const columns = CSV_COLUMNS[mode];
    const lines = [
        columns.map(column => headers[column]),
        ...rows.map(row => columns.map(column => csvValue(row, column))),
    ].map(cells => cells.map(csvCell).join(','));
    return `${BOM}${lines.join(CRLF)}${CRLF}`;
}
