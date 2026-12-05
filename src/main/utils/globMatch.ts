/**
 * glob の一致判定。minimatch を既定のオプションで使ったときと同じ結果になる範囲を、依存を増やさずに実装する。
 *
 * 扱う書き方:
 * - `*`（区切りを含まない 0 文字以上。セグメント全体が `*` のときは 1 文字以上）、`?`（区切り以外の 1 文字）
 * - セグメント全体の `**`（0 個以上のセグメント。末尾の `**` は 1 個以上）
 * - 文字クラス `[abc]`・`[a-z]`・`[!x]`・`[^x]`（先頭の `]` は文字として扱う。閉じていない `[` は文字）
 * - `\` のエスケープ
 * - 波かっこの展開 `{a,b}`・`{1..3}`・`{01..03}`・`{a..c}`・`{1..9..2}`（入れ子を含む。`${...}` と `\{` は展開しない）
 * - 先頭の `#`（コメントとして何にも一致しない）と `!`（奇数個で否定）
 * - 空のパターン（空のパスにだけ一致する）
 * - パターンの `<名前>/..` の打ち消し
 *
 * `.` で始まるセグメントには、`.` で始まるパターンのセグメントだけが一致し、`**` もたどらない。
 * パスとパターンは連続する `/` を 1 つの区切りとして扱い、パスの末尾の `/` は無視する。
 * 拡張 glob（`+(a|b)` など）と POSIX 文字クラス（`[[:alpha:]]` など）は展開せず、文字として扱う。
 * これらと、文字クラスの先頭でエスケープした `^`・範囲の逆転した否定の文字クラス・1000 件を超える数の並びでは、
 * minimatch と結果が異なることがある。
 */

const GLOBSTAR = Symbol('globstar');
type GlobPart = string | RegExp | typeof GLOBSTAR;

const SEPARATORS = /\/+/;
// 波かっこの展開の結果の数と入れ子の深さの上限（設定ファイルの値による過大な展開を防ぐ）。
const BRACE_EXPANSION_MAX = 1000;
const BRACE_DEPTH_MAX = 32;
// 波かっこの展開の間、エスケープした文字を退避する印。パスに現れない NUL で囲む。
const ESCAPED = {
    backslash: '\0BACKSLASH\0',
    open: '\0OPEN\0',
    close: '\0CLOSE\0',
    comma: '\0COMMA\0',
    period: '\0PERIOD\0',
};

export interface GlobOptions {
    // Windows のパスとして、ドライブ文字（`C:`）の大文字小文字を区別しない。
    windows?: boolean;
}

/** path が pattern に一致するか。 */
export function globMatch(path: string, pattern: string, options: GlobOptions = {}): boolean {
    if (pattern.startsWith('#')) return false;
    if (pattern === '') return path === '';
    let start = 0;
    while (pattern[start] === '!') start += 1;
    const negate = start % 2 === 1;
    const body = pattern.slice(start);
    const file = path.split(SEPARATORS);
    const hit = braceExpand(body).some(expanded => matchParts(file, 0, compileParts(expanded), 0, options));
    return hit !== negate;
}

// ------------------------------------------------------------
// 波かっこの展開
// ------------------------------------------------------------

function escapeBraces(text: string): string {
    return text
        .replace(/\\\\/g, ESCAPED.backslash)
        .replace(/\\\{/g, ESCAPED.open)
        .replace(/\\\}/g, ESCAPED.close)
        .replace(/\\,/g, ESCAPED.comma)
        .replace(/\\\./g, ESCAPED.period);
}

function unescapeBraces(text: string): string {
    return text
        .split(ESCAPED.backslash)
        .join('\\')
        .split(ESCAPED.open)
        .join('{')
        .split(ESCAPED.close)
        .join('}')
        .split(ESCAPED.comma)
        .join(',')
        .split(ESCAPED.period)
        .join('.');
}

/** 最初に対になる `{...}` を探す。どの `{` も閉じていなければ null。 */
function firstBalanced(text: string): { pre: string; body: string; post: string } | null {
    for (let open = text.indexOf('{'); open !== -1; open = text.indexOf('{', open + 1)) {
        let depth = 0;
        for (let i = open; i < text.length; i += 1) {
            if (text[i] === '{') depth += 1;
            else if (text[i] === '}' && --depth === 0) {
                return { pre: text.slice(0, open), body: text.slice(open + 1, i), post: text.slice(i + 1) };
            }
        }
    }
    return null;
}

/** `{a,{b,c},d}` の中身を、入れ子の `{...}` を分けずにカンマで区切る。 */
function commaParts(body: string): string[] {
    const parts = [''];
    let depth = 0;
    for (const char of body) {
        if (char === '{') depth += 1;
        else if (char === '}') depth = Math.max(0, depth - 1);
        if (char === ',' && depth === 0) parts.push('');
        else parts[parts.length - 1] += char;
    }
    return parts;
}

/** `1..3`・`01..03`・`a..c`・`1..9..2` の並びを展開する。 */
function expandSequence(body: string, alpha: boolean): string[] {
    const [from, to, step] = body.split('..');
    const code = (value: string) => (alpha ? value.charCodeAt(0) : parseInt(value, 10));
    const x = code(from);
    const y = code(to);
    const increment = Math.max(Math.abs(step === undefined ? 1 : parseInt(step, 10)), 1) * (y < x ? -1 : 1);
    const width = Math.max(from.length, to.length);
    const padded = [from, to, step ?? ''].some(value => /^-?0\d/.test(value));
    const values: string[] = [];
    for (let i = x; (increment > 0 ? i <= y : i >= y) && values.length < BRACE_EXPANSION_MAX; i += increment) {
        if (alpha) {
            const char = String.fromCharCode(i);
            values.push(char === '\\' ? '' : char);
            continue;
        }
        let digits = String(Math.abs(i));
        if (padded) digits = digits.padStart(width - (i < 0 ? 1 : 0), '0');
        values.push(i < 0 ? `-${digits}` : digits);
    }
    return values;
}

function expandBraces(text: string, isTop: boolean, depth: number): string[] {
    const found = depth > BRACE_DEPTH_MAX ? null : firstBalanced(text);
    if (!found) return [text];
    const { pre, body } = found;
    const post = found.post.length > 0 ? expandBraces(found.post, false, depth + 1) : [''];
    if (pre.endsWith('$')) return post.map(rest => `${pre}{${body}}${rest}`);
    const numeric = /^-?\d+\.\.-?\d+(?:\.\.-?\d+)?$/.test(body);
    const alpha = /^[a-zA-Z]\.\.[a-zA-Z](?:\.\.-?\d+)?$/.test(body);
    const sequence = numeric || alpha;
    if (!sequence && !body.includes(',')) {
        // `{a},b}` は `{a}` を文字として扱い、続く組を展開する。
        if (/,(?!,).*\}/.test(found.post)) {
            return expandBraces(`${pre}{${body}${ESCAPED.close}${found.post}`, isTop, depth + 1);
        }
        return [text];
    }
    let values: string[];
    if (sequence) {
        values = expandSequence(body, alpha);
    } else {
        let parts = commaParts(body);
        if (parts.length === 1) {
            parts = expandBraces(parts[0], false, depth + 1).map(value => `{${value}}`);
            if (parts.length === 1) return post.map(rest => `${pre}${parts[0]}${rest}`);
        }
        values = parts.flatMap(part => expandBraces(part, false, depth + 1));
    }
    const expansions: string[] = [];
    for (const value of values) {
        for (const rest of post) {
            const expansion = `${pre}${value}${rest}`;
            if (!isTop || sequence || expansion !== '') expansions.push(expansion);
            if (expansions.length >= BRACE_EXPANSION_MAX) return expansions;
        }
    }
    return expansions;
}

function braceExpand(pattern: string): string[] {
    if (!/\{(?:(?!\{).)*\}/.test(pattern)) return [pattern];
    // 展開で `\\` が `\` になり次の文字のエスケープに変わらないよう、エスケープした `\` を 2 重にしておく。
    let doubled = pattern.replace(/\\\\/g, '\\\\\\\\');
    if (doubled.startsWith('{}')) doubled = `\\{\\}${doubled.slice(2)}`;
    return expandBraces(escapeBraces(doubled), true, 0).map(unescapeBraces);
}

// ------------------------------------------------------------
// セグメントの変換
// ------------------------------------------------------------

/** 正規表現の文字クラスの外で意味を持つ文字をエスケープする。 */
function escapeRegExp(text: string): string {
    return text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
}

/** 正規表現の文字クラスの中で意味を持つ文字をエスケープする。 */
function escapeClassChar(char: string): string {
    return /[\\\]^[-]/.test(char) ? `\\${char}` : char;
}

/** start の `[` から文字クラスを読む。閉じていなければ null。 */
function readClass(chars: readonly string[], start: number): { source: string; end: number } | null {
    let i = start + 1;
    const negated = chars[i] === '!' || chars[i] === '^';
    if (negated) i += 1;
    const members: string[] = [];
    let first = true;
    while (i < chars.length) {
        let char = chars[i];
        if (char === ']' && !first) {
            const inner = members.join('');
            if (negated) return { source: `[^${inner}/]`, end: i };
            return { source: inner === '' ? '(?!)' : `[${inner}]`, end: i };
        }
        first = false;
        if (char === '\\' && i + 1 < chars.length) {
            i += 1;
            char = chars[i];
        }
        let high: string | null = null;
        let next = i + 1;
        if (chars[next] === '-' && next + 1 < chars.length && chars[next + 1] !== ']') {
            next += 1;
            if (chars[next] === '\\' && next + 1 < chars.length) next += 1;
            high = chars[next];
            next += 1;
        }
        if (high === null) {
            members.push(escapeClassChar(char));
        } else if ((char.codePointAt(0) ?? 0) <= (high.codePointAt(0) ?? 0)) {
            members.push(`${escapeClassChar(char)}-${escapeClassChar(high)}`);
        }
        i = next;
    }
    return null;
}

/** パターンの 1 セグメントを、文字列（ワイルドカードが無いもの）か正規表現にする。 */
function compilePart(part: string): GlobPart {
    if (part === '**') return GLOBSTAR;
    const chars = Array.from(part);
    let source = '';
    let literal = '';
    let magic = false;
    for (let i = 0; i < chars.length; i += 1) {
        const char = chars[i];
        if (char === '\\') {
            const escaped = i + 1 < chars.length ? chars[++i] : '\\';
            source += escapeRegExp(escaped);
            literal += escaped;
        } else if (char === '*') {
            magic = true;
            source += '[^/]*?';
        } else if (char === '?') {
            magic = true;
            source += '[^/]';
        } else if (char === '[') {
            const parsed = readClass(chars, i);
            if (parsed) {
                magic = true;
                source += parsed.source;
                i = parsed.end;
            } else {
                source += '\\[';
                literal += '[';
            }
        } else {
            source += escapeRegExp(char);
            literal += char;
        }
    }
    if (!magic) return literal;
    if (/^\*+$/.test(part)) source = '[^/]+?';
    // '.' で始まるパターンは '.' と '..' に一致させず、それ以外は '.' で始まる名前に一致させない。
    const guard = literal.startsWith('.') && /^\\?\./.test(part) ? '(?!\\.{1,2}$)' : '(?!\\.)';
    return new RegExp(`^${guard}${source}$`, 'u');
}

/** 展開済みのパターンをセグメントに分け、`<名前>/..` を打ち消す。 */
function compileParts(pattern: string): GlobPart[] {
    const segments = pattern.split(SEPARATORS);
    for (let i = 1; i < segments.length;) {
        const previous = segments[i - 1];
        if (segments[i] === '..' && !['..', '.', '', '**'].includes(previous)) {
            segments.splice(i - 1, 2);
            i = Math.max(1, i - 1);
        } else {
            i += 1;
        }
    }
    // 打ち消しで何も残らないパターンは空の 1 セグメントとして扱う。
    if (segments.length === 0) segments.push('');
    return segments.map(compilePart);
}

// ------------------------------------------------------------
// 照合
// ------------------------------------------------------------

function matchSegment(segment: string, part: string | RegExp, first: boolean, options: GlobOptions): boolean {
    if (typeof part !== 'string') return part.test(segment);
    if (options.windows && first && /^[a-z]:$/i.test(part) && /^[a-z]:$/i.test(segment)) {
        return part.toLowerCase() === segment.toLowerCase();
    }
    return part === segment;
}

function matchParts(
    file: readonly string[],
    fileIndex: number,
    parts: readonly GlobPart[],
    partIndex: number,
    options: GlobOptions
): boolean {
    let fi = fileIndex;
    for (let pi = partIndex; pi < parts.length; pi += 1, fi += 1) {
        const part = parts[pi];
        if (part === GLOBSTAR) {
            if (pi === parts.length - 1) {
                return fi < file.length && file.slice(fi).every(segment => !segment.startsWith('.'));
            }
            for (let next = fi; next <= file.length; next += 1) {
                if (matchParts(file, next, parts, pi + 1, options)) return true;
                if (next < file.length && file[next].startsWith('.')) return false;
            }
            return false;
        }
        if (fi >= file.length || !matchSegment(file[fi], part, fi === 0, options)) return false;
    }
    return fi === file.length || (fi === file.length - 1 && file[fi] === '');
}
