import { posix, win32 } from 'path';
import { resolvePiPath, type PiPathContext } from './piPaths';

/** pi のパッケージのソースを pi と同じ規則で分けたもの。 */
export type PiPackageSource =
    | { type: 'npm'; name: string; version: string | null }
    | { type: 'git'; host: string; path: string; ref: string | null }
    | { type: 'local'; path: string };

// git: を付けなくても Git のリポジトリとして扱う URL の形。
const GIT_URL = /^(?:https?|ssh|git):\/\//i;
// git: の後ろに書ける短縮形のホスト。
const GIT_SHORTCUT_HOSTS: Record<string, string> = {
    github: 'github.com',
    gitlab: 'gitlab.com',
    bitbucket: 'bitbucket.org',
};
// 画面から導入するソースとして受け付ける接頭辞（npm:・git: は後ろに値が要る）。
const INSTALL_PREFIXES = ['npm:', 'git:', 'https://', 'http://', 'ssh://'];

/** npm の指定を名前とバージョンに分ける（`@scope/name@1.2.3` → `@scope/name` / `1.2.3`）。 */
function splitNpmSpec(spec: string): { name: string; version: string | null } {
    const match = /^(@?[^@]+(?:\/[^@]+)?)(?:@(.+))?$/.exec(spec);
    if (!match) return { name: spec, version: null };
    return { name: match[1], version: match[2] ?? null };
}

/** パスの後ろの `@<ref>` を分ける。どちらかが空なら分けない。 */
function splitAtRef(pathWithRef: string): { path: string; ref: string | null } {
    const at = pathWithRef.indexOf('@');
    if (at <= 0 || at === pathWithRef.length - 1) return { path: pathWithRef, ref: null };
    return { path: pathWithRef.slice(0, at), ref: pathWithRef.slice(at + 1) };
}

/**
 * Git のリポジトリの指定からホスト・パス・参照（`@<ref>` か `#<ref>`）を取り出す。取り出せなければ null。
 * 形は `git@<host>:<path>`、http(s)・ssh・git の URL、`git:` を付けたときの `<host>/<path>` と、
 * GitHub などの短縮形（`github:<user>/<repo>`・`<user>/<repo>`）。
 */
function parseGitRepo(url: string, prefixed: boolean): { host: string; path: string; ref: string | null } | null {
    const hash = url.indexOf('#');
    const fragmentRef = hash >= 0 ? url.slice(hash + 1) || null : null;
    const repo = hash >= 0 ? url.slice(0, hash) : url;
    let host: string;
    let split: { path: string; ref: string | null };
    const scp = /^git@([^:]+):(.+)$/.exec(repo);
    const shortcut = /^([a-z]+):([^/:]+\/[^/]+)$/i.exec(repo);
    if (scp) {
        host = scp[1];
        split = splitAtRef(scp[2]);
    } else if (GIT_URL.test(repo)) {
        try {
            const parsed = new URL(repo);
            host = parsed.hostname;
            split = splitAtRef(parsed.pathname.replace(/^\/+/, ''));
        } catch {
            return null;
        }
    } else if (!prefixed) {
        return null;
    } else if (shortcut && GIT_SHORTCUT_HOSTS[shortcut[1].toLowerCase()]) {
        host = GIT_SHORTCUT_HOSTS[shortcut[1].toLowerCase()];
        split = splitAtRef(shortcut[2]);
    } else if (/^[^/:@.]+\/[^/]+$/.test(repo)) {
        host = GIT_SHORTCUT_HOSTS.github;
        split = splitAtRef(repo);
    } else {
        const slash = repo.indexOf('/');
        if (slash < 0) return null;
        host = repo.slice(0, slash);
        if (!host.includes('.') && host !== 'localhost') return null;
        split = splitAtRef(repo.slice(slash + 1));
    }
    const path = split.path
        .replace(/^\/+/, '')
        .replace(/\.git$/, '')
        .replace(/\/+$/, '');
    if (host.length === 0 || path.split('/').length < 2) return null;
    return { host, path, ref: split.ref ?? fragmentRef };
}

/**
 * ソースを pi と同じ規則で分ける。`npm:` は npm、`git:` の付いたものと、http(s)・ssh・git の URL は Git、
 * それ以外（`github:` などの接頭辞を含む）はローカルのパスとして扱う。
 */
export function parsePiPackageSource(source: string): PiPackageSource {
    if (source.startsWith('npm:')) return { type: 'npm', ...splitNpmSpec(source.slice('npm:'.length).trim()) };
    const trimmed = source.trim();
    const prefixed = trimmed.startsWith('git:');
    const url = prefixed ? trimmed.slice('git:'.length).trim() : trimmed;
    if (prefixed || GIT_URL.test(url)) {
        const repo = parseGitRepo(url, prefixed);
        if (repo) return { type: 'git', ...repo };
    }
    return { type: 'local', path: source };
}

/**
 * pi がパッケージを同じものとみなす値（npm は名前、Git はホストとパス、ローカルはエージェントディレクトリを基準に
 * 解決したパス。Windows は大文字小文字を区別しない）。パスを解決できなければ指定の文字列そのものを使う。
 */
export function piPackageIdentity(parsed: PiPackageSource, context: PiPathContext): string {
    if (parsed.type === 'npm') return `npm:${parsed.name}`;
    if (parsed.type === 'git') return `git:${parsed.host}/${parsed.path}`;
    const resolved = resolvePiPath(parsed.path, context);
    if (resolved === null) return `local:${parsed.path.trim()}`;
    return `local:${context.windows ? resolved.toLowerCase() : resolved}`;
}

/**
 * 受け付ける接頭辞（`npm:`・`git:`・`https://`・`http://`・`ssh://`）の後ろの値が `-` で始まるか。
 * pi は `npm:` の後ろの名前を npm の引数に渡すので、`npm:-g` などはオプションとして解釈される。
 */
export function hasOptionLikeValue(source: string): boolean {
    const prefix = INSTALL_PREFIXES.find(item => source.startsWith(item));
    return prefix !== undefined && source.slice(prefix.length).trim().startsWith('-');
}

/**
 * 画面から導入するソースとして受け付けるか。`npm:`・`git:`・`https://`・`http://`・`ssh://` のうち後ろに `-` で
 * 始まらない値があるもの、または pi が動く環境の絶対パス（Windows のパスは native の Windows だけ）。
 */
export function isAcceptedInstallSource(source: string, windows: boolean): boolean {
    const prefix = INSTALL_PREFIXES.find(item => source.startsWith(item));
    if (prefix !== undefined) return source.slice(prefix.length).trim().length > 0 && !hasOptionLikeValue(source);
    return windows ? win32.isAbsolute(source) : posix.isAbsolute(source);
}
