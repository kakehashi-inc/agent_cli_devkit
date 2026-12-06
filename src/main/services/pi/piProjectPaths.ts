import { posix, win32 } from 'path';
import type { CleanupProbe } from '../common/cleanup/CleanupProbe';

/** パスの規則を決める環境の OS（WSL は linux）。 */
export type PiPathOs = CleanupProbe['os'];

/** 環境の絶対パスの形か（Windows はドライブから始まるものと UNC）。NUL と改行を含む文字列はパスとして扱わない。 */
export function isPiAbsolutePath(os: PiPathOs, path: string): boolean {
    if (/[\0\r\n]/.test(path)) return false;
    return os === 'win32' ? /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(path) : path.startsWith('/');
}

/**
 * 絶対パスの比較キー。pi と同じく、パスを解決した形（`.`・`..` と末尾の区切りを除いた形）にし、Windows は
 * 区切りを `\` にそろえて全体を小文字にする。macOS も大文字小文字を区別する。絶対パスの形でなければ空文字列。
 */
export function piPathKey(os: PiPathOs, path: string): string {
    if (!isPiAbsolutePath(os, path)) return '';
    return os === 'win32' ? win32.resolve(path).toLowerCase() : posix.resolve(path);
}

/** pi と同じ規則で、作業ディレクトリのパスをセッションのフォルダーの名前にする（先頭の区切りを除き、`/`・`\`・`:` を `-` にする）。 */
export function piSessionFolderName(cwd: string): string {
    return `--${cwd.replace(/^[/\\]/, '').replace(/[/\\:]/g, '-')}--`;
}
