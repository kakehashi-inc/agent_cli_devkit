import {
    CLAUDE_DIR,
    CLAUDE_PROJECT_MEMORY_CLEANUP_KEY,
    CLAUDE_PROJECT_RECORDS_CLEANUP_KEY,
    CLAUDE_PROJECTS_CLEANUP_KEY,
    CLAUDE_WSL_CLI_TEST,
    CLEANUP_CANDIDATES,
    OTHER_CLEANUP_ITEMS,
} from '../../../shared/agents/claude/constants';
import {
    ClaudeEnvironment,
    CleanupCandidate,
    CleanupCandidateSpec,
    CleanupChild,
    CleanupEnvReport,
    CleanupSelection,
    OSType,
    OtherCleanupItemStatus,
    OtherCleanupReport,
    OtherCleanupSelection,
} from '../../../shared/agents/claude/types';
import { withLocations } from '../common/cleanup/candidateLocation';
import { createCleanupProbe, type CleanupProbe } from '../common/cleanup/CleanupProbe';
import {
    candidateTextKeys,
    deleteResolvedChildren,
    removeHomeTargets,
    resolveChildren,
    toResolvedCandidate,
} from '../common/cleanup/resolvedCleanup';
import { isSafePathSegment } from '../common/fs/archiveEntryPath';
import { HomeFs } from '../common/wsl/HomeFs';
import { WslDetector } from '../common/wsl/WslDetector';
import { clearYamlList, countYamlListEntries, needsYamlListNormalize } from '../../utils/yamlPreserve';
import { claudeNamedResolvers } from './claudeCleanupResolvers';
import {
    claudeTempResolvers,
    deleteClaudeProjectMemories,
    deleteClaudeProjects,
    deleteClaudeRecords,
    prepareClaudeLayout,
    resolveClaudeMemories,
    resolveClaudeProjects,
    resolveClaudeRecords,
    type ClaudeCleanupContext,
} from './claudeTempCleanup';

const VALID_KEYS = new Set(CLEANUP_CANDIDATES.map(c => c.key));
const OTHER_VALID_KEYS = new Set(OTHER_CLEANUP_ITEMS.map(i => i.key));

/**
 * Claude Code (CLI) のデータディレクトリ（~/.claude 配下）と、~/.claude 外に残したもののクリーンアップを行う。
 * - 対象は履歴・キャッシュ・一時物・ログと、以前の版の本体のみ（CLEANUP_CANDIDATES）。
 * - projects はワークスペースのパス単位の子要素に、同じパスの一時物（OS の一時フォルダのセッション作業フォルダ・
 *   bash-edit-diff、MCP ログのキャッシュ）と、~/.claude 配下のセッションごとの保存物（file-history・session-env・
 *   tasks・debug・uploads・teams など）、入力履歴のセッションの行を含めて扱う。自動メモリは含めない。会話履歴が無く
 *   一時物だけが残ったものも子要素にする。パスを特定できないものはプロジェクト名の「パス不明」の子要素にする。
 * - project-memory は自動メモリだけを、project-records は全体設定ファイルの projects のキーだけを消す。
 *   どちらも使用中の判定をしない。
 * - claudeTempResolvers と claudeNamedResolvers に登録した候補（プロジェクトに紐づかない一時物、以前の版の本体など）は、
 *   リゾルバが使用中でないと判定した子要素だけを扱い、削除の直前に再判定する。
 * - projects の使用中の判定は、~/.claude/sessions に実行中として登録されたセッション（登録した環境は問わない）と、
 *   会話記録が直近に更新されたセッションで行い、プロセスは調べない。
 *   実行中のセッションがある行と、登録を読めずに実行中のセッションが分からない行は、使用中の可能性がある行として、
 *   利用者が削除を承認したもの（CleanupSelection.approvedChildren）だけを会話記録・一時物ごと削除し、
 *   承認されていないものには触れない。
 * - 削除は OS のファイルロックなどで消せないものを飛ばして続け、残ったパスを CleanupEnvReport.failedPaths で報告する。
 * - リンク（シンボリックリンク・ジャンクション）の候補ディレクトリは、配下が管理対象の外にあり得るため扱わない。
 * - plans はファイル単位で個別 + 全体の両方を削除可能。それ以外はディレクトリごと削除（Claude Code が必要時に自動再作成する）。
 * - native とすべての Claude 入り WSL distro を環境として扱う。
 */
export class ClaudeCleanupManager {
    private readonly detector: WslDetector;

    constructor(detector: WslDetector) {
        this.detector = detector;
    }

    private nativeLabel(): string {
        const platform = process.platform as OSType;
        if (platform === 'win32') return 'Windows';
        if (platform === 'darwin') return 'macOS';
        return 'Linux';
    }

    private fsFor(env: ClaudeEnvironment): HomeFs {
        return new HomeFs(env, this.detector);
    }

    private rel(dirKey: string): string {
        return `${CLAUDE_DIR}/${dirKey}`;
    }

    /** 管理対象の環境一覧（native + Claude 入り WSL distro）。 */
    async getEnvironments(refresh = false): Promise<{ env: ClaudeEnvironment; label: string }[]> {
        if (refresh) this.detector.invalidate();
        const result: { env: ClaudeEnvironment; label: string }[] = [];
        result.push({ env: { kind: 'native' }, label: this.nativeLabel() });
        const distros = await this.detector.getDistrosWithTest(CLAUDE_WSL_CLI_TEST);
        for (const d of distros) {
            result.push({ env: { kind: 'wsl', distro: d.distro }, label: d.distro });
        }
        return result;
    }

    /** WSL 環境のときの Windows 側（そこに登録されたセッションも実行中として扱う）。 */
    private hostProbeFor(env: ClaudeEnvironment): CleanupProbe | null {
        return env.kind === 'wsl' && process.platform === 'win32'
            ? createCleanupProbe({ kind: 'native' }, this.detector)
            : null;
    }

    /** スキャン 1 回・削除 1 回で共有する環境ごとの操作。 */
    private contextFor(env: ClaudeEnvironment): ClaudeCleanupContext {
        return {
            probe: createCleanupProbe(env, this.detector),
            hostProbe: this.hostProbeFor(env),
            fs: this.fsFor(env),
        };
    }

    /** projects 候補（パス単位の子要素。サイズ・件数は子要素ごとの全体の合計）。 */
    private async scanProjects(
        spec: CleanupCandidateSpec,
        context: ClaudeCleanupContext,
        env: ClaudeEnvironment
    ): Promise<CleanupCandidate> {
        const children = await resolveClaudeProjects(context, env);
        return {
            key: spec.key,
            exists: children.length > 0,
            size: children.reduce((sum, child) => sum + child.size, 0),
            fileCount: children.reduce((sum, child) => sum + child.fileCount, 0),
            defaultChecked: spec.defaultChecked,
            expandable: spec.expandable,
            childKind: spec.childKind,
            children,
            ...candidateTextKeys(spec),
        };
    }

    /**
     * 環境ごとのクリーンアップ候補をスキャンする（各ディレクトリの存在・サイズ・ファイル数）。
     */
    async scan(env: ClaudeEnvironment): Promise<CleanupEnvReport> {
        const context = this.contextFor(env);
        const { fs, probe } = context;
        const resolvers = { ...claudeNamedResolvers, ...claudeTempResolvers(context) };
        const label = env.kind === 'wsl' ? (env.distro ?? 'WSL') : this.nativeLabel();
        const candidates: CleanupCandidate[] = [];

        for (const spec of CLEANUP_CANDIDATES) {
            if (spec.key === CLAUDE_PROJECTS_CLEANUP_KEY) {
                candidates.push(await this.scanProjects(spec, context, env));
                continue;
            }
            if (spec.key === CLAUDE_PROJECT_MEMORY_CLEANUP_KEY) {
                candidates.push(toResolvedCandidate(spec, await resolveClaudeMemories(context, env)));
                continue;
            }
            if (spec.key === CLAUDE_PROJECT_RECORDS_CLEANUP_KEY) {
                candidates.push(toResolvedCandidate(spec, await resolveClaudeRecords(context, env)));
                continue;
            }
            const resolver = resolvers[spec.key];
            if (resolver) {
                candidates.push(toResolvedCandidate(spec, await resolveChildren(resolver, probe, spec.key, env)));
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

            const candidate: CleanupCandidate = {
                key: spec.key,
                exists,
                size: stats.size,
                fileCount: stats.fileCount,
                defaultChecked: spec.defaultChecked,
                expandable: spec.expandable,
                childKind: spec.childKind,
                ...candidateTextKeys(spec),
            };

            // expandable 候補は子要素（plans=ファイル）を個別選択できるよう展開する。
            if (spec.expandable && spec.childKind && exists) {
                const children: CleanupChild[] = [];
                if (spec.childKind === 'dir') {
                    const subdirs = await fs.listDirs(relPath);
                    for (const name of subdirs) {
                        const childStats = await fs.dirStats(`${relPath}/${name}`);
                        children.push({ name, size: childStats.size, fileCount: childStats.fileCount });
                    }
                } else {
                    const files = await fs.listFiles(relPath);
                    for (const name of files) {
                        const childStats = await fs.fileStats(`${relPath}/${name}`);
                        children.push({ name, size: childStats.size, fileCount: childStats.fileCount });
                    }
                }
                children.sort((a, b) => b.size - a.size);
                candidate.children = children;
            }

            candidates.push(candidate);
        }

        return { env, label, candidates: withLocations(candidates, CLEANUP_CANDIDATES, env) };
    }

    /**
     * 選択されたディレクトリ／子要素（projects のパスと紐づく一時物、project-memory の自動メモリ、
     * project-records の記録、plans のファイル、一時物の候補の子要素）を削除し、再スキャン結果を返す。
     */
    async deleteSelected(env: ClaudeEnvironment, selection: CleanupSelection): Promise<CleanupEnvReport> {
        const context = this.contextFor(env);
        const { fs, probe } = context;
        const approved = this.approvedChildren(selection.approvedChildren?.[CLAUDE_PROJECTS_CLEANUP_KEY]);
        // 候補の処理の順に関わらず、承認を反映した同じ構成を使う。
        await prepareClaudeLayout(context, approved);
        const resolvers = { ...claudeNamedResolvers, ...claudeTempResolvers(context, approved) };
        // 削除しようとして完全には削除できなかった対象（OS のファイルロックなど）。例外は投げずにここへ集約して報告する。
        // 使用中の可能性があるため削除の対象にしなかったもの（承認されていないプロジェクトなど）は含めない。
        const skipped: string[] = [];
        // OS のファイルロックなどで削除できずに残ったパス
        const failedPaths: string[] = [];
        // ファイルの削除ではなくパスや記録で行を特定する候補。専用の処理があれば実行して true を返す。
        const removeSpecial = async (key: string, names: 'all' | string[]): Promise<boolean> => {
            const run =
                key === CLAUDE_PROJECTS_CLEANUP_KEY
                    ? deleteClaudeProjects(context, key, env, names, approved)
                    : key === CLAUDE_PROJECT_MEMORY_CLEANUP_KEY
                      ? deleteClaudeProjectMemories(context, key, env, names)
                      : key === CLAUDE_PROJECT_RECORDS_CLEANUP_KEY
                        ? deleteClaudeRecords(context, key, env, names)
                        : null;
            if (!run) return false;
            const result = await run;
            skipped.push(...result.skipped);
            failedPaths.push(...result.failedPaths);
            return true;
        };

        // dirs に含まれる候補はディレクトリごと削除（expandable 候補を全体指定した場合も含む）。
        // 稼働中の Claude Code がファイルを掴んでいても消せる分を消し、残ったものはスキップとして報告する
        // （例外は投げない）。不正キーは無視。
        for (const key of selection.dirs) {
            if (!VALID_KEYS.has(key)) {
                continue;
            }
            if (await removeSpecial(key, 'all')) {
                continue;
            }
            const resolver = resolvers[key];
            if (resolver) {
                skipped.push(...(await deleteResolvedChildren(resolver, probe, key, env, 'all', failedPaths)));
                continue;
            }
            const spec = CLEANUP_CANDIDATES.find(c => c.key === key);
            const [removed] = await removeHomeTargets(
                probe,
                env,
                [{ rel: this.rel(spec?.path ?? key), type: spec?.kind === 'file' ? 'file' : 'dir' }],
                failedPaths
            );
            if (!removed) {
                skipped.push(key);
            }
        }

        // expandable 候補（projects=パス / project-memory=自動メモリ / project-records=記録 / plans=ファイル /
        // 一時物の候補）の個別削除。当該候補が dirs に含まれている（＝全体削除指定）場合はスキップする。
        const childSelections = selection.childSelections ?? {};
        for (const spec of CLEANUP_CANDIDATES) {
            if (!spec.expandable || !spec.childKind) {
                continue;
            }
            if (selection.dirs.includes(spec.key)) {
                continue;
            }
            const names = childSelections[spec.key];
            if (!names || names.length === 0) {
                continue;
            }
            if (await removeSpecial(spec.key, names)) {
                continue;
            }
            const resolver = resolvers[spec.key];
            if (resolver) {
                skipped.push(...(await deleteResolvedChildren(resolver, probe, spec.key, env, names, failedPaths)));
                continue;
            }
            const baseRel = this.rel(spec.path ?? spec.key);
            const existing = new Set(
                (await fs.isLink(baseRel))
                    ? []
                    : spec.childKind === 'file'
                      ? await fs.listFiles(baseRel)
                      : await fs.listDirs(baseRel)
            );
            // ファイル単位（plans）・ディレクトリ単位の子要素は、消せないものを飛ばして削除し、残ったものを報告する。
            // パスの 1 セグメントとして扱えない名前は削除せず、消せなかったものとして報告する。
            const childNames = names.filter(name => isSafePathSegment(name) && existing.has(name));
            skipped.push(...names.filter(name => !isSafePathSegment(name)));
            const removed = await removeHomeTargets(
                probe,
                env,
                childNames.map(name => ({
                    rel: `${baseRel}/${name}`,
                    type: spec.childKind === 'file' ? ('file' as const) : ('dir' as const),
                })),
                failedPaths
            );
            childNames.forEach((name, i) => {
                if (!removed[i]) {
                    skipped.push(name);
                }
            });
        }

        const report = await this.scan(env);
        if (skipped.length > 0) {
            report.skipped = skipped;
        }
        if (failedPaths.length > 0) {
            report.failedPaths = failedPaths;
        }
        return report;
    }

    /** 画面から渡された、利用者が削除を承認した子要素名を返す（文字列だけを残す。名前は一覧の行と照合して使う）。 */
    private approvedChildren(value: unknown): string[] {
        return Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string') : [];
    }

    // ===== 「その他のツール」クリーンアップ（Serena など、~/.claude 配下ではないもの）=====

    /**
     * 「その他」クリーンアップの対象環境一覧。
     * native ＋（WSL で ~/.serena を持つ distro）。~/.serena 検出は ~/.claude と独立。
     */
    async getOtherEnvironments(): Promise<{ env: ClaudeEnvironment; label: string }[]> {
        const result: { env: ClaudeEnvironment; label: string }[] = [];
        result.push({ env: { kind: 'native' }, label: this.nativeLabel() });
        const distros = await this.detector.getSerenaDistros();
        for (const distro of distros) {
            result.push({ env: { kind: 'wsl', distro }, label: distro });
        }
        return result;
    }

    /**
     * 環境ごとの「その他」クリーンアップ項目をスキャンする。
     * 各項目の requiresPath が存在する場合のみ available として返す（存在しなければ非表示）。
     */
    async scanOther(env: ClaudeEnvironment): Promise<OtherCleanupReport> {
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
                // 登録 0 件でも、`key:`（値なし）のまま未正規化なら `key: []` 化のため表示する。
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
     * - dir-delete: 対象ディレクトリを丸ごと削除。
     * - yaml-list-clear: YAML の対象キー直下リストのみをクリア（書式・コメントは保持）。
     * registry がホワイトリストのためパストラバーサルは不可能。
     */
    async deleteOther(env: ClaudeEnvironment, selection: OtherCleanupSelection): Promise<OtherCleanupReport> {
        const fs = this.fsFor(env);
        // 使用中（ロック）などで完全に処理できなかった項目。例外は投げずにここへ集約して報告する。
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
                    // 稼働中ツール（例: Serena）がファイルを掴んでいても、消せる分は消すベストエフォート削除。
                    // ロックで一部が残った場合はスキップとして報告する（例外は投げない）。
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
