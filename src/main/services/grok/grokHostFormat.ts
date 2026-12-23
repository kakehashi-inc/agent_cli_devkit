import { createHash } from 'crypto';
import { posix, win32 } from 'path';
import { isGrokAbsolutePath, type GrokPathOs } from './grokProjectPaths';

// セッションの ID の形。ファイル名では、後ろに拡張子などが続くことがある。
const SESSION_ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const SESSION_ID_ONLY = new RegExp(`^${SESSION_ID}$`, 'i');
const SESSION_ID_NAME = new RegExp(`^(${SESSION_ID})(?:\\..*)?$`, 'i');
// プロジェクトのフォルダーの名前の長さの上限と、超えたときに付けるハッシュの桁数。
const FOLDER_NAME_MAX = 255;
const FOLDER_HASH_CHARS = 16;
// 名前に使える文字が残らないパスで、名前の代わりに使うハッシュの桁数。
const EMPTY_NAME_HASH_CHARS = 7;
// セッションのデータベースのキーの先頭と、セッションの ID を 2 つ持つ種類。
export const GROK_DAEMON_KEY_PREFIX = 'agentHostDaemon:';
const TWO_ID_KIND = 'subagentInvocation';

/** セッションの ID の形の文字列か。 */
export function isGrokSessionId(value: string): boolean {
    return SESSION_ID_ONLY.test(value);
}

/** セッションの ID で始まるファイル・フォルダーの名前から ID を取り出す。その形でなければ null。 */
export function grokSessionIdOfName(name: string): string | null {
    return SESSION_ID_NAME.exec(name)?.[1] ?? null;
}

/** ワークスペースのパスに対応する、projects 直下のフォルダーの名前。別のパスが同じ名前になることがある。 */
export function grokProjectFolderName(os: GrokPathOs, path: string): string {
    const resolved = os === 'win32' ? win32.resolve(path) : posix.resolve(path);
    const hash = (chars: number) => createHash('sha256').update(resolved).digest('hex').slice(0, chars);
    const name = resolved
        .replace(/[^a-zA-Z0-9]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');
    if (name.length === 0) return hash(EMPTY_NAME_HASH_CHARS);
    if (name.length <= FOLDER_NAME_MAX) return name;
    const tail = name.slice(-(FOLDER_NAME_MAX - FOLDER_HASH_CHARS - 1)).replace(/^-+/, '');
    return `${tail}-${hash(FOLDER_HASH_CHARS)}`;
}

/** セッションの JSON（meta.json と実行の設定）の workspacePaths から、先頭の絶対パスを読む。無ければ null。 */
export function parseGrokWorkspacePath(os: GrokPathOs, text: string): string | null {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        return null;
    }
    if (value === null || typeof value !== 'object') return null;
    const { workspacePaths } = value as { workspacePaths?: unknown };
    if (!Array.isArray(workspacePaths)) return null;
    const [path] = workspacePaths as unknown[];
    return typeof path === 'string' && isGrokAbsolutePath(os, path) ? path : null;
}

/** セッションのデータベースのキー（agentHostDaemon:<種類>:<セッション ID>…）が持つセッションの ID。その形でなければ空。 */
export function grokDaemonKeySessionIds(key: string): string[] {
    if (!key.startsWith(GROK_DAEMON_KEY_PREFIX)) return [];
    const [, kind, first, second] = key.split(':');
    const ids = kind === TWO_ID_KIND ? [first, second] : [first];
    return ids.filter((id): id is string => id !== undefined && isGrokSessionId(id));
}

/**
 * ワークスペースのパスの一覧（パスの配列か、パスをキーにしたオブジェクト）の JSON から、matches を満たすパスを除く。
 * 除くものが無い場合と、どちらの形でもない場合は null。
 */
export function removeGrokWorkspacePaths(text: string, matches: (path: string) => boolean): string | null {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        return null;
    }
    const indent = /\n\s/.test(text.trim()) ? 2 : undefined;
    const tail = /\n$/.test(text) ? '\n' : '';
    if (Array.isArray(value)) {
        const items = value as unknown[];
        const kept = items.filter(item => typeof item !== 'string' || !matches(item));
        return kept.length === items.length ? null : JSON.stringify(kept, null, indent) + tail;
    }
    if (value === null || typeof value !== 'object') return null;
    const entries = Object.entries(value);
    const kept = entries.filter(([path]) => !matches(path));
    return kept.length === entries.length ? null : JSON.stringify(Object.fromEntries(kept), null, indent) + tail;
}
