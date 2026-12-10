import { readFile } from 'fs/promises';
import path from 'path';
import { getAppRootDir } from '../../../shared/constants';
import type { ToolTargetDirs } from '../../../shared/tools/types';
import { writeFileAtomic } from '../common/fs/atomicFile';

// 開発ツールのグループごとの保存ファイルを置くディレクトリ（~/.agent_cli_devkit/tools）
const TOOLS_DIR_NAME = 'tools';

/** パスの一覧として正しい値だけを取り出す（空白だけの値と重複を除く）。 */
function sanitizePaths(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const paths = value.filter((item): item is string => typeof item === 'string').map(item => item.trim());
    return [...new Set(paths.filter(item => item.length > 0))];
}

/** 保存内容を ToolTargetDirs の形に整える（形の違う部分は空として扱う）。 */
export function sanitizeTargetDirs(value: unknown): ToolTargetDirs {
    const source = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    const wslSource = (source.wsl && typeof source.wsl === 'object' ? source.wsl : {}) as Record<string, unknown>;
    const wsl: Record<string, string[]> = {};
    for (const [distro, paths] of Object.entries(wslSource)) {
        const sanitized = sanitizePaths(paths);
        if (distro && sanitized.length > 0) wsl[distro] = sanitized;
    }
    return { native: sanitizePaths(source.native), wsl };
}

/**
 * 開発ツールのグループごとの探索対象ディレクトリを ~/.agent_cli_devkit/tools/<groupId>.json に保存する。
 * ファイルの形は { "targetDirs": { "native": [...], "wsl": { "<distro>": [...] } } }。
 * ファイルが無い・壊れている場合は空として扱い、書き込みは一時ファイルを経由して原子的に行う。
 */
export class ToolTargetDirsStore {
    private readonly filePath: string;

    constructor(groupId: string) {
        this.filePath = path.join(getAppRootDir(), TOOLS_DIR_NAME, `${groupId}.json`);
    }

    private async readFileObject(): Promise<Record<string, unknown>> {
        try {
            const parsed: unknown = JSON.parse(await readFile(this.filePath, 'utf8'));
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                ? (parsed as Record<string, unknown>)
                : {};
        } catch {
            return {};
        }
    }

    async read(): Promise<ToolTargetDirs> {
        return sanitizeTargetDirs((await this.readFileObject()).targetDirs);
    }

    /** 対象ディレクトリを保存する（ファイルのほかのキーは残す）。 */
    async write(dirs: ToolTargetDirs): Promise<void> {
        const content = { ...(await this.readFileObject()), targetDirs: sanitizeTargetDirs(dirs) };
        const result = await writeFileAtomic(this.filePath, `${JSON.stringify(content, null, 4)}\n`);
        if (result.kind !== 'ok') throw new Error(`Failed to write ${this.filePath}: ${result.kind}`);
    }
}
