import { DATABASE_COMPACTION_CLEANUP_KEY } from '../../../shared/agents/databaseCompaction';
import {
    GROK_DIR,
    GROK_WSL_CLI_TEST,
    CLEANUP_CANDIDATES,
    GROK_SESSIONS_CLEANUP_KEY,
    OTHER_CLEANUP_ITEMS,
} from '../../../shared/agents/grok/constants';
import {
    GrokEnvironment,
    CleanupCandidate,
    CleanupEnvReport,
    CleanupSelection,
    OSType,
    OtherCleanupItemStatus,
    OtherCleanupReport,
    OtherCleanupSelection,
} from '../../../shared/agents/grok/types';
import { withLocations } from '../common/cleanup/candidateLocation';
import { createCleanupProbe } from '../common/cleanup/CleanupProbe';
import { listHandled, type CleanupHandler } from '../common/cleanup/handledCleanup';
import {
    candidateTextKeys,
    removeHomeTargets,
    toBlockedCandidate,
    toResolvedCandidate,
} from '../common/cleanup/resolvedCleanup';
import { createSqliteStore } from '../common/sqlite/createSqliteStore';
import { compactSelectedDatabases, createDatabaseCompactionHandler } from '../common/sqlite/databaseCompaction';
import { HomeFs } from '../common/wsl/HomeFs';
import { WslDetector } from '../common/wsl/WslDetector';
import { clearYamlList, countYamlListEntries, needsYamlListNormalize } from '../../utils/yamlPreserve';
import { resolverCleanup, type GrokCleanupContext, type GrokRowCleanup } from './grokCleanupRows';
import { listGrokDatabases } from './grokHostStore';
import { GROK_LEFTOVER_CLEANUPS } from './grokLeftovers';
import { GROK_OLD_VERSION_CLEANUPS } from './grokOldVersions';
import { completeGrokSessionCandidate, GROK_PROJECT_CLEANUPS } from './grokProjectCleanup';
import { GROK_TEMP_CLEANUP_RESOLVERS } from './grokTempCleanupResolvers';

const OTHER_VALID_KEYS = new Set(OTHER_CLEANUP_ITEMS.map(i => i.key));
// 子要素を行として一覧し、行ごとに削除する候補の処理（候補キー → 処理）。
const ROW_CLEANUPS: Record<string, GrokRowCleanup> = {
    ...GROK_PROJECT_CLEANUPS,
    ...GROK_LEFTOVER_CLEANUPS,
    ...GROK_OLD_VERSION_CLEANUPS,
    ...Object.fromEntries(
        Object.entries(GROK_TEMP_CLEANUP_RESOLVERS).map(([key, resolver]) => [key, resolverCleanup(key, resolver)])
    ),
};

/**
 * Grok CLI のデータディレクトリ（~/.grok 配下）と、OS の一時フォルダに残った Grok の一時物などの
 * クリーンアップを行う。
 * - 対象は履歴／メモリ／ログ／診断データ／キャッシュ／旧バージョンの実行ファイル／一時ファイルと、ワークスペースの
 *   パスごとの記録のみ（CLEANUP_CANDIDATES）。
 * - ROW_CLEANUPS に登録した候補は、走査で特定した行の実体だけを削除する。画面から受け取るのは行の識別子だけで、
 *   削除先は常に走査の結果から作る。
 * - それ以外はディレクトリ/ファイルごと削除（Grok が必要時に自動再作成する）。
 * - データベースの空き領域を回収する候補は、ほかの候補の削除がすべて終わった後に回収する。
 * - native とすべての Grok 入り WSL distro を環境として扱う。
 */
export class GrokCleanupManager {
    private readonly detector: WslDetector;
    private readonly compaction: CleanupHandler;

    constructor(detector: WslDetector) {
        this.detector = detector;
        this.compaction = createDatabaseCompactionHandler({
            store: env => createSqliteStore(env, detector),
            databases: env => listGrokDatabases(createCleanupProbe(env, detector)),
        });
    }

    private nativeLabel(): string {
        const platform = process.platform as OSType;
        if (platform === 'win32') return 'Windows';
        if (platform === 'darwin') return 'macOS';
        return 'Linux';
    }

    private fsFor(env: GrokEnvironment): HomeFs {
        return new HomeFs(env, this.detector);
    }

    private rel(dirKey: string): string {
        return `${GROK_DIR}/${dirKey}`;
    }

    /** 1 回のスキャン・削除で共有する環境の操作を作る。 */
    private contextFor(env: GrokEnvironment): GrokCleanupContext {
        return {
            env,
            fs: this.fsFor(env),
            probe: createCleanupProbe(env, this.detector),
            store: createSqliteStore(env, this.detector),
            detector: this.detector,
        };
    }

    /** 管理対象の環境一覧（native + Grok 入り WSL distro）。 */
    async getEnvironments(refresh = false): Promise<{ env: GrokEnvironment; label: string }[]> {
        if (refresh) this.detector.invalidate();
        const result: { env: GrokEnvironment; label: string }[] = [];
        result.push({ env: { kind: 'native' }, label: this.nativeLabel() });
        const distros = await this.detector.getDistrosWithTest(GROK_WSL_CLI_TEST);
        for (const d of distros) {
            result.push({ env: { kind: 'wsl', distro: d.distro }, label: d.distro });
        }
        return result;
    }

    /** 環境ごとのクリーンアップ候補をスキャンする。 */
    async scan(env: GrokEnvironment): Promise<CleanupEnvReport> {
        const context = this.contextFor(env);
        await context.store.removeStaleCopies();
        const { fs } = context;
        const label = env.kind === 'wsl' ? (env.distro ?? 'WSL') : this.nativeLabel();
        const candidates: CleanupCandidate[] = [];

        for (const spec of CLEANUP_CANDIDATES) {
            if (spec.key === DATABASE_COMPACTION_CLEANUP_KEY) {
                const block = await this.compaction.blocked?.(env).catch(() => null);
                candidates.push(
                    block
                        ? toBlockedCandidate(spec, block)
                        : toResolvedCandidate(spec, await listHandled(this.compaction, spec.key, env))
                );
                continue;
            }
            const cleanup = ROW_CLEANUPS[spec.key];
            if (cleanup) {
                const candidate = toResolvedCandidate(spec, await cleanup.rows(context));
                candidates.push(
                    spec.key === GROK_SESSIONS_CLEANUP_KEY
                        ? await completeGrokSessionCandidate(context, candidate)
                        : candidate
                );
                continue;
            }
            const relPath = this.rel(spec.path ?? spec.key);
            // リンクのディレクトリは配下が管理対象の外にあり得るため、候補にしない（削除もしない）。
            const exists = (await fs.exists(relPath)) && (spec.kind === 'file' || !(await fs.isLink(relPath)));
            const stats = exists
                ? spec.kind === 'file'
                    ? await fs.fileStats(relPath)
                    : await fs.dirStats(relPath)
                : { size: 0, fileCount: 0 };
            candidates.push({
                key: spec.key,
                exists,
                size: stats.size,
                fileCount: stats.fileCount,
                defaultChecked: spec.defaultChecked,
                ...candidateTextKeys(spec),
            });
        }

        return { env, label, candidates: withLocations(candidates, CLEANUP_CANDIDATES, env) };
    }

    /**
     * 選択されたディレクトリ／子要素を削除し、再スキャン結果を返す。OS のファイルロックなどで消せないものを飛ばして続け、
     * 削除できなかった対象を skipped に、残ったパスを failedPaths に入れる。
     */
    async deleteSelected(env: GrokEnvironment, selection: CleanupSelection): Promise<CleanupEnvReport> {
        const context = this.contextFor(env);
        // 削除しようとして削除できなかった対象
        const skipped: string[] = [];
        // OS のファイルロックなどで削除できずに残ったパス
        const failedPaths: string[] = [];

        for (const spec of CLEANUP_CANDIDATES) {
            if (spec.key === DATABASE_COMPACTION_CLEANUP_KEY) continue;
            const whole = selection.dirs.includes(spec.key);
            const cleanup = ROW_CLEANUPS[spec.key];
            if (cleanup) {
                const names = whole ? 'all' : (selection.childSelections?.[spec.key] ?? []);
                if (names.length === 0) continue;
                const removal = await cleanup.remove(context, spec.key, names);
                skipped.push(...removal.skipped);
                failedPaths.push(...removal.failedPaths);
                continue;
            }
            if (!whole) continue;
            const [removed] = await removeHomeTargets(
                context.probe,
                env,
                [{ rel: this.rel(spec.path ?? spec.key), type: spec.kind === 'file' ? 'file' : 'dir' }],
                failedPaths
            );
            if (!removed) skipped.push(spec.key);
        }
        skipped.push(...(await compactSelectedDatabases(this.compaction, env, selection)));

        const report = await this.scan(env);
        if (skipped.length > 0) {
            report.skipped = skipped;
        }
        if (failedPaths.length > 0) {
            report.failedPaths = failedPaths;
        }
        return report;
    }

    // ===== 「その他のツール」クリーンアップ（Serena など、~/.grok 配下ではないもの）=====

    /**
     * 「その他」クリーンアップの対象環境一覧。
     * native ＋（WSL で ~/.serena を持つ distro）。~/.serena 検出は ~/.grok と独立。
     */
    async getOtherEnvironments(): Promise<{ env: GrokEnvironment; label: string }[]> {
        const result: { env: GrokEnvironment; label: string }[] = [];
        result.push({ env: { kind: 'native' }, label: this.nativeLabel() });
        const distros = await this.detector.getSerenaDistros();
        for (const distro of distros) {
            result.push({ env: { kind: 'wsl', distro }, label: distro });
        }
        return result;
    }

    /**
     * 環境ごとの「その他」クリーンアップ項目をスキャンする。
     */
    async scanOther(env: GrokEnvironment): Promise<OtherCleanupReport> {
        const fs = this.fsFor(env);
        const label = env.kind === 'wsl' ? (env.distro ?? 'WSL') : this.nativeLabel();
        const items: OtherCleanupItemStatus[] = [];

        for (const item of OTHER_CLEANUP_ITEMS) {
            const available = await fs.exists(item.requiresPath);
            if (!available) {
                continue;
            }

            if (item.action === 'dir-delete') {
                const stats = await fs.dirStats(item.targetPath);
                // クリーンアップ対象が無い（ファイル 0 件）項目と、削除しないリンクのディレクトリは表示しない
                if (stats.fileCount === 0 || (await fs.isLink(item.targetPath))) {
                    continue;
                }
                items.push({
                    key: item.key,
                    location: `~/${item.targetPath}`,
                    available: true,
                    metricKind: 'size',
                    metricValue: stats.size,
                    fileCount: stats.fileCount,
                });
            } else if (item.action === 'yaml-list-clear' && item.yamlKey) {
                const text = await fs.readText(item.targetPath);
                const count = text ? countYamlListEntries(text, item.yamlKey) : 0;
                const needsNormalize = text ? needsYamlListNormalize(text, item.yamlKey) : false;
                if (count === 0 && !needsNormalize) {
                    continue;
                }
                items.push({
                    key: item.key,
                    location: `~/${item.targetPath}`,
                    available: true,
                    metricKind: 'count',
                    metricValue: count,
                });
            }
        }

        return { env, label, items };
    }

    /**
     * 選択された「その他」項目を実行し、再スキャン結果を返す。
     */
    async deleteOther(env: GrokEnvironment, selection: OtherCleanupSelection): Promise<OtherCleanupReport> {
        const fs = this.fsFor(env);
        const skipped: string[] = [];

        for (const key of selection) {
            if (!OTHER_VALID_KEYS.has(key)) {
                continue;
            }
            const item = OTHER_CLEANUP_ITEMS.find(i => i.key === key);
            if (!item) {
                continue;
            }
            try {
                if (item.action === 'dir-delete') {
                    const { removedAll } = await fs.removeDirBestEffort(item.targetPath);
                    if (!removedAll) {
                        skipped.push(key);
                    }
                } else if (item.action === 'yaml-list-clear' && item.yamlKey) {
                    const text = await fs.readText(item.targetPath);
                    if (text === null) {
                        skipped.push(key);
                        continue;
                    }
                    const next = clearYamlList(text, item.yamlKey);
                    if (next !== text) {
                        await fs.writeText(item.targetPath, next);
                    }
                }
            } catch (error) {
                console.error(`Failed to run other-cleanup ${key} (${JSON.stringify(env)}):`, error);
                skipped.push(key);
            }
        }

        const report = await this.scanOther(env);
        if (skipped.length > 0) {
            report.skipped = skipped;
        }
        return report;
    }
}
