import { posix, win32 } from 'path';
import { fileURLToPath } from 'url';
import { PI_AGENT_DIR, PI_SETTINGS_REL } from '../../../shared/agents/pi/constants';
import { globMatch } from '../../utils/globMatch';
import { readStrictJsonFile } from '../common/json/jsonConfigFile';
import type { HomeFs } from '../common/wsl/HomeFs';

export type PiResourceKind = 'skills' | 'prompts';

/** settings.json の、自動で見つかったリソースを 1 件ずつ止める・戻す指定と、その判定に使うパス。 */
export interface PiResourceOverrides {
    patterns: Record<PiResourceKind, string[]>;
    // ホームとエージェントディレクトリの絶対パス（`/` 区切り）。分からなければ null で、絶対パスとは比べない。
    home: string | null;
    agentDir: string | null;
    // pi が Windows で動く環境（パスの区切りとドライブ文字の扱いが変わる）。
    windows: boolean;
}

const OVERRIDE_PREFIXES = ['!', '+', '-'];

function toPosixPath(path: string, windows: boolean): string {
    return windows ? path.replace(/\\/g, '/') : path;
}

/** Git Bash・MSYS・Cygwin・WSL の形のドライブのパス（`/c/x`・`/mnt/c/x`）を Windows のパスにする。 */
function windowsShellPath(path: string): string {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return path;
    const match = /^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/(.*))?$/i.exec(path);
    if (!match) return path;
    return `${match[1].toUpperCase()}:\\${match[2]?.replace(/\//g, '\\') ?? ''}`;
}

/** pi と同じく、パターンの `~` とファイルの URL を展開して `/` 区切りにする。展開できなければ null。 */
function normalizePattern(input: string, overrides: PiResourceOverrides): string | null {
    const { home, windows } = overrides;
    const normalized = windows ? windowsShellPath(input) : input;
    let path: string;
    if (normalized === '~' || normalized.startsWith('~/') || (windows && normalized.startsWith('~\\'))) {
        if (home === null) return null;
        path = normalized === '~' ? home : (windows ? win32 : posix).join(home, normalized.slice(2));
    } else if (/^file:\/\//.test(normalized)) {
        try {
            path = fileURLToPath(normalized, { windows });
        } catch {
            return null;
        }
    } else {
        path = normalized;
    }
    return toPosixPath(path, windows);
}

/** 判定するリソースのパス。rel はエージェントディレクトリからの相対パス、abs は絶対パス（分からなければ null）。 */
interface ResourcePaths {
    rel: string;
    name: string;
    abs: string | null;
    // SKILL.md のときの、そのフォルダーのパス。
    parent?: { rel: string; name: string; abs: string | null };
}

function resourcePaths(rel: string, overrides: PiResourceOverrides): ResourcePaths {
    const absOf = (path: string) => (overrides.agentDir === null ? null : `${overrides.agentDir}/${path}`);
    const name = posix.basename(rel);
    if (name !== 'SKILL.md') return { rel, name, abs: absOf(rel) };
    const parentRel = posix.dirname(rel);
    return {
        rel,
        name,
        abs: absOf(rel),
        parent: { rel: parentRel, name: posix.basename(parentRel), abs: absOf(parentRel) },
    };
}

/** `!` のパターンのどれかに一致するか（パス、ファイル名、絶対パス。SKILL.md はそのフォルダーも比べる）。 */
function matchesAnyPattern(paths: ResourcePaths, patterns: string[], overrides: PiResourceOverrides): boolean {
    const options = { windows: overrides.windows };
    const candidates = [paths, ...(paths.parent ? [paths.parent] : [])];
    return patterns.some(raw => {
        const pattern = normalizePattern(raw, overrides);
        if (pattern === null) return false;
        return candidates.some(
            ({ rel, name, abs }) =>
                globMatch(rel, pattern, options) ||
                globMatch(name, pattern, options) ||
                (abs !== null && globMatch(abs, pattern, options))
        );
    });
}

/** `+`・`-` のパスのどれかと完全に一致するか（パスと絶対パス。SKILL.md はそのフォルダーも比べる）。 */
function matchesAnyExactPattern(paths: ResourcePaths, patterns: string[], overrides: PiResourceOverrides): boolean {
    const candidates = [paths, ...(paths.parent ? [paths.parent] : [])];
    return patterns.some(raw => {
        const trimmed = raw.startsWith('./') || raw.startsWith('.\\') ? raw.slice(2) : raw;
        const pattern = normalizePattern(trimmed, overrides);
        return pattern !== null && candidates.some(({ rel, abs }) => pattern === rel || pattern === abs);
    });
}

/**
 * relPath（エージェントディレクトリからの相対パス。スキルは `skills/<name>/SKILL.md` か `skills/<name>.md`、
 * プロンプトテンプレートは `prompts/<name>.md`）のリソースを、settings.json の指定のうえで pi が読み込むか。
 * `!pattern` が一致すると止め、`+path` が一致すると戻し、`-path` が一致すると止める（後のものが優先）。
 */
export function isEnabledByPiOverrides(overrides: PiResourceOverrides, kind: PiResourceKind, relPath: string): boolean {
    const entries = overrides.patterns[kind];
    if (entries.length === 0) return true;
    const paths = resourcePaths(relPath, overrides);
    const withPrefix = (prefix: string) => entries.filter(entry => entry.startsWith(prefix)).map(e => e.slice(1));
    let enabled = true;
    if (matchesAnyPattern(paths, withPrefix('!'), overrides)) enabled = false;
    if (matchesAnyExactPattern(paths, withPrefix('+'), overrides)) enabled = true;
    if (matchesAnyExactPattern(paths, withPrefix('-'), overrides)) enabled = false;
    return enabled;
}

/** 配列の文字列の要素のうち、止める・戻す指定（先頭が `!`・`+`・`-`）だけを返す。配列でなければ空。 */
function overridePatterns(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.filter(
        (item): item is string => typeof item === 'string' && OVERRIDE_PREFIXES.some(prefix => item.startsWith(prefix))
    );
}

/** 環境の中の絶対パスを `/` 区切りで返す。`~` で始まる表示（distro のホームを解決できない）は null。 */
async function absolutePath(fs: HomeFs, rel: string, windows: boolean): Promise<string | null> {
    const path = await fs.displayPath(rel);
    if (path.startsWith('~')) return null;
    return toPosixPath(path, windows).replace(/\/+$/, '');
}

/**
 * settings.json の skills・prompts の指定を読む。ファイルが無い・JSON として読めない場合は指定なしとして扱う
 * （pi も読めない settings.json の指定を使わない）。
 */
export async function readPiResourceOverrides(fs: HomeFs): Promise<PiResourceOverrides> {
    const windows = !fs.usesDistro && process.platform === 'win32';
    let patterns: Record<PiResourceKind, string[]> = { skills: [], prompts: [] };
    try {
        const { root } = await readStrictJsonFile(fs, PI_SETTINGS_REL, { allowEmpty: true });
        patterns = { skills: overridePatterns(root.skills), prompts: overridePatterns(root.prompts) };
    } catch (error) {
        console.error(`Failed to read ${PI_SETTINGS_REL}:`, error);
    }
    if (patterns.skills.length === 0 && patterns.prompts.length === 0) {
        return { patterns, home: null, agentDir: null, windows };
    }
    return {
        patterns,
        home: await absolutePath(fs, '', windows),
        agentDir: await absolutePath(fs, PI_AGENT_DIR, windows),
        windows,
    };
}
