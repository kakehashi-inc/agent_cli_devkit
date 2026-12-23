import { promises as nodeFs } from 'fs';
import { GROK_DIR, GROK_OLD_VERSION_CLEANUP_KEYS } from '../../../shared/agents/grok/constants';
import type { ProbeEntry } from '../common/cleanup/CleanupProbe';
import { homePath } from '../common/cleanup/resolvedCleanup';
import { shellQuote } from '../common/wsl/wslFileScripts';
import {
    removeTargetOf,
    targetRowCleanup,
    type GrokCleanupContext,
    type GrokRowCleanup,
    type GrokTargetRow,
} from './grokCleanupRows';
import { findEmbeddedTexts } from './grokEmbeddedText';

const BIN_REL = `${GROK_DIR}/bin`;
const RUNTIME_REL = `${GROK_DIR}/runtime`;
const DOWNLOADS_REL = `${GROK_DIR}/downloads`;
// ~/.grok/bin の起動用ファイル。
const BIN_LAUNCHERS = ['grok', 'grok.exe'];
// 更新時に実行ファイルを退避した名前（grok.exe.old、agent.exe.old.<pid>-<seq>.old、.stale が付くもの、
// 更新に失敗したときに戻すための grok.rollback.bak）。
const MOVED_ASIDE = /\.(?:(?:old|stale)(?:[.-]|$)|rollback\.bak$)/i;
// バージョンの付いた実行ファイルの名前。
const VERSIONED_BINARY = /^grok-(\d[0-9A-Za-z.+-]*?)(\.exe)?$/i;
// 展開の途中や置き換えの途中で残った、実行環境のフォルダーの名前。
const RUNTIME_REMNANT = /^\.(?:staging|stale)-/;
// 実行環境のフォルダーと付随物の名前に入る、内容の sha256。
const RUNTIME_ID = /[0-9a-f]{64}/;
// Windows で Grok が取得した Git を置く場所（ローカルのアプリデータのフォルダーからの相対）。
const GIT_DIR_SEGMENTS = ['grok', 'git'];
const LOCAL_APP_DATA_REL = 'AppData/Local';
const GIT_VERSION = /^\d+(?:\.[0-9A-Za-z]+)+$/;

/** パスの最後の要素（区切りは '/' と '\'）。 */
function lastSegment(path: string): string {
    return (
        path
            .split(/[\\/]/)
            .filter(segment => segment.length > 0)
            .pop() ?? ''
    );
}

/** バージョン文字列の数値優先比較（'0.2.93' < '0.2.100' となるよう各セグメントを数値比較する）。 */
export function compareVersions(a: string, b: string): number {
    const pa = a.split(/[.+-]/);
    const pb = b.split(/[.+-]/);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const sa = pa[i] ?? '';
        const sb = pb[i] ?? '';
        const na = Number.parseInt(sa, 10);
        const nb = Number.parseInt(sb, 10);
        const aNum = Number.isFinite(na);
        const bNum = Number.isFinite(nb);
        if (aNum && bNum) {
            if (na !== nb) return na - nb;
        } else if (aNum !== bNum) {
            // 数値セグメントを非数値より新しいとみなす（'93' > 'alpha' 等）。
            return aNum ? 1 : -1;
        } else {
            const order = sa.localeCompare(sb);
            if (order !== 0) return order;
        }
    }
    return 0;
}

/** 更新時に退避された実行ファイルの名前か。 */
export function isMovedAside(name: string): boolean {
    return MOVED_ASIDE.test(name);
}

/**
 * bin の名前の一覧から、旧バージョンの実行ファイルと退避された実行ファイルを返す。
 * - 退避された実行ファイルは常に対象。
 * - grok-<version> 形式は最新以外を対象とし、1 種類以下なら対象にしない。それ以外の名前は対象にしない。
 * - launcherTargets（起動用ファイルの参照先）に含まれるものは残す。null（参照先が分からない）の場合は、
 *   バージョン付きのファイルをすべて残す。
 */
export function oldBinaries(names: readonly string[], launcherTargets: ReadonlySet<string> | null): string[] {
    const versioned = names
        .filter(name => !isMovedAside(name))
        .map(name => ({ name, version: VERSIONED_BINARY.exec(name)?.[1] }))
        .filter((item): item is { name: string; version: string } => item.version !== undefined);
    const newest = versioned
        .map(item => item.version)
        .sort(compareVersions)
        .pop();
    const old = launcherTargets === null ? [] : versioned.filter(item => item.version !== newest);
    return [...old.map(item => item.name), ...names.filter(isMovedAside)]
        .filter(name => !launcherTargets?.has(name))
        .sort();
}

/**
 * 起動用の grok / grok.exe がシンボリックリンクの場合の参照先のファイル名（リンクが指す名前と、リンクをたどりきった
 * 実体の名前）。リンクでなければ含めない。参照先を読めない場合は null。
 * WSL の Linux のシンボリックリンクは UNC 経由で読めないため、distro 内の readlink で読む。
 */
async function readLauncherTargets({ env, fs, detector }: GrokCleanupContext): Promise<Set<string> | null> {
    const targets = new Set<string>();
    if (env.kind === 'wsl') {
        if (!env.distro) return null;
        const script = [
            ...BIN_LAUNCHERS.map(
                name =>
                    `p="$HOME"/${shellQuote(`${BIN_REL}/${name}`)}; ` +
                    `if [ -L "$p" ]; then printf 'L\\t%s\\t%s\\n' "$(readlink -- "$p")" "$(readlink -f -- "$p")"; fi`
            ),
            'echo END',
        ].join('\n');
        let lines: string[];
        try {
            lines = (await detector.runInDistro(env.distro, script)).toString('utf8').split(/\r?\n/);
        } catch (error) {
            console.error(`Failed to read the Grok launcher (${env.distro}):`, error);
            return null;
        }
        if (!lines.includes('END')) return null;
        for (const line of lines.filter(item => item.startsWith('L\t'))) {
            for (const target of line.split('\t').slice(1)) {
                if (lastSegment(target)) targets.add(lastSegment(target));
            }
        }
        return targets;
    }
    for (const name of BIN_LAUNCHERS) {
        const abs = await fs.resolveRealPath(`${BIN_REL}/${name}`);
        if (abs === null) return null;
        try {
            if (!(await nodeFs.lstat(abs)).isSymbolicLink()) continue;
            targets.add(lastSegment(await nodeFs.readlink(abs)));
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
            console.error(`Failed to read the Grok launcher ${abs}:`, error);
            return null;
        }
        try {
            targets.add(lastSegment(await nodeFs.realpath(abs)));
        } catch {
            // リンク先が無い場合は、リンクが指す名前だけを保護する
        }
    }
    return targets;
}

/** エントリをまとめた行。 */
function toRow(name: string, entries: readonly ProbeEntry[]): GrokTargetRow {
    return {
        source: {
            name,
            size: entries.reduce((sum, entry) => sum + entry.size, 0),
            fileCount: entries.reduce((sum, entry) => sum + entry.fileCount, 0),
        },
        targets: entries.map(removeTargetOf),
    };
}

/** bin の旧バージョンの実行ファイルと、退避された実行ファイル。 */
async function listOldBinaries(context: GrokCleanupContext): Promise<GrokTargetRow[]> {
    const { probe } = context;
    const files = (await probe.list(await homePath(probe, BIN_REL), () => true)).filter(entry => entry.type !== 'dir');
    if (files.length === 0) return [];
    const old = new Set(
        oldBinaries(
            files.map(file => file.name),
            await readLauncherTargets(context)
        )
    );
    return files.filter(file => old.has(file.name)).map(file => toRow(file.name, [file]));
}

/** bin にある現行の実行ファイルの実体のパス。同じ大きさと日時のファイルは複製とみなして 1 つにする。 */
async function currentExecutables({ probe }: GrokCleanupContext): Promise<string[]> {
    const entries = await probe.list(await homePath(probe, BIN_REL), name => !isMovedAside(name));
    const files = new Map<string, string>();
    for (const entry of entries) {
        if (entry.type === 'file') files.set(`${entry.size}:${entry.mtimeMs}`, entry.path);
    }
    const links = await probe.realPaths(entries.filter(entry => entry.type === 'other').map(entry => entry.path));
    return [...new Set([...files.values(), ...links.filter((path): path is string => path !== null)])];
}

/**
 * 実行環境の旧バージョン。現行の実行ファイルに埋め込まれた sha256 のものと、最後に使われたものを残す。
 * 現行の sha256 を見つけられないときは、展開の途中などで残ったものだけを対象にする。
 */
async function listOldRuntimes(context: GrokCleanupContext): Promise<GrokTargetRow[]> {
    const { probe, env, detector } = context;
    const entries = await probe.list(await homePath(probe, RUNTIME_REL), () => true);
    const remnants = entries.filter(entry => RUNTIME_REMNANT.test(entry.name));
    const byId = new Map<string, ProbeEntry[]>();
    for (const entry of entries) {
        const id = RUNTIME_REMNANT.test(entry.name) ? undefined : RUNTIME_ID.exec(entry.name)?.[0];
        if (id !== undefined) byId.set(id, [...(byId.get(id) ?? []), entry]);
    }
    const rows = remnants.map(entry => toRow(entry.name, [entry]));
    if (byId.size < 2) return rows;
    const embedded = await findEmbeddedTexts(env, detector, await currentExecutables(context), [...byId.keys()]);
    if (embedded === null || embedded.size === 0) return rows;
    const usedAt = (items: readonly ProbeEntry[]) => Math.max(...items.map(item => item.mtimeMs));
    const [lastUsed] = [...byId].sort(([, a], [, b]) => usedAt(b) - usedAt(a))[0];
    const old = [...byId].filter(([id]) => !embedded.has(id) && id !== lastUsed);
    return [...rows, ...old.map(([id, items]) => toRow(id, items))];
}

/**
 * 更新のときに取得した実行ファイル。bin のリンクの実体と、downloads の中のリンクとその実体は残す。
 * Windows 以外で bin のリンクが downloads を指していなければ、どれが現行か分からないので対象にしない。
 */
async function listDownloads({ probe }: GrokCleanupContext): Promise<GrokTargetRow[]> {
    const entries = await probe.list(await homePath(probe, DOWNLOADS_REL), () => true);
    const files = entries.filter(entry => entry.type !== 'other');
    if (files.length === 0) return [];
    const binaries = await probe.list(await homePath(probe, BIN_REL), () => true);
    const linked = [...binaries, ...entries].filter(entry => entry.type === 'other').map(entry => entry.path);
    const [linkTargets, realFiles] = await Promise.all([
        probe.realPaths(linked),
        probe.realPaths(files.map(file => file.path)),
    ]);
    const inUse = new Set(linkTargets);
    // 実体のパスが分からないものは、リンクの実体かを確かめられないので残す
    const kept = files.filter((_, i) => realFiles[i] === null || inUse.has(realFiles[i]));
    if (probe.os !== 'win32' && kept.length === 0) return [];
    return files.filter(file => !kept.includes(file)).map(file => toRow(file.name, [file]));
}

/** Grok が取得した Git の旧バージョン。番号と日時の両方が最も新しいものを現行とみなし、食い違うときは対象にしない。 */
async function listOldGits({ probe }: GrokCleanupContext): Promise<GrokTargetRow[]> {
    if (probe.os !== 'win32') return [];
    const base = (await probe.envVar('LOCALAPPDATA')) || (await homePath(probe, LOCAL_APP_DATA_REL));
    const listed = await probe.list(probe.join(base, ...GIT_DIR_SEGMENTS), name => GIT_VERSION.test(name));
    const versions = listed.filter(entry => entry.type === 'dir').sort((a, b) => compareVersions(b.name, a.name));
    const [newest, ...old] = versions;
    return old.every(entry => entry.mtimeMs < newest.mtimeMs) ? old.map(entry => toRow(entry.name, [entry])) : [];
}

/** 旧バージョンの候補の行の解決と削除（候補キー → 処理）。 */
export const GROK_OLD_VERSION_CLEANUPS: Record<string, GrokRowCleanup> = {
    [GROK_OLD_VERSION_CLEANUP_KEYS.BIN]: targetRowCleanup('old executables', listOldBinaries),
    [GROK_OLD_VERSION_CLEANUP_KEYS.RUNTIME]: targetRowCleanup('old runtimes', listOldRuntimes),
    [GROK_OLD_VERSION_CLEANUP_KEYS.DOWNLOADS]: targetRowCleanup('downloads', listDownloads),
    [GROK_OLD_VERSION_CLEANUP_KEYS.GIT]: targetRowCleanup('old Git versions', listOldGits),
};
