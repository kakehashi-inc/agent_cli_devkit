import type { AgentEnvironment } from '../../../shared/agents/types';
import type { CleanupProbe, ProbeEntry, RemoveTarget } from '../common/cleanup/CleanupProbe';
import {
    deleteResolvedChildren,
    resolveChildren,
    type CandidateSource,
    type CleanupResolver,
} from '../common/cleanup/resolvedCleanup';
import type { SqliteStore } from '../common/sqlite/sqliteStore';
import type { HomeFs } from '../common/wsl/HomeFs';
import type { WslDetector } from '../common/wsl/WslDetector';

/** 1 回のスキャン・削除で共有する環境の操作。 */
export interface GrokCleanupContext {
    probe: CleanupProbe;
    fs: HomeFs;
    env: AgentEnvironment;
    store: SqliteStore;
    detector: WslDetector;
}

/** 削除の結果。skipped は消せなかった子要素名、failedPaths は残ったパス。 */
export interface GrokRemoval {
    skipped: string[];
    failedPaths: string[];
}

/** 子要素を行として一覧し、選ばれた行を削除する処理。 */
export interface GrokRowCleanup {
    rows: (context: GrokCleanupContext) => Promise<CandidateSource[]>;
    remove: (context: GrokCleanupContext, key: string, names: 'all' | readonly string[]) => Promise<GrokRemoval>;
}

/** 行 1 つと、その行で削除する対象。 */
export interface GrokTargetRow {
    source: CandidateSource;
    targets: RemoveTarget[];
}

/** 一覧したエントリの削除の対象。リンクはリンク自体だけを外す。 */
export function removeTargetOf(entry: Pick<ProbeEntry, 'path' | 'type'>): RemoveTarget {
    return { path: entry.path, type: entry.type === 'other' ? 'link' : entry.type };
}

/** 走査に失敗したらログを残して空にする行の解決。 */
export async function resolveRows(
    context: GrokCleanupContext,
    label: string,
    resolve: () => Promise<CandidateSource[]>
): Promise<CandidateSource[]> {
    try {
        return await resolve();
    } catch (error) {
        console.error(`Failed to resolve Grok ${label} (${JSON.stringify(context.env)}):`, error);
        return [];
    }
}

/**
 * 対象をまとめて削除する。選ばれた行のうち残ったものがある行と、一覧に無い名前を skipped に、残ったパスを failedPaths に入れる。
 */
export async function removeRows(
    context: GrokCleanupContext,
    rows: readonly { name: string; targets: readonly RemoveTarget[] }[],
    names: 'all' | readonly string[]
): Promise<GrokRemoval> {
    const wanted = names === 'all' ? null : new Set(names);
    const chosen = rows.filter(row => !wanted || wanted.has(row.name));
    const left = await context.probe.removeReporting(chosen.flatMap(row => row.targets));
    const known = new Set(rows.map(row => row.name));
    const unmatched = names === 'all' ? [] : names.filter(name => !known.has(name));
    const removal: GrokRemoval = { skipped: [...unmatched], failedPaths: [] };
    let index = 0;
    for (const row of chosen) {
        const remaining = left.slice(index, index + row.targets.length).flat();
        index += row.targets.length;
        if (remaining.length > 0) {
            console.error(`Failed to remove ${row.name} (${JSON.stringify(context.env)})`);
            removal.skipped.push(row.name);
            removal.failedPaths.push(...remaining);
        }
    }
    return removal;
}

/** 行を求める処理から、一覧と削除を作る。削除の直前に行を求め直し、求められなければ何も消さない。 */
export function targetRowCleanup(
    label: string,
    list: (context: GrokCleanupContext) => Promise<GrokTargetRow[]>
): GrokRowCleanup {
    return {
        rows: context => resolveRows(context, label, async () => (await list(context)).map(row => row.source)),
        remove: async (context, key, names) => {
            let rows: GrokTargetRow[];
            try {
                rows = await list(context);
            } catch (error) {
                console.error(`Failed to resolve Grok ${label} (${JSON.stringify(context.env)}):`, error);
                return { skipped: names === 'all' ? [key] : [...names], failedPaths: [] };
            }
            return removeRows(
                context,
                rows.map(({ source, targets }) => ({ name: source.name, targets })),
                names
            );
        },
    };
}

/** 子要素のリゾルバから、一覧と削除を作る。 */
export function resolverCleanup(key: string, resolver: CleanupResolver): GrokRowCleanup {
    return {
        rows: ({ probe, env }) => resolveChildren(resolver, probe, key, env),
        remove: async ({ probe, env }, _key, names) => {
            const failedPaths: string[] = [];
            const skipped = await deleteResolvedChildren(
                resolver,
                probe,
                key,
                env,
                names === 'all' ? 'all' : [...names],
                failedPaths
            );
            return { skipped, failedPaths };
        },
    };
}
