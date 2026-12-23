import {
    CODEX_DIR,
    CODEX_WSL_CLI_TEST,
    CLEANUP_CANDIDATES,
    OTHER_CLEANUP_ITEMS,
} from '../../../shared/agents/codex/constants';
import {
    CodexEnvironment,
    CleanupCandidate,
    CleanupCandidateSpec,
    CleanupEnvReport,
    CleanupSelection,
    OSType,
    OtherCleanupItemStatus,
    OtherCleanupReport,
    OtherCleanupSelection,
} from '../../../shared/agents/codex/types';
import { DATABASE_COMPACTION_CLEANUP_KEY } from '../../../shared/agents/databaseCompaction';
import { withLocations } from '../common/cleanup/candidateLocation';
import { createCleanupProbe } from '../common/cleanup/CleanupProbe';
import { listHandled, type CleanupHandler } from '../common/cleanup/handledCleanup';
import { createSqliteStore } from '../common/sqlite/createSqliteStore';
import { compactSelectedDatabases, createDatabaseCompactionHandler } from '../common/sqlite/databaseCompaction';
import {
    candidateTextKeys,
    deleteResolvedChildren,
    removeHomeTargets,
    resolveChildren,
    toBlockedCandidate,
    toResolvedCandidate,
} from '../common/cleanup/resolvedCleanup';
import { HomeFs } from '../common/wsl/HomeFs';
import { WslDetector } from '../common/wsl/WslDetector';
import { clearYamlList, countYamlListEntries, needsYamlListNormalize } from '../../utils/yamlPreserve';
import { CODEX_CLEANUP_RESOLVERS } from './codexCleanupResolvers';
import {
    CODEX_SESSION_CLEANUP_KEYS,
    deleteCodexSessionSelection,
    scanCodexSessionCandidates,
} from './codexSessionCleanup';
import { findCodexDatabases } from './codexThreadLayout';

const VALID_KEYS = new Set(CLEANUP_CANDIDATES.map(c => c.key));
// ディレクトリやファイルの削除ではなく、専用の手順で扱う候補
const SEPARATELY_HANDLED_KEYS = new Set([...CODEX_SESSION_CLEANUP_KEYS, DATABASE_COMPACTION_CLEANUP_KEY]);
const OTHER_VALID_KEYS = new Set(OTHER_CLEANUP_ITEMS.map(i => i.key));

/**
 * Codex CLI が ~/.codex とその外（OS の一時フォルダなど）に残すもののクリーンアップを行う。
 * - 対象はセッション・履歴・キャッシュ・一時ファイル・ログ・旧バージョンと、データベースの空き領域（CLEANUP_CANDIDATES）。
 * - セッションの候補（sessions=年月日の階層、archived_sessions=ファイル単位、session-projects=パス単位）と
 *   project-records は CODEX_SESSION_CLEANUP_KEYS の候補で、スレッド ID の集合や config.toml のキーで削除する。
 * - CODEX_CLEANUP_RESOLVERS に登録した候補は、リゾルバが特定した子要素だけを扱い、削除の直前に再判定する。
 *   「全体削除」でも親ディレクトリ自体は削除しない。
 * - DATABASE_COMPACTION_CLEANUP_KEY はファイルを消さず、ほかの削除が終わった後に DB を詰め直す。
 * - それ以外はディレクトリ/ファイルごと削除（Codex が必要時に自動再作成する）。
 * - native とすべての Codex 入り WSL distro を環境として扱う。
 */
export class CodexCleanupManager {
    private readonly detector: WslDetector;
    private readonly compaction: CleanupHandler;

    constructor(detector: WslDetector) {
        this.detector = detector;
        this.compaction = createDatabaseCompactionHandler({
            store: env => createSqliteStore(env, detector),
            databases: env => findCodexDatabases(createCleanupProbe(env, detector)),
        });
    }

    private nativeLabel(): string {
        const platform = process.platform as OSType;
        if (platform === 'win32') return 'Windows';
        if (platform === 'darwin') return 'macOS';
        return 'Linux';
    }

    private fsFor(env: CodexEnvironment): HomeFs {
        return new HomeFs(env, this.detector);
    }

    private rel(dirKey: string): string {
        return `${CODEX_DIR}/${dirKey}`;
    }

    /** 管理対象の環境一覧（native + Codex 入り WSL distro）。 */
    async getEnvironments(refresh = false): Promise<{ env: CodexEnvironment; label: string }[]> {
        if (refresh) this.detector.invalidate();
        const result: { env: CodexEnvironment; label: string }[] = [];
        result.push({ env: { kind: 'native' }, label: this.nativeLabel() });
        const distros = await this.detector.getDistrosWithTest(CODEX_WSL_CLI_TEST);
        for (const d of distros) {
            result.push({ env: { kind: 'wsl', distro: d.distro }, label: d.distro });
        }
        return result;
    }

    /** 環境ごとのクリーンアップ候補をスキャンする。 */
    async scan(env: CodexEnvironment): Promise<CleanupEnvReport> {
        const sqlite = createSqliteStore(env, this.detector);
        await sqlite.removeStaleCopies();
        const fs = this.fsFor(env);
        const probe = createCleanupProbe(env, this.detector);
        const label = env.kind === 'wsl' ? (env.distro ?? 'WSL') : this.nativeLabel();
        const candidates: CleanupCandidate[] = [];
        const sessionCandidates = await scanCodexSessionCandidates({ env, fs, probe, sqlite });

        for (const spec of CLEANUP_CANDIDATES) {
            const sessionCandidate = sessionCandidates.get(spec.key);
            if (sessionCandidate) {
                candidates.push(sessionCandidate);
                continue;
            }
            const resolver = CODEX_CLEANUP_RESOLVERS[spec.key];
            if (resolver) {
                candidates.push(toResolvedCandidate(spec, await resolveChildren(resolver, probe, spec.key, env)));
                continue;
            }
            if (spec.key === DATABASE_COMPACTION_CLEANUP_KEY) {
                candidates.push(await this.scanDatabases(spec, env));
                continue;
            }
            const relPath = this.rel(spec.path ?? spec.key);
            // リンクのディレクトリは配下が管理対象の外にあり得るため、候補にしない（削除もしない）。
            const exists = (await fs.exists(relPath)) && (spec.kind === 'file' || !(await fs.isLink(relPath)));
            const stats = exists
                ? spec.kind === 'file'
                    ? await fs.fileStats(relPath)
                    : await fs.dirStats(relPath)
                : { size: 0, fileCount: 0, mtimeMs: 0 };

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

    /** データベースの空き領域の候補をスキャンする。 */
    private async scanDatabases(spec: CleanupCandidateSpec, env: CodexEnvironment): Promise<CleanupCandidate> {
        const block = await this.compaction.blocked?.(env);
        if (block) return toBlockedCandidate(spec, block);
        return toResolvedCandidate(spec, await listHandled(this.compaction, spec.key, env));
    }

    /**
     * 選択されたディレクトリ／子要素を削除し、再スキャン結果を返す。OS のファイルロックなどで消せないものを飛ばして続け、
     * 削除できなかった対象を skipped に、残ったパスを failedPaths に入れる。データベースの空き領域は最後に回収する。
     */
    async deleteSelected(env: CodexEnvironment, selection: CleanupSelection): Promise<CleanupEnvReport> {
        const fs = this.fsFor(env);
        const probe = createCleanupProbe(env, this.detector);
        // 削除しようとして削除できなかった対象
        const skipped: string[] = [];
        // OS のファイルロックなどで削除できずに残ったパス
        const failedPaths: string[] = [];

        const sqlite = createSqliteStore(env, this.detector);
        const sessionResult = await deleteCodexSessionSelection({ env, fs, probe, sqlite }, selection);
        skipped.push(...sessionResult.skipped);
        failedPaths.push(...sessionResult.failedPaths);

        for (const key of selection.dirs) {
            if (!VALID_KEYS.has(key) || SEPARATELY_HANDLED_KEYS.has(key)) {
                continue;
            }
            const resolver = CODEX_CLEANUP_RESOLVERS[key];
            if (resolver) {
                skipped.push(...(await deleteResolvedChildren(resolver, probe, key, env, 'all', failedPaths)));
                continue;
            }
            const spec = CLEANUP_CANDIDATES.find(c => c.key === key);
            const relPath = this.rel(spec?.path ?? key);
            const [removed] = await removeHomeTargets(
                probe,
                env,
                [{ rel: relPath, type: spec?.kind === 'file' ? 'file' : 'dir' }],
                failedPaths
            );
            if (!removed) {
                skipped.push(key);
            }
        }

        // 子要素ごとの選択。候補全体が選ばれていれば、上で処理している。
        for (const [key, names] of Object.entries(selection.childSelections ?? {})) {
            if (!VALID_KEYS.has(key) || selection.dirs.includes(key) || names.length === 0) continue;
            const resolver = CODEX_CLEANUP_RESOLVERS[key];
            if (!resolver) continue;
            skipped.push(...(await deleteResolvedChildren(resolver, probe, key, env, names, failedPaths)));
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

    // ===== 「その他のツール」クリーンアップ（Serena など、~/.codex 配下ではないもの）=====

    /**
     * 「その他」クリーンアップの対象環境一覧。
     * native ＋（WSL で ~/.serena を持つ distro）。~/.serena 検出は ~/.codex と独立。
     */
    async getOtherEnvironments(): Promise<{ env: CodexEnvironment; label: string }[]> {
        const result: { env: CodexEnvironment; label: string }[] = [];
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
    async scanOther(env: CodexEnvironment): Promise<OtherCleanupReport> {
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
    async deleteOther(env: CodexEnvironment, selection: OtherCleanupSelection): Promise<OtherCleanupReport> {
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
