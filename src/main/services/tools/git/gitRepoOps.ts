// リポジトリ 1 つに対する git の問い合わせ（executor を使う小さな操作の集まり）
import type { GitExecResult, GitExecutor } from './exec/GitExecutor';
import { countLines, parseStatusV2, parseSubmoduleStatus, isSubmoduleCommitOnly, type StatusEntry } from './gitParsers';

/** git を実行し、出力の空でない行の数を返す（失敗・空なら 0）。 */
export async function countGitLines(exec: GitExecutor, repo: string, args: string[]): Promise<number> {
    const result = await exec.git(repo, args);
    return countLines(result.stdout);
}

/** 未コミットの変更を StatusEntry の一覧で返す。取得に失敗した場合は null。 */
export async function getStatusEntries(exec: GitExecutor, repo: string): Promise<StatusEntry[] | null> {
    const result = await exec.git(repo, ['status', '--porcelain=v2', '-z']);
    if (result.code !== 0) return null;
    return parseStatusV2(result.stdout);
}

/** ファイルの未コミットの変更（サブモジュールのコミットのずれだけのエントリを除く）。取得に失敗した場合は null。 */
export async function getFileChanges(exec: GitExecutor, repo: string): Promise<StatusEntry[] | null> {
    const entries = await getStatusEntries(exec, repo);
    return entries === null ? null : entries.filter(entry => !isSubmoduleCommitOnly(entry));
}

/** 親が rev で記録しているサブモジュールのコミット。取得できない場合は null。 */
export async function getRecordedCommit(
    exec: GitExecutor,
    repo: string,
    subPath: string,
    rev = 'HEAD'
): Promise<string | null> {
    const result = await exec.git(repo, ['ls-tree', rev, '--', subPath]);
    if (result.code !== 0) return null;
    // 出力の形式: "160000 commit <hash>\t<path>"
    const parts = result.stdout.split(/\s+/);
    return parts.length >= 3 && parts[0] === '160000' && parts[1] === 'commit' ? parts[2] : null;
}

/** チェックアウト中のブランチ。コミットを直接チェックアウトしている場合は null。 */
export async function getCurrentBranch(exec: GitExecutor, repo: string): Promise<string | null> {
    const result = await exec.git(repo, ['symbolic-ref', '--short', '-q', 'HEAD']);
    if (result.code !== 0) return null;
    return result.stdout.trim() || null;
}

/** ancestor が descendant の履歴に含まれるか（同じコミットも含む）。 */
export async function isAncestor(exec: GitExecutor, repo: string, ancestor: string, descendant: string) {
    return (await exec.git(repo, ['merge-base', '--is-ancestor', ancestor, descendant])).code === 0;
}

/** base に対して head が進んでいる / 遅れているコミット数。取得できない場合は null。 */
export async function countAheadBehind(
    exec: GitExecutor,
    repo: string,
    base: string,
    head: string
): Promise<{ ahead: number; behind: number } | null> {
    const result = await exec.git(repo, ['rev-list', '--left-right', '--count', `${base}...${head}`]);
    const parts = result.stdout.trim().split(/\s+/);
    if (result.code !== 0 || parts.length !== 2) return null;
    return { ahead: Number(parts[1]), behind: Number(parts[0]) };
}

/** コミットが手元にあるか。 */
export async function commitExists(exec: GitExecutor, repo: string, commit: string): Promise<boolean> {
    return (await exec.git(repo, ['cat-file', '-e', `${commit}^{commit}`])).code === 0;
}

/** リポジトリの直下に .gitmodules があるか。 */
export async function hasGitmodules(exec: GitExecutor, repo: string): Promise<boolean> {
    const [exists] = await exec.filesExist([exec.path.join(repo, '.gitmodules')]);
    return exists;
}

/** ベアリポジトリか。 */
export async function isBare(exec: GitExecutor, repo: string): Promise<boolean> {
    const result = await exec.git(repo, ['rev-parse', '--is-bare-repository']);
    return result.stdout.trim() === 'true';
}

/** HEAD がブランチを指しているか（detached HEAD なら false）。 */
export async function isOnBranch(exec: GitExecutor, repo: string): Promise<boolean> {
    return (await exec.git(repo, ['symbolic-ref', '-q', 'HEAD'])).code === 0;
}

/** リモート名の一覧と、取得した git の実行結果（失敗の判定に使う）。 */
export async function listRemotes(
    exec: GitExecutor,
    repo: string
): Promise<{ result: GitExecResult; remotes: string[] }> {
    const result = await exec.git(repo, ['remote']);
    return { result, remotes: result.stdout.split(/\r?\n/).filter(Boolean) };
}

/** git の設定の値。未設定なら null。 */
export async function readGitConfig(exec: GitExecutor, repo: string, key: string): Promise<string | null> {
    const result = await exec.git(repo, ['config', '--get', key]);
    return result.code === 0 ? result.stdout.trim() || null : null;
}

/** upstream の名前（origin/main など）。未設定なら null。 */
export async function getUpstream(exec: GitExecutor, repo: string): Promise<string | null> {
    const result = await exec.git(repo, ['rev-parse', '--abbrev-ref', '@{u}']);
    return result.code === 0 ? result.stdout.trim() || null : null;
}

/**
 * 初期化済みサブモジュールのパス（repo からの相対パス）を深い階層から順に返す。
 * recursive なら入れ子のサブモジュールも含める。取得に失敗した場合は null。
 */
export async function getSubmodulePaths(exec: GitExecutor, repo: string, recursive = true): Promise<string[] | null> {
    if (!(await hasGitmodules(exec, repo))) return [];
    const args = ['submodule', 'status'];
    if (recursive) args.push('--recursive');
    const result = await exec.git(repo, args);
    if (result.code !== 0) return null;
    const paths = parseSubmoduleStatus(result.stdout)
        .filter(entry => entry.state !== '-')
        .map(entry => entry.path);
    const depth = (value: string) => value.split('/').length - 1;
    // 深い階層から処理できるように、階層の深さ・パスの降順に並べる
    return paths.sort((a, b) => depth(b) - depth(a) || (a < b ? 1 : a > b ? -1 : 0));
}

// 1 回の git hash-object に渡すパスの数（コマンドラインの長さの上限を超えないため）
const HASH_BATCH_SIZE = 50;

/**
 * 変更のあるファイルの今の内容の指紋（「パス=内容のハッシュ」の行。削除されたパスとディレクトリは「パス=-」）。
 * パスは repo からの相対パス。取得に失敗した場合は null。
 */
export async function contentFingerprint(exec: GitExecutor, repo: string, paths: string[]): Promise<string | null> {
    const unique = [...new Set(paths)].sort();
    const exists = await exec.filesExist(unique.map(item => exec.path.join(repo, item)));
    const files = unique.filter((_, index) => exists[index]);
    const hashes = new Map<string, string>();
    for (let start = 0; start < files.length; start += HASH_BATCH_SIZE) {
        const batch = files.slice(start, start + HASH_BATCH_SIZE);
        const result = await exec.git(repo, ['hash-object', '--', ...batch]);
        const lines = result.stdout.split(/\r?\n/).filter(Boolean);
        if (result.code !== 0 || lines.length !== batch.length) return null;
        batch.forEach((item, index) => hashes.set(item, lines[index]));
    }
    return unique.map(item => `${item}=${hashes.get(item) ?? '-'}`).join('\n');
}

/** インデックスにあるサブモジュール（gitlink）のパス。取得に失敗した場合は null。 */
export async function listGitlinks(exec: GitExecutor, repo: string): Promise<string[] | null> {
    const result = await exec.git(repo, ['ls-files', '-z', '--stage']);
    if (result.code !== 0) return null;
    // 1 件の形式: "<mode> <hash> <stage>\t<path>"
    return result.stdout
        .split('\0')
        .filter(record => record.startsWith('160000 '))
        .map(record => record.slice(record.indexOf('\t') + 1));
}
