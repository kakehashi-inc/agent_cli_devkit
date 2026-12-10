// コミット履歴: 期間内のコミットを集める
import type {
    GitHistoryEntry,
    GitHistoryOptions,
    GitHistoryRepo,
    GitRepoRef,
} from '../../../../../shared/tools/git/types';
import { firstLine, type GitExecutor } from '../exec/GitExecutor';

// 項目の区切り（件名に現れない制御文字）
const FIELD_SEPARATOR = '\x1f';

/** YYYY-MM-DD 形式の日付か。 */
export function isIsoDate(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** git log の出力（日時・hash・作者・件名を FIELD_SEPARATOR で区切った行）を履歴の一覧にする。 */
export function parseHistory(output: string): GitHistoryEntry[] {
    return output
        .split(/\r?\n/)
        .filter(line => line.includes(FIELD_SEPARATOR))
        .map(line => {
            const [date, hash, author, ...subject] = line.split(FIELD_SEPARATOR);
            return { date, hash, author, subject: subject.join(FIELD_SEPARATOR) };
        });
}

/**
 * リポジトリ 1 つの、開始日の 0 時から終了日の 23:59:59 までのコミットを古い順に集める（HEAD の履歴のみ）。
 * 期間の絞り込み（--after / --before）はコミット日時を実行環境のローカル時刻で比べるため、表示する日時も
 * コミット日時をローカル時刻で示す（期間外に見える日時が並ばないように）。
 */
export async function scanHistory(
    exec: GitExecutor,
    repo: GitRepoRef,
    options: GitHistoryOptions
): Promise<GitHistoryRepo> {
    if (!isIsoDate(options.since) || !isIsoDate(options.until)) {
        return { repo, entries: [], issues: [{ code: 'unexpected', detail: 'invalid date' }] };
    }
    const result = await exec.git(repo.path, [
        'log',
        `--after=${options.since} 00:00:00`,
        `--before=${options.until} 23:59:59`,
        '--reverse',
        '--format=%cd%x1f%h%x1f%an%x1f%s',
        '--date=format-local:%Y-%m-%d %H:%M:%S',
    ]);
    if (result.code !== 0) {
        // コミットが 1 つも無いリポジトリは履歴が空なだけなので問題にしない
        const hasHead = (await exec.git(repo.path, ['rev-parse', '--verify', '-q', 'HEAD'])).code === 0;
        return { repo, entries: [], issues: hasHead ? [{ code: 'log-failed', detail: firstLine(result) }] : [] };
    }
    return { repo, entries: parseHistory(result.stdout), issues: [] };
}
