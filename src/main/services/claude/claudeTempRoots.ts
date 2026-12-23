import type { CleanupProbe } from '../common/cleanup/CleanupProbe';
import { isAbsolutePathOn } from './claudeProjectPaths';

const SETTINGS_FILE = 'settings.json';
const SETTINGS_MAX_BYTES = 1024 * 1024;
const TMPDIR_VARIABLE = 'CLAUDE_CODE_TMPDIR';
// 一時ルート（Windows は <一時フォルダ>/claude、それ以外は <一時フォルダ>/claude-<uid>）
const WINDOWS_TEMP_ROOT = 'claude';
const POSIX_TEMP_ROOT = /^claude-\d+$/;

/** ~/.claude/settings.json の env.CLAUDE_CODE_TMPDIR。無ければ ''。 */
async function settingsTmpdir(probe: CleanupProbe, claudeDir: string): Promise<string> {
    const [head] = await probe.readHeads([probe.join(claudeDir, SETTINGS_FILE)], SETTINGS_MAX_BYTES);
    if (!head) return '';
    try {
        const settings = JSON.parse(head.toString('utf8')) as { env?: Record<string, unknown> };
        const value = settings.env?.[TMPDIR_VARIABLE];
        return typeof value === 'string' ? value : '';
    } catch {
        return '';
    }
}

/**
 * Claude Code が一時物を置くフォルダを、重複を除いて返す（先頭が既定の一時フォルダ）。
 * OS の一時フォルダと、CLAUDE_CODE_TMPDIR（プロセス環境と settings.json の env）。
 */
export async function claudeTempBases(probe: CleanupProbe, claudeDir: string): Promise<string[]> {
    const bases = [...(await probe.tempDirs())];
    const custom = [await probe.envVar(TMPDIR_VARIABLE), await settingsTmpdir(probe, claudeDir)]
        .map(value => value.trim())
        .filter(value => value.length > 0 && isAbsolutePathOn(probe.os, value));
    if (custom.length > 0) {
        for (const real of await probe.realPaths(custom)) {
            if (real) bases.push(real);
        }
    }
    const unique = new Map(bases.map(base => [probe.os === 'win32' ? base.toLowerCase() : base, base]));
    return [...unique.values()];
}

/** 一時物を置くフォルダの直下にある一時ルートを返す。リンクではない、実行ユーザー所有のディレクトリだけを扱う。 */
export async function claudeTempRoots(probe: CleanupProbe, bases: readonly string[]): Promise<string[]> {
    const roots: string[] = [];
    for (const base of bases) {
        const found =
            probe.os === 'win32'
                ? await probe.listNested(probe.join(base, WINDOWS_TEMP_ROOT), 0)
                : (await probe.listNested(base, 1)).filter(entry => POSIX_TEMP_ROOT.test(entry.rel));
        for (const entry of found) {
            if (entry.type === 'dir' && entry.ownedBySelf) roots.push(entry.path);
        }
    }
    return roots;
}
