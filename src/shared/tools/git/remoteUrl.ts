// リモート URL の判定と置換（main / renderer で共有する純粋関数）
import type { GitUrlReplaceRule } from './types';

// URL の形式で受け付ける scheme
const REMOTE_SCHEMES = new Set(['http', 'https', 'ssh', 'git']);

/**
 * git のリモートとして扱える URL か。
 * http(s):// / ssh:// / git:// にホストが続く形式か、scheme の無い user@host:path（@ が : より前にあり、: の後にパスがある）
 * 形式なら true。git のオプションとして解釈される - 始まりの値は受け付けない。
 */
export function isValidRemoteUrl(url: string): boolean {
    const trimmed = url.trim();
    if (trimmed !== url || trimmed.length === 0 || /\s/.test(trimmed) || trimmed.startsWith('-')) return false;
    const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):\/\/([^/?#]*)/.exec(trimmed);
    if (scheme) {
        return REMOTE_SCHEMES.has(scheme[1].toLowerCase()) && scheme[2].replace(/^[^@]*@/, '').length > 0;
    }
    const at = trimmed.indexOf('@');
    const colon = trimmed.indexOf(':');
    return at > 0 && colon > at && colon < trimmed.length - 1;
}

/**
 * 置換条件を URL に当てはめた結果を返す。置換元を含まない URL と、結果が元と同じ URL には null を返す。
 * 置換元はすべての出現を置き換え、続けて addSuffix を末尾に付け、末尾が removeSuffix で終わっていればその文字列を取り除く。
 */
export function replaceRemoteUrl(url: string, rule: GitUrlReplaceRule): string | null {
    if (rule.from.length === 0 || !url.includes(rule.from)) return null;
    let next = url.split(rule.from).join(rule.to);
    if (rule.addSuffix) next += rule.addSuffix;
    if (rule.removeSuffix && next.endsWith(rule.removeSuffix)) {
        next = next.slice(0, next.length - rule.removeSuffix.length);
    }
    return next === url ? null : next;
}

/** 'owner/name' 形式（英数字・-・_・. のみ）の GitHub リポジトリ指定か。 */
export function isValidGithubRepoPath(value: string): boolean {
    return /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(value);
}

/** GitHub の 'owner/name' から HTTPS の URL を作る。 */
export function githubHttpsUrl(ownerAndName: string): string {
    return `https://github.com/${ownerAndName}`;
}
