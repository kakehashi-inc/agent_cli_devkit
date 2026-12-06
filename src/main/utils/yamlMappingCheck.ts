/**
 * YAML のトップレベルのブロック形式のマップについて、YAML 1.2 のパーサー（yaml パッケージ）がエラーにする書き方と、
 * 値が文字列でないキーを調べる。依存を増やさず、行単位で判定する。
 *
 * エラーと判定する書き方（どれも yaml パッケージがエラーにする形）:
 * - 同じキーの重複（キーが null・真偽値・数値に読めるもの、エスケープを含む引用符のキーは比べない）
 * - 引用符の無い値の中の `: `・行末の `:`、値に続く行のコメントの後の行、1024 文字を超えるキー
 * - 値の先頭の `@`・`` ` ``・`%`・`,`・`]`・`}`、値の位置の `- `・`? `・`: `、名前の無いアンカーの参照
 * - 閉じていない引用符・`[`・`{`、閉じた後に続く文字や行、ダブルクォートの不正なエスケープ
 * - ブロックスカラーの不正なヘッダー、内容より浅く親より深い行、内容より深い先頭の空行
 * - 前に定義の無いアンカーの参照
 * - 行頭のタブによるインデント、キーではない行、`%` で始まる行、文書の終わり（`...`）の後の内容
 *
 * 判定しきれない書き方（複雑なキー、アンカーやタグの付いた値、ルートより浅い行など）に出会ったら、
 * それより後は判定しない。誤ってエラーとしないことを優先し、エラーを見落とすことはある。
 * 行の区切りは `\n` と `\r\n`（yaml パッケージと同じく、単独の `\r` は区切りにしない）。
 */

/** ルートの種類。'other' はスカラーやリストなどのマップでないもの、'unknown' は判定できなかったもの。 */
export type YamlRootKind = 'mapping' | 'other' | 'unknown';

export interface YamlMappingCheck {
    // YAML のパーサーがエラーにする書き方がある。
    invalid: boolean;
    root: YamlRootKind;
    // トップレベルの値が文字列でないと判定したキー（null・真偽値・数値・リスト・マップ）。
    nonStringKeys: Set<string>;
}

interface Line {
    // 行頭の空白（スペースだけ）の数。
    indent: number;
    // 行頭のスペースを除いた内容。
    content: string;
}

// 値の種類。'unknown' は判定できなかったもの。
type ValueKind = 'string' | 'other' | 'unknown';

// 1 つの値を読んだ結果。next は値の次の行。stop は以降を判定しないこと。
interface ValueRead {
    next: number;
    kind: ValueKind;
    invalid?: boolean;
    stop?: boolean;
}

// YAML 1.2 の core スキーマで文字列以外になる、引用符の無い値（yaml パッケージの判定と同じ式）。
const CORE_NON_STRING = [
    /^(?:~|[Nn]ull|NULL)?$/,
    /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
    /^0o[0-7]+$/,
    /^[-+]?[0-9]+$/,
    /^0x[0-9a-fA-F]+$/,
    /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
    /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
];
// 暗黙のキーの長さの上限。
const IMPLICIT_KEY_MAX = 1024;
// ダブルクォートの中で使える 1 文字のエスケープ。
const DQ_SIMPLE_ESCAPES = new Set('0abt\tnvfre "/\\N_LP');
const DQ_HEX_ESCAPES: Record<string, number> = { x: 2, u: 4, U: 8 };
// 引用符の無い値の先頭に置けない文字。
const RESERVED_VALUE_START = new Set(['@', '`', '%', ',', ']', '}']);
// 単純なキーとして判定しない、行頭の文字。
const COMPLEX_KEY_START = new Set(['[', ']', '{', '}', '&', '*', '!', '|', '>', '%', '@', '`', ',']);
// ブロックスカラーのヘッダー（インデントの指定とチョンプの指定）。
const BLOCK_HEADER = /^[|>](?:[1-9][-+]?|[-+][1-9]?)?$/;

function toLine(text: string): Line {
    let indent = 0;
    while (text[indent] === ' ') indent += 1;
    return { indent, content: text.slice(indent) };
}

function isBlank(line: Line): boolean {
    return line.content.trim() === '';
}

/** 空白とコメントだけの行か。 */
function isNonContent(line: Line): boolean {
    const trimmed = line.content.trimStart();
    return trimmed === '' || trimmed.startsWith('#');
}

/** text の中で、空白に続く `#`（コメントの始まり）の位置。無ければ -1。 */
function commentStart(text: string): number {
    const match = /[ \t]#/.exec(text);
    return match ? match.index : -1;
}

/** 値の位置にある 1 文字の指示子（`- ` など）か。 */
function isIndicatorAlone(text: string, indicator: string): boolean {
    return text[0] === indicator && (text.length === 1 || text[1] === ' ' || text[1] === '\t');
}

/** 引用符の無い値の種類。 */
function plainKind(text: string): ValueKind {
    return CORE_NON_STRING.some(pattern => pattern.test(text)) ? 'other' : 'string';
}

/**
 * start の引用符から閉じる引用符を探す。見つかればその次の位置、ダブルクォートの不正なエスケープは 'invalid'、
 * この行で閉じなければ null。
 */
function closeQuote(text: string, start: number): number | 'invalid' | null {
    const quote = text[start];
    for (let i = start + 1; i < text.length; i += 1) {
        const char = text[i];
        if (quote === "'") {
            if (char !== "'") continue;
            if (text[i + 1] === "'") {
                i += 1;
                continue;
            }
            return i + 1;
        }
        if (char === '"') return i + 1;
        if (char !== '\\' || i + 1 >= text.length) continue;
        const escaped = text[i + 1];
        const hexLength = DQ_HEX_ESCAPES[escaped];
        if (hexLength !== undefined) {
            if (!new RegExp(`^[0-9a-fA-F]{${hexLength}}`).test(text.slice(i + 2))) return 'invalid';
            i += 1 + hexLength;
        } else if (DQ_SIMPLE_ESCAPES.has(escaped)) {
            i += 1;
        } else {
            return 'invalid';
        }
    }
    return null;
}

/** キーの行を読む。キーの行でなければ null、単純でないキーは 'complex'。 */
function matchKey(content: string): { id: string | null; rest: string; length: number } | 'complex' | null {
    const first = content[0];
    if (first === '"' || first === "'") {
        const end = closeQuote(content, 0);
        if (typeof end !== 'number') return 'complex';
        const after = /^[ \t]*:(?:[ \t]|$)/.exec(content.slice(end));
        if (!after) return null;
        const inner = content.slice(1, end - 1);
        const id = first === "'" ? inner.replace(/''/g, "'") : inner.includes('\\') ? null : inner;
        return { id, rest: content.slice(end + after[0].length), length: end + after[0].indexOf(':') };
    }
    if (COMPLEX_KEY_START.has(first) || ['-', '?', ':'].some(char => isIndicatorAlone(content, char))) {
        return 'complex';
    }
    const comment = commentStart(content);
    const colon = /:(?:[ \t]|$)/.exec(comment === -1 ? content : content.slice(0, comment));
    if (!colon) return null;
    const key = content.slice(0, colon.index).trimEnd();
    return {
        id: plainKind(key) === 'string' ? key : null,
        rest: content.slice(colon.index + colon[0].length),
        length: colon.index,
    };
}

/** トップレベルの 1 つのブロック形式のマップを読む。 */
class MappingReader {
    private readonly lines: Line[];
    private readonly rawLines: string[];
    private base = 0;

    constructor(private readonly text: string) {
        this.rawLines = text.split(/\r?\n/);
        this.lines = this.rawLines.map(toLine);
    }

    /** start 以降の最初の内容のある行。無ければ -1。 */
    private nextContent(start: number): number {
        for (let i = start; i < this.lines.length; i += 1) {
            if (!isNonContent(this.lines[i])) return i;
        }
        return -1;
    }

    /** ルートが行頭から始まる文書で、行頭のタブをインデントにしている内容のある行か。 */
    private tabIndented(index: number): boolean {
        const line = this.lines[index];
        return this.base === 0 && line.indent === 0 && line.content.startsWith('\t') && !isNonContent(line);
    }

    /** index の行より前の行に `&name` のアンカーがあるか（文字列の中のものも数える）。 */
    private hasAnchorBefore(index: number, name: string): boolean {
        const pattern = new RegExp(`&${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s,\\]}]|$)`);
        return this.rawLines.slice(0, index).some(line => pattern.test(line));
    }

    check(): YamlMappingCheck {
        const result: YamlMappingCheck = { invalid: false, root: 'unknown', nonStringKeys: new Set() };
        const first = this.nextContent(0);
        if (first === -1) return { ...result, root: 'mapping' };
        this.base = this.lines[first].indent;
        if (this.base === 0 && this.lines[first].content.startsWith('%')) return { ...result, invalid: true };
        const firstKey = matchKey(this.lines[first].content.replace(/^\t+/, ''));
        if (firstKey === 'complex') return result;
        if (firstKey === null) return this.checkScalarDocument(first);
        result.root = 'mapping';
        const seen = new Set<string>();
        let i = first;
        while (i !== -1) {
            const line = this.lines[i];
            if (line.indent === 0 && /^---(?:[ \t]|$)/.test(line.content)) return { ...result, invalid: true };
            if (line.indent === 0 && /^\.\.\.(?:[ \t]|$)/.test(line.content)) {
                // 文書の終わりの後は、ディレクティブ（`%`）以外の内容があればエラー。
                const after = this.nextContent(i + 1);
                if (after !== -1 && this.lines[after].content.startsWith('%')) return result;
                return { ...result, invalid: after !== -1 };
            }
            // ルートのマップより浅い行は、マップの後に続く内容になる。
            if (line.indent < this.base) return { ...result, invalid: true };
            if (line.indent > this.base) return result;
            if (this.tabIndented(i)) return { ...result, invalid: true };
            if (line.content.startsWith('\t')) return result;
            if (line.indent === 0 && line.content.startsWith('%')) return { ...result, invalid: true };
            // 値のあるキーの後の、同じ深さのリストの項目とキーではない行。
            if (isIndicatorAlone(line.content, '-')) return { ...result, invalid: true };
            const key = matchKey(line.content);
            if (key === 'complex') return result;
            if (key === null) return { ...result, invalid: true };
            if (key.length > IMPLICIT_KEY_MAX) return { ...result, invalid: true };
            if (key.id !== null) {
                if (seen.has(key.id)) return { ...result, invalid: true };
                seen.add(key.id);
            }
            const value = this.readValue(i, key.rest);
            if (value.invalid) return { ...result, invalid: true };
            if (key.id !== null && value.kind === 'other') result.nonStringKeys.add(key.id);
            if (value.stop) return result;
            i = this.nextContent(value.next);
        }
        return result;
    }

    /** 最初の内容のある行がキーではない文書。後にキーの行があればエラーにする。 */
    private checkScalarDocument(first: number): YamlMappingCheck {
        const start = this.lines[first].content[0];
        const result: YamlMappingCheck = { invalid: false, root: 'unknown', nonStringKeys: new Set() };
        if (COMPLEX_KEY_START.has(start) || ['"', "'", '?', '-', '#'].includes(start)) return result;
        for (let i = this.nextContent(first + 1); i !== -1; i = this.nextContent(i + 1)) {
            const key = matchKey(this.lines[i].content.trimStart());
            if (key !== null && key !== 'complex') return { ...result, invalid: true };
        }
        return { ...result, root: 'other' };
    }

    /** index の行のキーの値を読む。rest はキーの `:` の後の内容。 */
    private readValue(index: number, rest: string): ValueRead {
        const value = rest.replace(/^[ \t]+/, '').replace(/[ \t]+$/, '');
        const next = index + 1;
        if (value === '' || value.startsWith('#')) return this.readNested(next);
        const first = value[0];
        if (first === '"' || first === "'") return this.readQuoted(index, value);
        if (first === '|' || first === '>') return this.readBlockScalar(next, value);
        if (first === '[' || first === '{') return this.readFlow(index, value);
        if (first === '*') {
            const name = /^\*([^\s,[\]{}]*)/.exec(value)?.[1] ?? '';
            if (name === '') return { next, kind: 'unknown', invalid: true };
            if (!this.hasAnchorBefore(index, name)) return { next, kind: 'unknown', invalid: true };
            const trailingValid = MappingReader.trailingIsValid(value.slice(name.length + 1));
            return { next, kind: 'unknown', ...(trailingValid ? { stop: true } : { invalid: true }) };
        }
        if (first === '&' || first === '!') return { next, kind: 'unknown', stop: true };
        if (RESERVED_VALUE_START.has(first)) return { next, kind: 'unknown', invalid: true };
        if (['-', '?', ':'].some(char => isIndicatorAlone(value, char))) {
            return { next, kind: 'unknown', invalid: true };
        }
        return this.readPlain(index, value);
    }

    /**
     * キーの行に値が無いときの、続く行の値（入れ子のマップ・リスト・スカラー）。中身は判定しない。
     * 入れ子の値がフロー形式・引用符・ブロックスカラー・アンカー・タグ・参照で始まるときは、以降を判定しない。
     */
    private readNested(start: number): ValueRead {
        let i = start;
        let kind: ValueKind | null = null;
        for (; i < this.lines.length; i += 1) {
            const line = this.lines[i];
            if (isNonContent(line)) continue;
            const sequenceItem = isIndicatorAlone(line.content, '-');
            if (line.indent < this.base || (line.indent === this.base && !sequenceItem)) break;
            if (kind === null) {
                const text = line.content.trimStart();
                if (/^["'[{|>&!*]/.test(text)) return { next: i, kind: 'unknown', stop: true };
                const key = matchKey(text);
                kind = sequenceItem || (key !== null && key !== 'complex') ? 'other' : 'unknown';
            }
            // 文書の最後の文字が引用符なら、入れ子の中の閉じていない引用符が文書の終わりまで続くことがある。
            const quote = this.text.slice(-1);
            if ((quote === '"' || quote === "'") && line.content.includes(quote)) {
                return { next: i, kind, stop: true };
            }
        }
        return { next: i, kind: kind ?? 'other' };
    }

    /** 値の後に続く行に内容があればエラーにする（コメントと空行は許す）。 */
    private afterCompleteValue(start: number, kind: ValueKind): ValueRead {
        const next = this.nextContent(start);
        if (next !== -1 && this.lines[next].indent > this.base) return { next, kind, invalid: true };
        return { next: next === -1 ? this.lines.length : next, kind };
    }

    /** 閉じた値の後の、同じ行の残り。空白に続くコメント以外があればエラー。 */
    private static trailingIsValid(after: string): boolean {
        return /^(?:[ \t]+(?:#.*)?)?$/.test(after);
    }

    private readQuoted(index: number, value: string): ValueRead {
        const quote = value[0];
        // yaml パッケージは、文書の最後の文字が引用符なら、閉じていない引用符を文書の終わりまでの値として読む。
        const unclosed: ValueRead = this.text.endsWith(quote)
            ? { next: this.lines.length, kind: 'string', stop: true }
            : { next: this.lines.length, kind: 'string', invalid: true };
        let text = value;
        let i = index;
        for (;;) {
            const end = closeQuote(text, 0);
            if (end === 'invalid') return { next: i + 1, kind: 'string', invalid: true };
            if (end !== null) {
                const trailingValid = MappingReader.trailingIsValid(text.slice(end));
                if (!trailingValid) return { next: i + 1, kind: 'string', invalid: true };
                return this.afterCompleteValue(i + 1, 'string');
            }
            // 閉じていない引用符は次の行へ続く。続く行は親より深いか空行でなければならない。
            i += 1;
            if (i >= this.lines.length) return unclosed;
            const line = this.lines[i];
            if (!isBlank(line) && line.indent <= this.base) return unclosed;
            // 行をまたいだ内容は、引用符を閉じる位置を探すためだけに読む。
            text = `${quote}${this.rawLines[i]}`;
        }
    }

    private readBlockScalar(start: number, value: string): ValueRead {
        const comment = commentStart(value);
        const header = (comment === -1 ? value : value.slice(0, comment)).trimEnd();
        if (!BLOCK_HEADER.test(header)) return { next: start, kind: 'string', invalid: true };
        let i = start;
        if (/[1-9]/.test(header)) {
            while (i < this.lines.length && (isBlank(this.lines[i]) || this.lines[i].indent > this.base)) i += 1;
            return { next: i, kind: 'string' };
        }
        let contentIndent = -1;
        let leadingBlankMax = 0;
        for (; i < this.lines.length; i += 1) {
            const line = this.lines[i];
            if (isBlank(line)) {
                if (contentIndent === -1) leadingBlankMax = Math.max(leadingBlankMax, line.indent);
                continue;
            }
            // 内容より浅いコメントの行でスカラーは終わる。
            if (line.indent <= this.base || (line.indent < contentIndent && isNonContent(line))) break;
            if (contentIndent === -1) {
                contentIndent = line.indent;
                if (leadingBlankMax > contentIndent) return { next: i, kind: 'string', invalid: true };
            } else if (line.indent < contentIndent) {
                return { next: i, kind: 'string', invalid: true };
            }
        }
        return { next: i, kind: 'string' };
    }

    private readFlow(index: number, value: string): ValueRead {
        const stack: string[] = [];
        let i = index;
        let text = value;
        for (;;) {
            for (let k = 0; k < text.length; k += 1) {
                const char = text[k];
                if (char === '"' || char === "'") {
                    const end = closeQuote(text, k);
                    // 行をまたぐ引用符と不正なエスケープは判定しない。
                    if (typeof end !== 'number') return { next: i + 1, kind: 'other', stop: true };
                    k = end - 1;
                } else if (char === '#' && (k === 0 || text[k - 1] === ' ' || text[k - 1] === '\t')) {
                    break;
                } else if (char === '[' || char === '{') {
                    stack.push(char === '[' ? ']' : '}');
                } else if (char === ']' || char === '}') {
                    if (stack.pop() !== char) return { next: i + 1, kind: 'other', stop: true };
                    if (stack.length === 0) {
                        const after = text.slice(k + 1);
                        // フロー形式の後の `:` はキーとして読まれることがあるので判定しない。
                        if (/^[ \t]*:/.test(after)) return { next: i + 1, kind: 'other', stop: true };
                        if (!MappingReader.trailingIsValid(after)) return { next: i + 1, kind: 'other', invalid: true };
                        return this.afterCompleteValue(i + 1, 'other');
                    }
                }
            }
            i += 1;
            if (i >= this.lines.length) return { next: i, kind: 'other', invalid: true };
            const line = this.lines[i];
            if (!isNonContent(line) && line.indent <= this.base) {
                const closing = /^[ \t]*[\]}]/.test(line.content);
                return closing ? { next: i, kind: 'other', stop: true } : { next: i, kind: 'other', invalid: true };
            }
            text = this.rawLines[i];
        }
    }

    private readPlain(index: number, value: string): ValueRead {
        const comment = commentStart(value);
        const firstText = comment === -1 ? value : value.slice(0, comment);
        if (/:(?:[ \t]|$)/.test(firstText)) return { next: index + 1, kind: 'string', invalid: true };
        let commented = comment !== -1;
        let multiline = false;
        let i = index + 1;
        for (; i < this.lines.length; i += 1) {
            const line = this.lines[i];
            if (isBlank(line)) continue;
            if (line.indent <= this.base) {
                if (this.tabIndented(i)) return { next: i, kind: 'string', invalid: true };
                break;
            }
            const text = line.content.trimStart();
            if (text.startsWith('#')) {
                commented = true;
                continue;
            }
            if (commented) return { next: i, kind: 'string', invalid: true };
            const lineComment = commentStart(text);
            if (/:(?:[ \t]|$)/.test(lineComment === -1 ? text : text.slice(0, lineComment))) {
                return { next: i, kind: 'string', invalid: true };
            }
            commented = lineComment !== -1;
            multiline = true;
        }
        return { next: i, kind: multiline ? 'string' : plainKind(firstText.trimEnd()) };
    }
}

/** text をトップレベルのブロック形式のマップとして調べる。 */
export function checkYamlMapping(text: string): YamlMappingCheck {
    return new MappingReader(text).check();
}
