// git の出力の解析（executor に依存しない純粋関数）
import type { GitChangeCounts, GitChangeEntry, GitCommitSummary } from '../../../../shared/tools/git/types';

// git status --porcelain=v2 の 1 エントリ
export interface StatusEntry {
    // 2 文字の状態（未追跡は '??'）
    xy: string;
    path: string;
    // サブモジュールのエントリか
    submodule: boolean;
    // サブモジュールの状態（"S<c><m><u>" の各フラグ）
    commitChanged: boolean;
    modified: boolean;
    untracked: boolean;
}

// porcelain=v2 のエントリ種別ごとの、パスまでの項目数（1: 通常、2: 名前変更/コピー、u: 競合）
const STATUS_V2_FIELD_COUNTS: Record<string, number> = { '1': 9, '2': 10, u: 11 };

/**
 * git status --porcelain=v2 -z の出力を StatusEntry の一覧にする（ヘッダと無視ファイルは除く）。
 * 名前変更・コピーは変更後のパスを使う（変更前のパスは次の NUL 区切りの項目）。
 */
export function parseStatusV2(output: string): StatusEntry[] {
    const entries: StatusEntry[] = [];
    const records = output.split('\0');
    for (let index = 0; index < records.length; index += 1) {
        const record = records[index];
        if (record.startsWith('? ')) {
            entries.push({
                xy: '??',
                path: record.slice(2),
                submodule: false,
                commitChanged: false,
                modified: false,
                untracked: false,
            });
            continue;
        }
        const count = STATUS_V2_FIELD_COUNTS[record.slice(0, 1)];
        if (count === undefined || record[1] !== ' ') continue;
        const parts = splitFields(record, count);
        if (parts.length < count) continue;
        if (record[0] === '2') index += 1;
        const sub = parts[2];
        const isSubmodule = sub.startsWith('S') && sub.length === 4;
        entries.push({
            xy: parts[1],
            path: parts[count - 1],
            submodule: isSubmodule,
            commitChanged: isSubmodule && sub[1] === 'C',
            modified: isSubmodule && sub[2] === 'M',
            untracked: isSubmodule && sub[3] === 'U',
        });
    }
    return entries;
}

/** 空白区切りで count 個に分ける（最後の項目は残りすべて。パスに空白を含められる）。 */
function splitFields(record: string, count: number): string[] {
    const parts: string[] = [];
    let rest = record;
    while (parts.length < count - 1) {
        const space = rest.indexOf(' ');
        if (space < 0) break;
        parts.push(rest.slice(0, space));
        rest = rest.slice(space + 1);
    }
    parts.push(rest);
    return parts;
}

/** サブモジュールのコミットがずれているだけで、ファイルの変更を伴わないエントリか。 */
export function isSubmoduleCommitOnly(entry: StatusEntry): boolean {
    return entry.submodule && entry.xy === '.M' && entry.commitChanged && !entry.modified && !entry.untracked;
}

/**
 * git status --porcelain -z（v1）の出力を変更の一覧にする。
 * 名前変更・コピー（R / C）は、変更後のパスの次の項目が変更前のパス。
 */
export function parseStatusV1(output: string): GitChangeEntry[] {
    const entries: GitChangeEntry[] = [];
    const records = output.split('\0');
    for (let index = 0; index < records.length; index += 1) {
        const record = records[index];
        if (record.length < 4) continue;
        const xy = record.slice(0, 2);
        const entry: GitChangeEntry = { xy, path: record.slice(3) };
        if (xy[0] === 'R' || xy[0] === 'C') {
            index += 1;
            entry.origPath = records[index];
        }
        entries.push(entry);
    }
    return entries;
}

// 競合の状態を示す 2 文字
const CONFLICT_CODES = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);

/** 変更の内訳を数える（1 文字目がインデックス、2 文字目が作業ツリーの状態）。 */
export function countChanges(entries: GitChangeEntry[]): GitChangeCounts {
    const counts: GitChangeCounts = { staged: 0, unstaged: 0, untracked: 0, conflicted: 0 };
    for (const { xy } of entries) {
        if (CONFLICT_CODES.has(xy)) {
            counts.conflicted += 1;
            continue;
        }
        if (xy === '??') {
            counts.untracked += 1;
            continue;
        }
        if (xy[0] !== ' ' && xy[0] !== '?') counts.staged += 1;
        if (xy[1] !== ' ' && xy[1] !== '?') counts.unstaged += 1;
    }
    return counts;
}

/** 変更の一覧の指紋。確認した後に内容が変わっていないかの比較に使う。 */
export function changesFingerprint(entries: GitChangeEntry[]): string {
    return entries
        .map(entry => `${entry.xy} ${entry.path}${entry.origPath !== undefined ? ` <- ${entry.origPath}` : ''}`)
        .sort()
        .join('\n');
}

// git submodule status の 1 エントリ（state: ' '=一致, '+'=記録と異なる, '-'=未初期化, 'U'=競合）
export interface SubmoduleStatusEntry {
    path: string;
    state: string;
}

/** git submodule status の出力を（パス, 状態）の一覧にする。 */
export function parseSubmoduleStatus(output: string): SubmoduleStatusEntry[] {
    const entries: SubmoduleStatusEntry[] = [];
    for (const line of output.split(/\r?\n/)) {
        const matched = /^(.)[0-9a-f]+ (.+?)(?: \(.*\))?$/.exec(line);
        if (matched) entries.push({ path: matched[2], state: matched[1] });
    }
    return entries;
}

/** git config -z --get-regexp の出力（「キー 改行 値」を NUL で区切ったもの）を（キー, 値）の一覧にする。 */
export function parseConfigEntries(output: string): { key: string; value: string }[] {
    return output
        .split('\0')
        .filter(Boolean)
        .map(record => {
            const newline = record.indexOf('\n');
            return newline < 0
                ? { key: record, value: '' }
                : { key: record.slice(0, newline), value: record.slice(newline + 1) };
        });
}

/** 出力の空でない行の数。 */
export function countLines(output: string): number {
    const trimmed = output.trim();
    return trimmed ? trimmed.split(/\r?\n/).length : 0;
}

/** parseCommitSummaries が読む形で git log に出力させる引数。 */
export const COMMIT_SUMMARY_ARGS = ['--date=format:%Y-%m-%d %H:%M', '--format=%h%x1f%ad%x1f%s'];

/** COMMIT_SUMMARY_ARGS を付けた git log の出力をコミットの一覧にする。 */
export function parseCommitSummaries(output: string): GitCommitSummary[] {
    return output
        .split(/\r?\n/)
        .filter(Boolean)
        .map(line => {
            const [hash = '', date = '', subject = ''] = line.split('\x1f');
            return { hash, date, subject };
        });
}
