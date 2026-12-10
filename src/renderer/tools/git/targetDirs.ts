// 環境ごとの探索対象ディレクトリの読み書き
import type { GitTargetDirs, GitToolEnvironment } from '@shared/tools/git/types';

/** 環境に登録されたディレクトリの一覧。 */
export function getEnvDirs(dirs: GitTargetDirs, environment: GitToolEnvironment): string[] {
    if (environment.env.kind === 'wsl') return dirs.wsl[environment.env.distro ?? ''] ?? [];
    return dirs.native;
}

/** 環境に登録するディレクトリの一覧を置き換えた新しい値を返す。 */
export function setEnvDirs(dirs: GitTargetDirs, environment: GitToolEnvironment, next: string[]): GitTargetDirs {
    if (environment.env.kind === 'wsl') {
        return { ...dirs, wsl: { ...dirs.wsl, [environment.env.distro ?? '']: next } };
    }
    return { ...dirs, native: next };
}

/**
 * 環境のパスとして書式が妥当か（絶対パスか ~ 始まり）。
 * Windows はドライブ名か UNC パス、それ以外（WSL・macOS・Linux）は / 始まり。
 */
export function isPlausibleRoot(environment: GitToolEnvironment, value: string): boolean {
    const trimmed = value.trim();
    if (trimmed === '~' || trimmed.startsWith('~/') || trimmed.startsWith('~\\')) return true;
    if (environment.env.kind === 'native' && environment.label === 'Windows') {
        return /^[A-Za-z]:[\\/]/.test(trimmed) || trimmed.startsWith('\\\\');
    }
    return trimmed.startsWith('/');
}
