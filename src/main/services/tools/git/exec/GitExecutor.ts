import type { PlatformPath } from 'path';
import type { GitDiscovery } from '../../../../../shared/tools/git/types';

// git / gh の実行結果。起動できなかった場合・止めた場合は code が null。
export interface GitExecResult {
    code: number | null;
    stdout: string;
    stderr: string;
}

export interface GitExecOptions {
    timeoutMs?: number;
    // 中止されたら実行中のコマンドを止める
    signal?: AbortSignal;
}

// 実行できるコマンド
export type GitCommand = 'git' | 'gh';

// 既定のタイムアウト。ネットワークを使う操作（fetch / pull / push / clone）は NETWORK_TIMEOUT_MS を使う。
export const DEFAULT_TIMEOUT_MS = 60_000;
export const NETWORK_TIMEOUT_MS = 5 * 60_000;

// すべての git コマンドの前に付ける設定。パスを引用符でエスケープさせず、色を付けさせない。
export const GIT_COMMON_ARGS = ['-c', 'core.quotepath=false', '-c', 'color.ui=false'];

// git / gh に渡す環境変数。認証の入力待ちで止まらないようにし、status が任意のロックを取らないようにし、
// メッセージを英語に固定する。
export const GIT_ENV: Record<string, string> = {
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
    LC_ALL: 'C',
    GH_PROMPT_DISABLED: '1',
    GH_NO_UPDATE_NOTIFIER: '1',
};

/**
 * 1 つの環境（ホスト OS か WSL distro）で git を実行する窓口。
 * 失敗しても reject せず、終了コードと出力を返す。
 */
export interface GitExecutor {
    // その環境のパスの書式（native は OS のもの、WSL は POSIX）
    readonly path: PlatformPath;
    // cwd で git を実行する（GIT_COMMON_ARGS を先頭に付ける）
    git(cwd: string, args: string[], options?: GitExecOptions): Promise<GitExecResult>;
    // cwd（null ならホーム）で git / gh を実行する
    command(cwd: string | null, command: GitCommand, args: string[], options?: GitExecOptions): Promise<GitExecResult>;
    // 探索の起点の配下から git リポジトリを探す
    discover(roots: string[], signal?: AbortSignal): Promise<GitDiscovery>;
    // 各パスがディレクトリとして存在するか（先頭の ~ はホームディレクトリ）
    dirsExist(paths: string[]): Promise<boolean[]>;
    // 各パスが通常のファイルとして存在するか
    filesExist(paths: string[]): Promise<boolean[]>;
    // 実行のために確保した資源（WSL のシェルなど）を解放する
    dispose(): void;
}

/** 出力の最初の空でない行（stderr を優先）。git の失敗理由として添える。 */
export function firstLine(result: GitExecResult): string {
    const text = (result.stderr || result.stdout).trim();
    return text.split(/\r?\n/, 1)[0] ?? '';
}

/** 探索の起点の ~ をホームディレクトリに置き換える。 */
export function expandHome(input: string, home: string, join: (...parts: string[]) => string): string {
    if (input === '~') return home;
    if (input.startsWith('~/') || input.startsWith('~\\')) return join(home, input.slice(2));
    return input;
}

/** すべての実行に中止シグナルを付ける executor を作る（読み取りの処理を中止ですぐ止めるため）。 */
export function bindSignal(exec: GitExecutor, signal: AbortSignal): GitExecutor {
    return {
        path: exec.path,
        git: (cwd, args, options) => exec.git(cwd, args, { ...options, signal }),
        command: (cwd, command, args, options) => exec.command(cwd, command, args, { ...options, signal }),
        discover: roots => exec.discover(roots, signal),
        // 中止の後は新しい問い合わせを起こさない（結果は捨てられる）
        dirsExist: paths => (signal.aborted ? Promise.resolve(paths.map(() => false)) : exec.dirsExist(paths)),
        filesExist: paths => (signal.aborted ? Promise.resolve(paths.map(() => false)) : exec.filesExist(paths)),
        dispose: () => exec.dispose(),
    };
}
