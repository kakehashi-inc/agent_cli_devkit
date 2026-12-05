import { PI_SESSIONS_REL, PI_SETTINGS_REL } from '../../../shared/agents/pi/constants';
import type { AgentEnvironment, CleanupInUseSession } from '../../../shared/agents/types';
import { createCleanupProbe, type CleanupProbe, type RemoveTarget } from '../common/cleanup/CleanupProbe';
import type { CleanupBlock, CleanupHandler, HandledChild } from '../common/cleanup/handledCleanup';
import { homePath, MINUTE_MS } from '../common/cleanup/resolvedCleanup';
import { readStrictJsonFile } from '../common/json/jsonConfigFile';
import { HomeFs } from '../common/wsl/HomeFs';
import type { WslDetector } from '../common/wsl/WslDetector';
import { piSessionDirSetting } from './piPaths';
import { piPathKey, piSessionFolderName, type PiPathOs } from './piProjectPaths';

// セッションファイルの拡張子（pi と同じく大文字小文字を区別する）。
const SESSION_FILE_SUFFIX = '.jsonl';
// すべてのセッションファイルで最初に読む範囲。ヘッダーは通常先頭の数百バイトの 1 行なので、ほとんどはこの範囲で判定できる。
const HEADER_FIRST_BYTES = 4 * 1024;
// ヘッダーを探す範囲。最初の範囲で判定できないファイルだけをここまで読み直す。pi は 1 MiB まで探すが、
// この範囲で判定できないものはパス不明にする。
const HEADER_MAX_BYTES = 64 * 1024;
// この時間内に更新された（未来の日時を含む）セッションファイルを含む行は、実行中の可能性があるため承認されない限り削除しない。
const RECENT_UPDATE_MS = 5 * MINUTE_MS;

/** セッションフォルダーの中のセッションファイル 1 つ。 */
interface SessionFile {
    name: string;
    path: string;
    // 置かれているフォルダーの絶対パス
    folder: string;
    size: number;
    mtimeMs: number;
    // ヘッダーのセッション ID（読めなければ null）
    id: string | null;
}

/** 作業ディレクトリのパスごと（パス不明のものはフォルダーごと）の行。 */
interface SessionRow {
    // パスの行は比較キー、パス不明の行はフォルダーの名前
    name: string;
    // 表示するパス（ヘッダーの cwd の綴り）。パス不明の行は無し。
    display?: string;
    files: SessionFile[];
    // 行のファイルを消した後に、空になっていれば消すフォルダー
    folders: Set<string>;
    // 中身の無いフォルダーだけの行（フォルダー自体が消す対象）
    ownsFolder: boolean;
}

/** セッションファイルのヘッダーのうち、行の組み立てに使う値。 */
interface SessionHeader {
    id: string;
    cwd: unknown;
}

/** 先頭の範囲から調べたヘッダー。null はヘッダーが無い（セッションではない）、undefined は範囲の中で判定できない。 */
type HeaderScan = SessionHeader | null | undefined;

/**
 * pi と同じく、空の行と JSON として読めない行（false・0・null など偽の値を含む）を飛ばし、最初に読めた行を調べる。
 * type が 'session' で文字列の id を持てばヘッダーとして返し、そうでなければセッションではないので null を返す。
 * head は先頭 bytes バイトを読んだもので、bytes より短ければファイル全体とする。全体でなければ最後の切れた行は調べず、
 * 読めた行が無ければ undefined を返す。
 */
function parseHeader(head: Buffer, bytes: number): HeaderScan {
    const whole = head.length < bytes;
    const lines = head.toString('utf8').split('\n');
    for (const line of whole ? lines : lines.slice(0, -1)) {
        if (line.trim().length === 0) continue;
        let entry: unknown;
        try {
            entry = JSON.parse(line);
        } catch {
            continue;
        }
        if (!entry) continue;
        const { type, id, cwd } = entry as { type?: unknown; id?: unknown; cwd?: unknown };
        return type === 'session' && typeof id === 'string' ? { id, cwd } : null;
    }
    return whole ? null : undefined;
}

/**
 * 各ファイルのヘッダーを読む。まずすべてを先頭 HEADER_FIRST_BYTES で調べ、判定できないファイルだけを先頭
 * HEADER_MAX_BYTES まで読み直す。読めないファイルと、その範囲でも判定できないファイルは null にする。
 */
async function readHeaders(probe: CleanupProbe, paths: string[]): Promise<(SessionHeader | null)[]> {
    const scans = (await probe.readHeads(paths, HEADER_FIRST_BYTES)).map(head =>
        head ? parseHeader(head, HEADER_FIRST_BYTES) : null
    );
    const pending = scans.flatMap((scan, index) => (scan === undefined ? [index] : []));
    if (pending.length > 0) {
        const heads = await probe.readHeads(
            pending.map(index => paths[index]),
            HEADER_MAX_BYTES
        );
        pending.forEach((index, i) => {
            const head = heads[i];
            scans[index] = head ? parseHeader(head, HEADER_MAX_BYTES) : null;
        });
    }
    return scans.map(scan => scan ?? null);
}

/** フォルダーの名前の比較用の形（Windows はファイル名の大文字小文字を区別しない）。 */
function folderNameKey(os: PiPathOs, name: string): string {
    return os === 'win32' ? name.toLowerCase() : name;
}

/**
 * sessions 直下のフォルダーを一覧し、各フォルダーの .jsonl をヘッダーの cwd で行にまとめる。
 * ヘッダーを読めない・セッションではない・cwd が空か絶対パスでないファイルは、フォルダーごとのパス不明の行にする。
 * 中身の無いフォルダーは、ヘッダーの cwd を pi と同じ規則で符号化した名前が一致する行に添え（その行を消すときに一緒に消す）、
 * 一致する行が無ければフォルダーごとのパス不明の行にする。リンク、一覧できないフォルダー、.jsonl 以外の中身は扱わない。
 * sessions を一覧できなければ例外を投げる。
 */
async function readSessionRows(probe: CleanupProbe): Promise<SessionRow[]> {
    const root = await homePath(probe, PI_SESSIONS_REL);
    const listed = await probe.tryListNested(root, 1);
    if (listed === null) throw new Error(`Failed to list ${PI_SESSIONS_REL}`);
    const folders = listed.filter(entry => entry.type === 'dir');
    const contents = await probe.listEach(folders.map(folder => folder.path));
    const files: { file: SessionFile; folderName: string }[] = [];
    const emptyFolders: { name: string; path: string }[] = [];
    folders.forEach((folder, i) => {
        const children = contents[i];
        if (!children) {
            console.error(`Failed to list ${PI_SESSIONS_REL}/${folder.rel}`);
            return;
        }
        if (children.length === 0) emptyFolders.push({ name: folder.rel, path: folder.path });
        for (const child of children) {
            if (child.type !== 'file' || !child.name.endsWith(SESSION_FILE_SUFFIX)) continue;
            files.push({
                folderName: folder.rel,
                file: {
                    name: child.name,
                    path: child.path,
                    folder: folder.path,
                    size: child.size,
                    mtimeMs: child.mtimeMs,
                    id: null,
                },
            });
        }
    });

    const headers = await readHeaders(
        probe,
        files.map(({ file }) => file.path)
    );
    const rows = new Map<string, SessionRow>();
    // 行の綴りを符号化したフォルダーの名前 → 行（中身の無いフォルダーを添える先）
    const byFolderName = new Map<string, SessionRow>();
    files.forEach(({ file, folderName }, i) => {
        const header = headers[i];
        if (header) file.id = header.id;
        const cwd = typeof header?.cwd === 'string' ? header.cwd : '';
        const key = piPathKey(probe.os, cwd);
        const name = key.length > 0 ? key : folderName;
        const row = rows.get(name) ?? {
            name,
            ...(key.length > 0 ? { display: cwd } : {}),
            files: [],
            folders: new Set<string>(),
            ownsFolder: false,
        };
        row.files.push(file);
        row.folders.add(file.folder);
        rows.set(name, row);
        if (key.length > 0) byFolderName.set(folderNameKey(probe.os, piSessionFolderName(cwd)), row);
    });
    for (const folder of emptyFolders) {
        const owner = byFolderName.get(folderNameKey(probe.os, folder.name));
        if (owner) {
            owner.folders.add(folder.path);
        } else {
            rows.set(folder.name, {
                name: folder.name,
                files: [],
                folders: new Set([folder.path]),
                ownsFolder: true,
            });
        }
    }
    return [...rows.values()];
}

/** 行のうち、直近に更新された（更新日時が分からないものを含む）セッションファイル。 */
function inUseSessionsOf(row: SessionRow, now: number): CleanupInUseSession[] {
    return row.files.flatMap((file): CleanupInUseSession[] => {
        const id = file.id ?? file.name;
        if (!(file.mtimeMs > 0)) return [{ id, reason: 'unknown' }];
        return now - file.mtimeMs < RECENT_UPDATE_MS ? [{ id, reason: 'recent' }] : [];
    });
}

/**
 * 行のファイルを消し、続けて行のフォルダーのうち空になったものを消す。消せずに残ったファイルがある行と、
 * 中身の無いフォルダーだけの行でフォルダーが残った行の名前を返し、残ったパスを failedPaths に追加する。
 * ほかの行のファイルや .jsonl 以外の中身が残るフォルダーは、消さずに残す（消せなかったものにしない）。
 */
async function removeRows(
    probe: CleanupProbe,
    env: AgentEnvironment,
    rows: readonly SessionRow[],
    failedPaths: string[]
): Promise<string[]> {
    const failed = new Set<string>();
    const fileTargets = rows.flatMap(row => row.files.map((file): RemoveTarget => ({ path: file.path, type: 'file' })));
    const fileLeft = await probe.removeReporting(fileTargets);
    let index = 0;
    for (const row of rows) {
        const remaining = fileLeft.slice(index, index + row.files.length).flat();
        index += row.files.length;
        if (remaining.length > 0) {
            failed.add(row.name);
            failedPaths.push(...remaining);
        }
    }
    const folders = [...new Set(rows.flatMap(row => [...row.folders]))];
    const folderLeft = await probe.removeReporting(folders.map((path): RemoveTarget => ({ path, type: 'empty-dir' })));
    folders.forEach((path, i) => {
        if (folderLeft[i].length === 0) return;
        for (const row of rows) {
            if (!row.ownsFolder || !row.folders.has(path)) continue;
            failed.add(row.name);
            failedPaths.push(...folderLeft[i]);
        }
    });
    for (const name of failed) console.error(`Failed to remove pi sessions ${name} (${JSON.stringify(env)})`);
    return [...failed];
}

/**
 * pi のセッション（~/.pi/agent/sessions）を、ヘッダーに記録された作業ディレクトリのパスごとの行で消すクリーンアップ候補。
 * 行の名前はパスの比較キー（パス不明の行はフォルダーの名前）で、削除のたびに一覧し直して、その時点の行のファイルを消す。
 * pi はセッションの実行中をファイル以外に記録しないため、直近 5 分以内に更新されたファイル（未来の日時を含む）か
 * 更新日時の分からないファイルを含む行は使用中の可能性があるものとし、利用者が承認した行だけを消す。
 * 一覧に無い名前、個別に選択したが承認されていない使用中の可能性がある行、消せずに残ったものがある行は、
 * 消せなかったものとして返す。
 */
export function createPiSessionHandler(detector: WslDetector): CleanupHandler {
    return {
        async listChildren(env: AgentEnvironment): Promise<HandledChild[]> {
            const rows = await readSessionRows(createCleanupProbe(env, detector));
            const now = Date.now();
            return rows.map((row): HandledChild => {
                const inUseSessions = inUseSessionsOf(row, now);
                return {
                    name: row.name,
                    ...(row.display !== undefined ? { displayName: row.display } : { pathUnknown: true }),
                    size: row.files.reduce((sum, file) => sum + file.size, 0),
                    fileCount: row.files.length,
                    ...(inUseSessions.length > 0 ? { excluded: 'in-use' as const, inUseSessions } : {}),
                };
            });
        },
        async remove(env, names, approved, failedPaths = []) {
            const probe = createCleanupProbe(env, detector);
            const rows = await readSessionRows(probe);
            const now = Date.now();
            const approvedNames = new Set(approved);
            const allowed = (row: SessionRow) => approvedNames.has(row.name) || inUseSessionsOf(row, now).length === 0;
            if (names === 'all') return removeRows(probe, env, rows.filter(allowed), failedPaths);
            const byName = new Map(rows.map(row => [row.name, row]));
            const skipped: string[] = [];
            const targets: SessionRow[] = [];
            for (const name of names) {
                const row = byName.get(name);
                if (row && allowed(row)) targets.push(row);
                else skipped.push(name);
            }
            return [...skipped, ...(await removeRows(probe, env, targets, failedPaths))];
        },
    };
}

/**
 * settings.json に sessionDir（空でない文字列）があれば、pi が新しいセッションを別の場所へ保存し、この行はその場所を
 * 扱わない旨の注記を返す。settings.json を読めない場合は注記を出さない（pi もその設定を使わない）。
 */
export function createPiSessionDirNotice(detector: WslDetector) {
    return async (env: AgentEnvironment): Promise<CleanupBlock | null> => {
        try {
            const { root } = await readStrictJsonFile(new HomeFs(env, detector), PI_SETTINGS_REL, {
                allowEmpty: true,
            });
            const value = piSessionDirSetting(root);
            return value !== null ? { noticeKey: 'pi.cleanup.notice.sessionDir', noticeParams: { path: value } } : null;
        } catch (error) {
            console.error(`Failed to read ${PI_SETTINGS_REL} (${JSON.stringify(env)}):`, error);
            return null;
        }
    };
}
