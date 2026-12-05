import { posix, win32 } from 'path';
import { fileURLToPath } from 'url';
import { PI_AGENT_DIR, PI_SESSION_DIR_KEY } from '../../../shared/agents/pi/constants';
import type { HomeFs } from '../common/wsl/HomeFs';

/** pi が設定に書いたパスを解決するための、環境のホームとエージェントディレクトリ。 */
export interface PiPathContext {
    // ホームとエージェントディレクトリの絶対パス（`/` 区切り）。分からなければ null。
    home: string | null;
    agentDir: string | null;
    // pi が Windows で動く環境（パスの区切りとドライブ文字の扱いが変わる）。
    windows: boolean;
}

/** settings.json の内容から、pi がセッションを保存する場所の指定（空でない文字列）を返す。無ければ null。 */
export function piSessionDirSetting(root: Record<string, unknown>): string | null {
    const value = root[PI_SESSION_DIR_KEY];
    return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Windows では `\` を `/` にそろえる。 */
export function toPosixPath(path: string, windows: boolean): string {
    return windows ? path.replace(/\\/g, '/') : path;
}

/** Git Bash・MSYS・Cygwin・WSL の形のドライブのパス（`/c/x`・`/mnt/c/x`）を Windows のパスにする。 */
function windowsShellPath(path: string): string {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return path;
    const match = /^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/(.*))?$/i.exec(path);
    if (!match) return path;
    return `${match[1].toUpperCase()}:\\${match[2]?.replace(/\//g, '\\') ?? ''}`;
}

/**
 * pi と同じく、パスの `~` とファイルの URL を展開して `/` 区切りにする（Windows では Git Bash などの形のドライブの
 * パスも Windows のパスにする）。ホームが分からない `~` と、解釈できない URL は null。
 */
export function expandPiPath(input: string, context: PiPathContext): string | null {
    const { home, windows } = context;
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

/**
 * pi と同じく、前後の空白を除いたパスを展開し、相対パスはエージェントディレクトリを基準に絶対パスにする。
 * 結果は環境の形（Windows は `\` 区切り）。展開できないか、相対パスでエージェントディレクトリが分からなければ null。
 */
export function resolvePiPath(input: string, context: PiPathContext): string | null {
    const expanded = expandPiPath(input.trim(), context);
    if (expanded === null) return null;
    const api = context.windows ? win32 : posix;
    if (api.isAbsolute(expanded)) return api.resolve(expanded);
    return context.agentDir === null ? null : api.resolve(context.agentDir, expanded);
}

/** 環境の中の絶対パスを `/` 区切りで返す。`~` で始まる表示（distro のホームを解決できない）は null。 */
async function absolutePath(fs: HomeFs, rel: string, windows: boolean): Promise<string | null> {
    const path = await fs.displayPath(rel);
    if (path.startsWith('~')) return null;
    return toPosixPath(path, windows).replace(/\/+$/, '');
}

/** 環境のホームとエージェントディレクトリを求める。 */
export async function readPiPathContext(fs: HomeFs): Promise<PiPathContext> {
    const windows = !fs.usesDistro && process.platform === 'win32';
    return {
        home: await absolutePath(fs, '', windows),
        agentDir: await absolutePath(fs, PI_AGENT_DIR, windows),
        windows,
    };
}
