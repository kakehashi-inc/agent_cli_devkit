import type { PlatformPath } from 'path';
import type { GitDiscovery, GitRepoRef } from '../../../../../shared/tools/git/types';

// 起点 1 つ分の探索結果
export interface RootScan {
    input: string;
    // 実パス（見つからない場合は null）
    resolved: string | null;
    repos: string[];
}

/** パスの並び順（コード単位の辞書順）。 */
export function comparePaths(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 起点ごとの探索結果を 1 つにまとめる。各起点のリポジトリはパス順に並べ、
 * 起点が重なって同じリポジトリが複数回見つかった場合は先の起点の分だけを残す。
 */
export function buildDiscovery(scans: RootScan[], warnings: string[], path: PlatformPath): GitDiscovery {
    const seen = new Set<string>();
    const repos: GitRepoRef[] = [];
    const roots = scans.map(scan => {
        let repoCount = 0;
        if (scan.resolved !== null) {
            const resolved = scan.resolved;
            for (const repoPath of [...scan.repos].sort(comparePaths)) {
                if (seen.has(repoPath)) continue;
                seen.add(repoPath);
                repoCount += 1;
                repos.push({
                    root: scan.input,
                    path: repoPath,
                    relative: path.relative(resolved, repoPath) || path.basename(repoPath),
                });
            }
        }
        return { input: scan.input, resolved: scan.resolved, repoCount };
    });
    return { roots, repos, warnings };
}

/** 入力された起点の一覧から、空行と重複を除く。 */
export function normalizeRootInputs(roots: string[]): string[] {
    return [...new Set(roots.map(root => root.trim()).filter(root => root.length > 0))];
}
