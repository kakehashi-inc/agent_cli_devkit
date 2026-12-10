// Git支援の画面で使う表示用の変換（文言・並び替え）
import type { TFunction } from 'i18next';
import type { GitIssue, GitRepoRef, GitSubmoduleMove } from '@shared/tools/git/types';

/** 問題・理由を文言にする（git の出力の補足があれば括弧で添える）。 */
export function issueText(t: TFunction, issue: GitIssue): string {
    const text = t(`gitTools.issue.${issue.code}`, issue.params ?? {});
    return issue.detail ? t('gitTools.common.withDetail', { text, detail: issue.detail }) : text;
}

// 競合を示す 2 文字の状態
const CONFLICT_CODES = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);

/**
 * git status の 2 文字の状態（XY）を、変更の種類とステージの状況の文言にする。
 * X はインデックス（ステージ済み）、Y は作業ツリーの状態。
 */
export function describeChange(t: TFunction, xy: string): { label: string; kind: string } {
    if (xy === '??') return { label: t('gitTools.change.untracked'), kind: 'untracked' };
    if (CONFLICT_CODES.has(xy)) return { label: t('gitTools.change.conflict'), kind: 'conflict' };
    const [x, y] = [xy[0] ?? ' ', xy[1] ?? ' '];
    const code = y !== ' ' && y !== '.' ? y : x;
    const kind =
        { M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', T: 'typeChanged' }[code] ?? 'modified';
    const staged = x !== ' ' && x !== '.';
    const unstaged = y !== ' ' && y !== '.';
    const base = t(`gitTools.change.${kind}`);
    if (staged && unstaged) return { label: t('gitTools.change.partlyStaged', { base }), kind };
    if (staged) return { label: t('gitTools.change.staged', { base }), kind };
    return { label: base, kind };
}

/** 項目を、見つけた探索パスごとにまとめる（最初に現れた順を保つ）。 */
export function groupByRoot<T>(items: T[], repoOf: (item: T) => GitRepoRef): { root: string; items: T[] }[] {
    const groups: { root: string; items: T[] }[] = [];
    for (const item of items) {
        const root = repoOf(item).root;
        let group = groups.find(entry => entry.root === root);
        if (!group) {
            group = { root, items: [] };
            groups.push(group);
        }
        group.items.push(item);
    }
    return groups;
}

/** コミットの短い表記。 */
export function shortHash(hash: string | null | undefined): string {
    return hash ? hash.slice(0, 7) : '-';
}

/** サブモジュールを記録コミットへ移動する内容の文言。 */
export function describeMove(t: TFunction, move: GitSubmoduleMove): string {
    const location = move.branch ? t('gitTools.move.onBranch', { branch: move.branch }) : t('gitTools.move.detached');
    const steps: string[] = [];
    if (move.ahead) steps.push(t('gitTools.move.back', { count: move.ahead }));
    if (move.behind) steps.push(t('gitTools.move.forward', { count: move.behind }));
    return t('gitTools.move.line', {
        path: move.path,
        location,
        from: shortHash(move.head),
        to: shortHash(move.recorded),
        steps:
            steps.length > 0 ? t('gitTools.move.steps', { steps: steps.join(t('gitTools.common.listSeparator')) }) : '',
    });
}

/** 探索パスの入力（1 行に 1 つ）をパスの一覧にする。 */
export function parseRootsText(text: string): string[] {
    return [
        ...new Set(
            text
                .split(/\r?\n/)
                .map(line => line.trim())
                .filter(Boolean)
        ),
    ];
}
