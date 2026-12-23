// ============================================================
// 開発ツール「Git支援」の型定義（main / preload / renderer で共有）
// ============================================================

import type { AgentEnvironment } from '../../agents/types';
import type { ToolTargetDirs } from '../types';

// ------------------------------------------------------------
// 環境・対象ディレクトリ
// ------------------------------------------------------------

// Git支援を実行できる環境（native = ホスト OS、wsl = git が入っている WSL distro）
export interface GitToolEnvironment {
    env: AgentEnvironment;
    // 'native' または 'wsl:<distro>'。対象ディレクトリの保存と画面の状態の鍵に使う。
    key: string;
    // 表示名（native は Windows / macOS / Linux、WSL は distro 名）
    label: string;
    // その環境で git コマンドを実行できるか
    gitAvailable: boolean;
}

// 環境ごとに登録した探索対象ディレクトリ（~/.agent_cli_devkit/tools/git.json の targetDirs）
export type GitTargetDirs = ToolTargetDirs;

// ------------------------------------------------------------
// 問題・理由の表現（renderer が i18n キー gitTools.issue.<code> で文言にする）
// ------------------------------------------------------------

export type GitIssueCode =
    | 'bare'
    | 'detached'
    | 'no-remotes'
    | 'no-upstream'
    | 'no-commits'
    | 'fetch-failed'
    | 'status-failed'
    | 'not-clean'
    | 'pull-failed'
    | 'pulled-submodules-not-synced'
    | 'submodule-move-failed'
    | 'submodule-not-initialized'
    | 'submodule-status-failed'
    | 'submodule-head-failed'
    | 'submodule-wrong-branch'
    | 'submodule-recorded-missing'
    | 'submodule-branch-lacks-recorded'
    | 'submodule-local-only'
    | 'submodule-uncommitted'
    | 'reset-failed'
    | 'clean-failed'
    | 'submodule-reset-failed'
    | 'submodule-clean-failed'
    | 'changed-since-scan'
    | 'conflicts'
    | 'no-message'
    | 'stage-failed'
    | 'nothing-to-stage'
    | 'commit-failed'
    | 'author-missing'
    | 'push-remote-unknown'
    | 'push-destination-differs'
    | 'push-behind'
    | 'push-submodule-unpushed'
    | 'push-failed'
    | 'list-remotes-failed'
    | 'list-branches-failed'
    | 'default-branch-unknown'
    | 'merge-check-failed'
    | 'list-submodules-failed'
    | 'branch-delete-failed'
    | 'log-failed'
    | 'remote-config-failed'
    | 'set-url-failed'
    | 'submodule-sync-failed'
    | 'invalid-url'
    | 'unexpected';

export interface GitIssue {
    code: GitIssueCode;
    // 文言に埋め込む値（パス・ブランチ名・件数など）
    params?: Record<string, string | number>;
    // git の出力の 1 行目など、補足として添える生の情報
    detail?: string;
}

// ------------------------------------------------------------
// リポジトリ探索
// ------------------------------------------------------------

// 探索で見つかったリポジトリ
export interface GitRepoRef {
    // 見つけた探索パス（入力したとおりの表記）
    root: string;
    // リポジトリの絶対パス
    path: string;
    // 探索パスからの相対パス（探索パス自身がリポジトリならそのフォルダ名）
    relative: string;
}

// 探索の起点ごとの結果
export interface GitRootInfo {
    // 入力したパス
    input: string;
    // 実パス（見つからない場合は null）
    resolved: string | null;
    repoCount: number;
}

export interface GitDiscovery {
    roots: GitRootInfo[];
    repos: GitRepoRef[];
    // 読めなかったディレクトリなど
    warnings: string[];
}

// ------------------------------------------------------------
// 実行の共通形
// ------------------------------------------------------------

export interface GitScanRequest<O> {
    runId: string;
    env: AgentEnvironment;
    roots: string[];
    options: O;
}

export interface GitScanResult<T> {
    discovery: GitDiscovery;
    items: T[];
    // 途中で中止した（items は完了したものだけ）
    cancelled: boolean;
}

export interface GitApplyRequest<S> {
    runId: string;
    env: AgentEnvironment;
    selection: S;
}

export interface GitApplyResult<T> {
    items: T[];
    cancelled: boolean;
}

// main から renderer へ送る進捗
export interface GitProgress {
    runId: string;
    done: number;
    total: number;
    // 処理中の対象（パスなど）
    current: string;
    // ミラー複製などの段階ごとの記録
    log?: string;
}

// ------------------------------------------------------------
// 変更一覧・サブモジュール
// ------------------------------------------------------------

// git status --porcelain の 1 エントリ
export interface GitChangeEntry {
    // 2 文字の状態（未追跡は '??'）
    xy: string;
    path: string;
    // 名前変更・コピーの元のパス
    origPath?: string;
}

// サブモジュールを親の記録コミットへ移動する内容
export interface GitSubmoduleMove {
    // 最上位の親からの相対パス
    path: string;
    // チェックアウト中のブランチ（コミットを直接チェックアウトしている場合は null）
    branch: string | null;
    head: string;
    recorded: string;
    // 記録コミットに対して現在のコミットが進んでいる / 遅れている数
    ahead: number;
    behind: number;
}

// 一覧で示すコミット
export interface GitCommitSummary {
    // 短縮ハッシュ
    hash: string;
    // コミットの日時（YYYY-MM-DD HH:MM）
    date: string;
    subject: string;
}

// ------------------------------------------------------------
// 状態確認
// ------------------------------------------------------------

export interface GitStatusOptions {
    fetch: boolean;
}

// 記録コミットとずれているサブモジュール
export interface GitSubmoduleDrift {
    path: string;
    recorded: string | null;
    head: string | null;
    // 求められなかった場合は null
    ahead: number | null;
    behind: number | null;
}

export interface GitStatusRow {
    repo: GitRepoRef;
    branch: string | null;
    uncommitted: number;
    // サブモジュールが無いリポジトリは null
    submoduleDrifts: GitSubmoduleDrift[] | null;
    // upstream が未設定なら null
    unpushed: number | null;
    unpulled: number | null;
    issues: GitIssue[];
}

// ------------------------------------------------------------
// pull
// ------------------------------------------------------------

export type GitPullPlanKind = 'pull' | 'sync-submodules' | 'latest' | 'skipped' | 'error';

export interface GitPullPlan {
    repo: GitRepoRef;
    branch: string | null;
    kind: GitPullPlanKind;
    unpulled: number;
    submoduleMoves: GitSubmoduleMove[];
    // 処理対象外のサブモジュールなどの情報
    notes: GitIssue[];
    // スキップ・エラーの理由
    issues: GitIssue[];
    // サブモジュールを調べたか（サブモジュールが無い・調べる前に止まった場合は false）
    hasSubmodules: boolean;
}

export type GitPullStatus = 'updated' | 'latest' | 'skipped' | 'error';

export interface GitPullOutcome {
    repo: GitRepoRef;
    status: GitPullStatus;
    commits: number;
    submodules: number;
    issues: GitIssue[];
    // サブモジュールを調べたか（サブモジュールが無い・調べる前に止まった場合は false）
    hasSubmodules: boolean;
}

// ------------------------------------------------------------
// 変更の破棄（reset）
// ------------------------------------------------------------

export interface GitResetOptions {
    includeUntracked: boolean;
    ignoreSubmodules: boolean;
}

export type GitResetPlanKind = 'reset' | 'clean' | 'skipped' | 'error';

export interface GitResetPlan {
    repo: GitRepoRef;
    kind: GitResetPlanKind;
    detached: boolean;
    tracked: GitChangeEntry[];
    untracked: GitChangeEntry[];
    // 新規ファイル（未追跡）の数。削除の対象にするかどうかによらず数える
    untrackedCount: number;
    submoduleMoves: GitSubmoduleMove[];
    notes: GitIssue[];
    issues: GitIssue[];
    // 確認時の変更内容の指紋（実行直前に比べ、違えば実行しない）
    fingerprint: string;
    // サブモジュールを調べたか（サブモジュールが無い・調べる前に止まった場合は false）
    hasSubmodules: boolean;
}

export interface GitResetSelection {
    options: GitResetOptions;
    targets: { repo: GitRepoRef; fingerprint: string }[];
}

export type GitResetStatus = 'reset' | 'skipped' | 'error';

export interface GitResetOutcome {
    repo: GitRepoRef;
    status: GitResetStatus;
    tracked: number;
    untracked: number;
    submodules: number;
    issues: GitIssue[];
    // サブモジュールを調べたか（サブモジュールが無い・調べる前に止まった場合は false）
    hasSubmodules: boolean;
}

// ------------------------------------------------------------
// ブランチ整理
// ------------------------------------------------------------

export interface GitBranchCandidate {
    name: string;
    // upstream の ref（refs/remotes/origin/x など。未設定なら null）
    upstream: string | null;
    // チェックアウト中の worktree のパス（無ければ null）
    worktreePath: string | null;
    // 確認時のブランチの先端
    tip: string;
    // 取り込み済みかを比べたリモートの既定ブランチ（refs/remotes/origin/main など。分からなければ null）
    base: string | null;
    // base に取り込み済みか（判定できなければ null）
    merged: boolean | null;
    // base に取り込まれていないコミット（新しい順。merged が false のときだけ）
    unmergedCommits: GitCommitSummary[];
    // unmergedCommits のほかにも取り込まれていないコミットがある
    unmergedTruncated: boolean;
    // 判定できなかった理由
    mergeIssue: GitIssue | null;
}

export type GitBranchRepoKind = 'candidates' | 'clean' | 'skipped' | 'error';

export interface GitBranchRepo {
    // リポジトリの絶対パス
    path: string;
    // プロジェクトからの相対パス（プロジェクト自身なら null）
    subPath: string | null;
    kind: GitBranchRepoKind;
    candidates: GitBranchCandidate[];
    issues: GitIssue[];
}

export interface GitBranchProject {
    project: GitRepoRef;
    repos: GitBranchRepo[];
    // サブモジュールの一覧を取れなかったなど、プロジェクト全体の問題
    issues: GitIssue[];
}

export interface GitBranchDeletion {
    repoPath: string;
    branch: string;
    tip: string;
}

export interface GitBranchOutcome {
    repoPath: string;
    deleted: string[];
    skipped: { branch: string; issue: GitIssue }[];
    failed: { branch: string; issue: GitIssue }[];
}

// ------------------------------------------------------------
// コミット履歴
// ------------------------------------------------------------

export interface GitHistoryOptions {
    // YYYY-MM-DD
    since: string;
    until: string;
}

export interface GitHistoryEntry {
    // YYYY-MM-DD HH:mm:ss（作者の日時）
    date: string;
    hash: string;
    author: string;
    subject: string;
}

export interface GitHistoryRepo {
    repo: GitRepoRef;
    entries: GitHistoryEntry[];
    issues: GitIssue[];
}

// ------------------------------------------------------------
// コミット
// ------------------------------------------------------------

export interface GitCommitOptions {
    ignoreSubmodules: boolean;
}

export interface GitChangeCounts {
    staged: number;
    unstaged: number;
    untracked: number;
    conflicted: number;
}

export type GitCommitTargetKind = 'changes' | 'clean' | 'skipped' | 'error';

export interface GitCommitTarget {
    // リポジトリの絶対パス
    path: string;
    // プロジェクトからの相対パス（プロジェクト自身なら null）
    subPath: string | null;
    kind: GitCommitTargetKind;
    detached: boolean;
    counts: GitChangeCounts;
    entries: GitChangeEntry[];
    // コミットの作成者（user.name / user.email が未設定なら null）
    author: { name: string; email: string } | null;
    issues: GitIssue[];
    fingerprint: string;
}

export interface GitCommitProject {
    project: GitRepoRef;
    // サブモジュール（深い階層から）→ 親の順
    targets: GitCommitTarget[];
}

export interface GitCommitItem {
    path: string;
    message: string;
    fingerprint: string;
}

export interface GitCommitSelection {
    options: GitCommitOptions;
    projects: { project: GitRepoRef; items: GitCommitItem[] }[];
}

export type GitCommitStatus = 'committed' | 'skipped' | 'error';

export interface GitCommitOutcome {
    project: GitRepoRef;
    path: string;
    subPath: string | null;
    status: GitCommitStatus;
    changes: number;
    hash: string | null;
    issues: GitIssue[];
}

// ------------------------------------------------------------
// push
// ------------------------------------------------------------

export interface GitPushDestination {
    // リモート名
    remote: string;
    // リモートのブランチ名
    branch: string;
    // リモートにまだ無いブランチか
    isNew: boolean;
}

// push = 未 push のコミットがある / pushed = 無い / excluded = リモートが無いなど、push の対象にならない
export type GitPushTargetKind = 'push' | 'pushed' | 'excluded' | 'skipped' | 'error';

export interface GitPushTarget {
    // リポジトリの絶対パス
    path: string;
    // プロジェクトからの相対パス（プロジェクト自身なら null）
    subPath: string | null;
    kind: GitPushTargetKind;
    // チェックアウト中のブランチ（detached HEAD なら null）
    branch: string | null;
    // 確認時のブランチの先端
    tip: string;
    // push 先（決められなければ null）
    destination: GitPushDestination | null;
    unpushed: number;
    // 未 push のコミット（新しい順）
    commits: GitCommitSummary[];
    // commits のほかにも未 push のコミットがある
    commitsTruncated: boolean;
    issues: GitIssue[];
}

export interface GitPushProject {
    project: GitRepoRef;
    // サブモジュール（深い階層から）→ 親の順
    targets: GitPushTarget[];
}

export interface GitPushItem {
    path: string;
    branch: string;
    tip: string;
    destination: GitPushDestination;
}

export type GitPushSelection = { project: GitRepoRef; items: GitPushItem[] }[];

export type GitPushStatus = 'pushed' | 'skipped' | 'error';

export interface GitPushOutcome {
    project: GitRepoRef;
    path: string;
    subPath: string | null;
    status: GitPushStatus;
    destination: GitPushDestination;
    commits: number;
    issues: GitIssue[];
}

// ------------------------------------------------------------
// リモートURL管理
// ------------------------------------------------------------

export type GitRemoteKind = 'remote' | 'submodule';

export interface GitRemoteEntry {
    kind: GitRemoteKind;
    // リモート名、またはサブモジュール名
    name: string;
    // サブモジュールのパス（リモートは null）
    path: string | null;
    url: string;
}

export interface GitRemoteRepo {
    repo: GitRepoRef;
    entries: GitRemoteEntry[];
    issues: GitIssue[];
}

export interface GitRemoteChange {
    repoPath: string;
    kind: GitRemoteKind;
    name: string;
    path: string | null;
    from: string;
    to: string;
}

export interface GitRemoteOutcome {
    change: GitRemoteChange;
    ok: boolean;
    issue: GitIssue | null;
}

// URL の置換条件
export interface GitUrlReplaceRule {
    // 置換元（部分一致）
    from: string;
    to: string;
    // 置換後の末尾に付ける文字列
    addSuffix: string;
    // 置換後の末尾から取り除く文字列
    removeSuffix: string;
}

// ------------------------------------------------------------
// ミラー複製
// ------------------------------------------------------------

export type GitMirrorMode = 'existing' | 'github';

// ミラー複製はホストの環境だけで実行する
export interface GitMirrorRequest {
    runId: string;
    mode: GitMirrorMode;
    fromUrl: string;
    // mode = existing の複製先
    toUrl: string;
    // mode = github の作成内容
    github: {
        // 所有者（ユーザー名または組織名）
        owner: string;
        name: string;
        visibility: 'private' | 'public';
        description: string;
    };
    keepTemp: boolean;
}

export type GitMirrorStep = 'create-repo' | 'clone' | 'push' | 'cleanup';

export interface GitMirrorResult {
    ok: boolean;
    // 失敗した段階
    failedStep: GitMirrorStep | null;
    detail: string;
    // 複製先の URL
    toUrl: string;
    // 残した一時ディレクトリ
    keptTempDir: string | null;
    cancelled: boolean;
}

export interface GitGhStatus {
    installed: boolean;
    authenticated: boolean;
    detail: string;
}
