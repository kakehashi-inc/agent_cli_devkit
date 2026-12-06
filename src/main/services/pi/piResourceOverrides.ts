import { posix } from 'path';
import { PI_SETTINGS_REL } from '../../../shared/agents/pi/constants';
import { globMatch } from '../../utils/globMatch';
import { readStrictJsonFile, type JsonRoot } from '../common/json/jsonConfigFile';
import type { HomeFs } from '../common/wsl/HomeFs';
import { expandPiPath, readPiPathContext, type PiPathContext } from './piPaths';

export type PiResourceKind = 'skills' | 'prompts' | 'extensions';

const RESOURCE_KINDS: readonly PiResourceKind[] = ['skills', 'prompts', 'extensions'];

/** settings.json の、自動で見つかったリソースを 1 件ずつ止める・戻す指定と、その判定に使うパス。 */
export interface PiResourceOverrides extends PiPathContext {
    patterns: Record<PiResourceKind, string[]>;
}

const OVERRIDE_PREFIXES = ['!', '+', '-'];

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
        const pattern = expandPiPath(raw, overrides);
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
        const pattern = expandPiPath(trimmed, overrides);
        return pattern !== null && candidates.some(({ rel, abs }) => pattern === rel || pattern === abs);
    });
}

/**
 * relPath（エージェントディレクトリからの相対パス。スキルは `skills/<name>/SKILL.md` か `skills/<name>.md`、
 * プロンプトテンプレートは `prompts/<name>.md`、拡張は `extensions/<name>.ts` などの入口のファイル）のリソースを、
 * settings.json の指定のうえで pi が読み込むか。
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

/** settings.json の内容の skills・prompts・extensions の配列から、止める・戻す指定を取り出す。 */
export function piOverridePatterns(root: JsonRoot): Record<PiResourceKind, string[]> {
    return {
        skills: overridePatterns(root.skills),
        prompts: overridePatterns(root.prompts),
        extensions: overridePatterns(root.extensions),
    };
}

/**
 * settings.json の skills・prompts・extensions の指定を読む。ファイルが無い・JSON として読めない場合は指定なしとして扱う
 * （pi も読めない settings.json の指定を使わない）。
 */
export async function readPiResourceOverrides(fs: HomeFs): Promise<PiResourceOverrides> {
    const windows = !fs.usesDistro && process.platform === 'win32';
    let patterns: Record<PiResourceKind, string[]> = { skills: [], prompts: [], extensions: [] };
    try {
        const { root } = await readStrictJsonFile(fs, PI_SETTINGS_REL, { allowEmpty: true });
        patterns = piOverridePatterns(root);
    } catch (error) {
        console.error(`Failed to read ${PI_SETTINGS_REL}:`, error);
    }
    if (RESOURCE_KINDS.every(kind => patterns[kind].length === 0)) {
        return { patterns, home: null, agentDir: null, windows };
    }
    return { patterns, ...(await readPiPathContext(fs)) };
}
