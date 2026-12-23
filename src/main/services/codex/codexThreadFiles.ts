import { CODEX_DIR } from '../../../shared/agents/codex/constants';
import type { CleanupProbe } from '../common/cleanup/CleanupProbe';
import { homePath, type CleanupResolver, type ResolvedChild } from '../common/cleanup/resolvedCleanup';
import { parseRolloutFileName } from './codexRollouts';
import { walkSessionTrees } from './codexThreadLayout';

// 図表などの成果物を置く、~/.codex の直下のフォルダ。
export const VISUALIZATIONS_DIR = 'visualizations';
// visualizations/YYYY/MM/DD/<スレッド ID> の深さ。
export const VISUALIZATION_DEPTH = 4;
// フックの長い出力を置く、OS の一時フォルダの中のフォルダ。直下がスレッド ID ごとのフォルダ。
const HOOK_OUTPUTS_DIR = 'hook_outputs';
const THREAD_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const DATE_PART = /^\d{2,4}$/;

/** 名前にスレッド ID を含むものを直下に置くフォルダ。 */
interface ThreadEntryDir {
    dir: string;
    type: 'file' | 'dir';
    /** 名前からスレッド ID を取り出す。取り出せなければ ''。 */
    ownerOf(name: string): string;
}

const withSuffix = (suffix: string) => (name: string) => (name.endsWith(suffix) ? name.slice(0, -suffix.length) : '');
const wholeName = (name: string) => name;

// スレッドごとのファイルとフォルダ（~/.codex の直下のフォルダ）のうち、フォルダ全体が独立した候補になっているもの。
const LISTED_ENTRY_DIRS: readonly ThreadEntryDir[] = [
    // <ID>.<取得の番号>.sh など
    { dir: 'shell_snapshots', type: 'file', ownerOf: name => name.slice(0, Math.max(0, name.indexOf('.'))) },
    { dir: 'generated_images', type: 'dir', ownerOf: wholeName },
];

// スレッドごとのファイルとフォルダ（~/.codex の直下のフォルダ）のうち、独立した候補の無いもの。
const UNLISTED_ENTRY_DIRS: readonly ThreadEntryDir[] = [
    { dir: 'thread-writer-locks', type: 'file', ownerOf: withSuffix('.lock') },
    { dir: 'rollout-migrations', type: 'file', ownerOf: withSuffix('.pending') },
    { dir: 'tui-luna-reserve', type: 'file', ownerOf: withSuffix('.json') },
    { dir: 'tui-thread-reference-capabilities', type: 'file', ownerOf: wholeName },
    { dir: 'visualization-viewers', type: 'dir', ownerOf: wholeName },
];

/** スレッドごとのファイルかフォルダ 1 件。 */
interface ThreadEntry extends ResolvedChild {
    threadId: string;
}

/** 各フォルダの直下から、持ち主のスレッドが owned を満たすものを集める。name は ~/.codex か一時フォルダからの相対パス。 */
async function listThreadEntries(
    probe: CleanupProbe,
    entryDirs: readonly ThreadEntryDir[],
    owned: (threadId: string) => boolean
): Promise<ThreadEntry[]> {
    const codexDir = await homePath(probe, CODEX_DIR);
    const sources = [
        ...entryDirs.map(item => ({ ...item, path: probe.join(codexDir, item.dir) })),
        ...(await probe.tempDirs()).map(temp => ({
            dir: HOOK_OUTPUTS_DIR,
            type: 'dir' as const,
            ownerOf: wholeName,
            path: probe.join(temp, HOOK_OUTPUTS_DIR),
        })),
    ];
    const entries: ThreadEntry[] = [];
    for (const { dir, type, ownerOf, path } of sources) {
        for (const entry of await probe.list(path, name => owned(ownerOf(name)))) {
            if (entry.type !== type || !entry.ownedBySelf) continue;
            entries.push({
                threadId: ownerOf(entry.name),
                name: `${dir}/${entry.name}`,
                path: entry.path,
                type,
                size: entry.size,
                fileCount: entry.fileCount,
            });
        }
    }
    return entries;
}

/** ids のスレッドのファイルとフォルダ（visualizations を除く）。 */
export function listFilesOfThreads(probe: CleanupProbe, ids: ReadonlySet<string>): Promise<ThreadEntry[]> {
    return listThreadEntries(probe, [...LISTED_ENTRY_DIRS, ...UNLISTED_ENTRY_DIRS], id => ids.has(id));
}

/** 親の相対パスを深い順に返す（rel 自身は含まない）。 */
export function ancestorsOf(rel: string): string[] {
    const parts = rel.split('/');
    return parts.slice(0, -1).map((_, i) => parts.slice(0, parts.length - 1 - i).join('/'));
}

/**
 * visualizations の中で、残すものを含まない最も浅いフォルダ。残すものは、isOrphan を満たさないスレッドのフォルダと、
 * 日付とスレッド ID の形でないもの。
 */
async function listOrphanVisualizations(
    probe: CleanupProbe,
    isOrphan: (threadId: string) => boolean
): Promise<ResolvedChild[]> {
    const root = await homePath(probe, `${CODEX_DIR}/${VISUALIZATIONS_DIR}`);
    const kept = new Set<string>();
    const removable: string[] = [];
    for (let depth = 1; depth <= VISUALIZATION_DEPTH; depth++) {
        for (const entry of await probe.listNested(root, depth)) {
            const name = entry.rel.split('/').pop() ?? '';
            const matches = depth === VISUALIZATION_DEPTH ? isOrphan(name) : DATE_PART.test(name);
            if (entry.type === 'dir' && entry.ownedBySelf && matches) removable.push(entry.rel);
            else [entry.rel, ...ancestorsOf(entry.rel)].forEach(rel => kept.add(rel));
        }
    }
    const tops = removable.filter(rel => !kept.has(rel) && ancestorsOf(rel).every(parent => kept.has(parent)));
    const children: ResolvedChild[] = [];
    for (const parent of new Set(tops.map(rel => ancestorsOf(rel)[0] ?? ''))) {
        const relOf = (name: string) => (parent === '' ? name : `${parent}/${name}`);
        const dir = parent === '' ? root : probe.join(root, ...parent.split('/'));
        for (const entry of await probe.list(dir, name => tops.includes(relOf(name)))) {
            children.push({
                name: `${VISUALIZATIONS_DIR}/${relOf(entry.name)}`,
                path: entry.path,
                type: 'dir',
                size: entry.size,
                fileCount: entry.fileCount,
            });
        }
    }
    return children;
}

/**
 * セッションのファイルが sessions にも archived_sessions にも無いスレッドの、独立した候補の無いファイルとフォルダ。
 * セッションのフォルダに読めないものかリンクがあれば、セッションの有無を判定できないので何も対象にしない。
 */
export const resolveThreadLeftovers: CleanupResolver = async probe => {
    const trees = await walkSessionTrees(probe);
    const roots = await Promise.all(trees.map(tree => probe.listNested(tree.root, 0)));
    if (roots.flat().some(root => root.type !== 'dir')) return [];
    if (trees.some(tree => tree.unlisted.length > 0 || tree.links.length > 0)) return [];
    const stored = new Set<string>();
    for (const file of trees.flatMap(tree => tree.files)) {
        const rollout = parseRolloutFileName(file.name);
        if (rollout) stored.add(rollout.threadId).add(rollout.rolloutId);
    }
    const isOrphan = (threadId: string) => THREAD_ID.test(threadId) && !stored.has(threadId);
    const entries = await listThreadEntries(probe, UNLISTED_ENTRY_DIRS, isOrphan);
    return [
        ...entries.map(({ name, path, type, size, fileCount }) => ({ name, path, type, size, fileCount })),
        ...(await listOrphanVisualizations(probe, isOrphan)),
    ];
};
