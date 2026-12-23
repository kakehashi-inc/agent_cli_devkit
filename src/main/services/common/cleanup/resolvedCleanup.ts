import type {
    AgentEnvironment,
    CleanupCandidate,
    CleanupCandidateSpec,
    CleanupChild,
    CleanupChildBadge,
    CleanupInUseSession,
    CleanupRelatedChild,
} from '../../../../shared/agents/types';
import type { CleanupProbe } from './CleanupProbe';
import type { CleanupBlock } from './handledCleanup';

/** リゾルバが解決した子要素（環境内の実パス付き）。 */
export interface ResolvedChild {
    // 候補内で一意の識別子
    name: string;
    // 画面に表示する名前（無ければ name を表示する）
    displayName?: string;
    // 対応するワークスペースのパスを特定できない子要素
    pathUnknown?: boolean;
    // 名前の横に添える状態の表示
    badges?: CleanupChildBadge[];
    // 環境内の絶対パス
    path: string;
    // 削除のしかた（'link' はリンク自体だけを外す）
    type: 'file' | 'dir' | 'link';
    size: number;
    fileCount: number;
}

/** 画面表示用の候補に組み立てる子要素（リゾルバ・ハンドラーが返したもの）。 */
export type CandidateSource = Pick<
    ResolvedChild,
    'name' | 'displayName' | 'pathUnknown' | 'badges' | 'size' | 'fileCount'
> & {
    sizeUnknown?: boolean;
    // 使用中の可能性があると判定した根拠（あれば、承認されたときだけ削除する）
    inUseSessions?: CleanupInUseSession[];
    // 中身のうち使用中の可能性があるものの件数
    inUseParts?: number;
    // 本体が既に無く、付随する一時物だけが残っている子要素
    orphan?: boolean;
    // パス不明の印に使う文言の i18n キー
    pathUnknownLabelKey?: string;
    // この子要素を共有している複数のパス
    sharedPaths?: string[];
    // 削除の確認で一緒に削除するかを選べる、同じ候補の子要素
    relatedChildren?: CleanupRelatedChild[];
};

/**
 * 候補の子要素を環境ごとに解決する。名前・場所・中身で対象を特定し、削除できるものだけを返す。
 * 削除の直前にも呼び直して、対象を特定し直す。
 */
export type CleanupResolver = (probe: CleanupProbe) => Promise<ResolvedChild[]>;

export const MINUTE_MS = 60_000;

/** ホーム相対パス（区切りは '/'）を環境内の絶対パスにする。 */
export async function homePath(probe: CleanupProbe, rel: string): Promise<string> {
    return probe.join(await probe.homeDir(), ...rel.split('/'));
}

/** 環境の中の、一覧するフォルダーの絶対パスを求める処理。 */
export type CleanupDirs = (probe: CleanupProbe) => Promise<string[]>;

/** OS の一時フォルダの直下を一覧する。 */
export const inTempDirs: CleanupDirs = probe => probe.tempDirs();

/** ホーム相対パス（区切りは '/'）のフォルダーの直下を一覧する。 */
export function inHomeDirs(...rels: string[]): CleanupDirs {
    return probe => Promise.all(rels.map(rel => homePath(probe, rel)));
}

/**
 * フォルダー直下のエントリのうち、名前が matches を満たす実行ユーザーのものを子要素にするリゾルバ。
 * リンクはリンク自体だけを外す。同じ名前が複数のフォルダーにある場合は、2 つ目からパスを識別子にする。
 */
export function entriesResolver(dirs: CleanupDirs, matches: (name: string) => boolean): CleanupResolver {
    return async probe => {
        const children = new Map<string, ResolvedChild>();
        for (const dir of await dirs(probe)) {
            for (const entry of await probe.list(dir, matches)) {
                if (!entry.ownedBySelf) continue;
                const name = children.has(entry.name) ? entry.path : entry.name;
                children.set(name, {
                    name,
                    path: entry.path,
                    type: entry.type === 'other' ? 'link' : entry.type,
                    size: entry.size,
                    fileCount: entry.fileCount,
                });
            }
        }
        return [...children.values()];
    };
}

/** リゾルバを実行する。失敗した場合はログを残して空配列（対象なし）を返す。 */
export async function resolveChildren(
    resolver: CleanupResolver,
    probe: CleanupProbe,
    key: string,
    env: AgentEnvironment
): Promise<ResolvedChild[]> {
    try {
        return await resolver(probe);
    } catch (error) {
        console.error(`Failed to resolve cleanup candidate ${key} (${JSON.stringify(env)}):`, error);
        return [];
    }
}

/** 候補の定義のうち、画面の表示に使う文言のキーと種類を候補へ引き継ぐ。 */
export function candidateTextKeys(
    spec: CleanupCandidateSpec
): Pick<CleanupCandidate, 'confirmWarningKey' | 'noticeKey' | 'kind'> {
    return {
        ...(spec.confirmWarningKey ? { confirmWarningKey: spec.confirmWarningKey } : {}),
        ...(spec.noticeKey ? { noticeKey: spec.noticeKey } : {}),
        ...(spec.kind ? { kind: spec.kind } : {}),
    };
}

/** この環境で使えない候補を組み立てる。行と注記を表示し、選択できない。 */
export function toBlockedCandidate(spec: CleanupCandidateSpec, block: CleanupBlock): CleanupCandidate {
    return {
        key: spec.key,
        exists: false,
        size: 0,
        fileCount: 0,
        defaultChecked: false,
        expandable: spec.expandable,
        childKind: spec.childKind,
        ...candidateTextKeys(spec),
        noticeKey: block.noticeKey,
        ...(block.noticeParams ? { noticeParams: block.noticeParams } : {}),
        blocked: true,
    };
}

/**
 * 解決済みの子要素から画面表示用の候補を組み立てる。
 * サイズ・件数は、承認しなくても削除できる子要素（inUseSessions の無いもの）だけの合計とする。
 */
export function toResolvedCandidate(
    spec: CleanupCandidateSpec,
    resolved: readonly CandidateSource[]
): CleanupCandidate {
    const deletable = resolved.filter(child => !child.inUseSessions?.length);
    const children: CleanupChild[] = resolved
        .map(child => ({
            name: child.name,
            ...(child.displayName ? { displayName: child.displayName } : {}),
            ...(child.pathUnknown ? { pathUnknown: true } : {}),
            ...(child.pathUnknownLabelKey ? { pathUnknownLabelKey: child.pathUnknownLabelKey } : {}),
            ...(child.badges?.length ? { badges: child.badges } : {}),
            ...(child.sharedPaths?.length ? { sharedPaths: child.sharedPaths } : {}),
            ...(child.relatedChildren?.length ? { relatedChildren: child.relatedChildren } : {}),
            size: child.size,
            fileCount: child.fileCount,
            ...(child.sizeUnknown ? { sizeUnknown: true } : {}),
            ...(child.orphan ? { orphan: true } : {}),
            ...(child.inUseParts ? { inUseParts: child.inUseParts } : {}),
            ...(child.inUseSessions?.length ? { inUseSessions: child.inUseSessions } : {}),
        }))
        .sort((a, b) => b.size - a.size);
    return {
        key: spec.key,
        exists: children.length > 0,
        size: deletable.reduce((sum, child) => sum + child.size, 0),
        fileCount: deletable.reduce((sum, child) => sum + child.fileCount, 0),
        defaultChecked: spec.defaultChecked,
        expandable: true,
        childKind: spec.childKind,
        children,
        ...(children.length > 0 && children.every(child => child.sizeUnknown) ? { sizeUnknown: true } : {}),
        ...candidateTextKeys(spec),
    };
}

/**
 * 子要素を解決し直したうえで、選択されたものを削除し、削除できなかった子要素名を返す。
 * - names='all'（候補全体の選択）: すべてを削除する。
 * - names=名前の配列（個別選択）: 選択された名前だけを削除する。解決結果に無い名前（既に無いもの・対象外のもの）は
 *   何もしない。
 * OS のファイルロックなどで削除できずに残ったパスを failedPaths に追加する。
 */
export async function deleteResolvedChildren(
    resolver: CleanupResolver,
    probe: CleanupProbe,
    key: string,
    env: AgentEnvironment,
    names: 'all' | string[],
    failedPaths: string[]
): Promise<string[]> {
    let resolved: ResolvedChild[];
    try {
        resolved = await resolver(probe);
    } catch (error) {
        console.error(`Failed to resolve cleanup candidate ${key} (${JSON.stringify(env)}):`, error);
        return names === 'all' ? [key] : [...names];
    }
    const wanted = names === 'all' ? null : new Set(names);
    const skipped: string[] = [];
    const targets = resolved.filter(child => !wanted || wanted.has(child.name));
    const left = await probe.removeReporting(targets.map(child => ({ path: child.path, type: child.type })));
    targets.forEach((child, i) => {
        if (left[i].length > 0) {
            console.error(`Failed to remove ${child.path} (${JSON.stringify(env)})`);
            skipped.push(child.name);
            failedPaths.push(...left[i]);
        }
    });
    return skipped;
}

/** 削除するホーム相対パスの対象（区切りは '/'）。 */
export interface HomeTarget {
    rel: string;
    type: 'file' | 'dir';
}

/**
 * ホーム相対パスの対象を、OS のファイルロックなどで消せないものを飛ばして削除する。対象ごとにすべて削除できた
 * （もともと無かった場合を含む）かを返し、削除できずに残ったパスを failedPaths に追加する。
 * ホームを解決できない場合はログを残し、何も削除せずにすべて削除できなかったものとして返す。
 */
export async function removeHomeTargets(
    probe: CleanupProbe,
    env: AgentEnvironment,
    targets: readonly HomeTarget[],
    failedPaths: string[]
): Promise<boolean[]> {
    if (targets.length === 0) return [];
    let home: string;
    try {
        home = await probe.homeDir();
    } catch (error) {
        console.error(`Failed to resolve the home directory (${JSON.stringify(env)}):`, error);
        return targets.map(() => false);
    }
    const left = await probe.removeReporting(
        targets.map(target => ({ path: probe.join(home, ...target.rel.split('/')), type: target.type }))
    );
    return left.map((paths, i) => {
        if (paths.length === 0) return true;
        console.error(`Failed to remove ${targets[i].rel} (${JSON.stringify(env)})`);
        failedPaths.push(...paths);
        return false;
    });
}
