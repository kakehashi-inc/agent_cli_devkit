import {
    GROK_DIR,
    GROK_PROJECT_GRANTS_CLEANUP_KEY,
    GROK_PROJECT_MEMORY_CLEANUP_KEY,
    GROK_PROJECT_RECORDS_CLEANUP_KEY,
    GROK_SESSIONS_CLEANUP_KEY,
} from '../../../shared/agents/grok/constants';
import type { CleanupCandidate, CleanupChildBadge } from '../../../shared/agents/types';
import type { CleanupProbe, ProbeEntry, RemoveTarget } from '../common/cleanup/CleanupProbe';
import { homePath, type CandidateSource } from '../common/cleanup/resolvedCleanup';
import { sqliteFilesOnlyNotice } from '../common/sqlite/sqliteNotices';
import {
    removeRows,
    removeTargetOf,
    resolveRows,
    type GrokCleanupContext,
    type GrokRemoval,
    type GrokRowCleanup,
} from './grokCleanupRows';
import { readGitOrigins } from './grokGitOrigin';
import { grokProjectFolderName, grokSessionIdOfName, isGrokSessionId } from './grokHostFormat';
import {
    hasGrokSessionDatabase,
    readGrokHost,
    removeGrokHostRecords,
    type GrokHostData,
    type GrokHostProject,
    type GrokHostRoot,
} from './grokHostStore';
import {
    decodeGrokSessionDirName,
    GrokPathBook,
    grokMemoryScopeOfRemote,
    grokMemoryScopesOfPath,
    grokPathKey,
    isGrokAbsolutePath,
    isGrokSubpathKey,
    parseGrokCwdFile,
    parseGrokPromptContextScope,
    parseGrokSummaryCwd,
    parseGrokSummaryRemotes,
} from './grokProjectPaths';
import {
    GROK_TRUSTED_FOLDERS_REL,
    readGrokTrustRecords,
    removeGrokTrustRecords,
    type GrokTrustRecord,
} from './grokTrustedFolders';

const SESSIONS_REL = `${GROK_DIR}/sessions`;
const DEBUG_REL = `${GROK_DIR}/debug`;
const MEMORY_WORKSPACES_REL = `${GROK_DIR}/memory-v2/workspaces`;
const LEGACY_MEMORY_REL = `${GROK_DIR}/memory`;
// プロジェクトのメモリとして扱わないスコープ。
const GLOBAL_MEMORY_SCOPE = 'global';
// sessions/<符号化したパス> 直下の、プロジェクト別の許可のファイル。
const PERMISSION_FILE = /^permission.*\.toml$/;
const SANDBOX_GRANTS_FILE = 'sandbox_grants.toml';
// sessions/<符号化したパス> 直下の、元のパスを持つファイル。
const CWD_FILE = '.cwd';
const CWD_MAX_BYTES = 64 * 1024;
// セッションの中で読むファイルの名前。
const SUMMARY_FILE = 'summary.json';
const PROMPT_CONTEXT_FILE = 'prompt_context.json';
// セッションのファイルを読む上限。切れたファイルは解析できないので、読めなかったものとして扱う。
const SESSION_FILE_MAX_BYTES = 2 * 1024 * 1024;
// セッションのファイルを 1 回にまとめて読む数。
const SESSION_READ_BATCH = 32;
// パスを特定できないメモリの印の文言。
const MEMORY_PATH_UNKNOWN_LABEL_KEY = 'grok.cleanup.memoryPathUnknown';
// セッションのフォルダーが無く、パスも特定できない付随データをまとめた行の識別子と、表示する場所、印の文言。
const LEFTOVER_ROW = ':leftovers';
const LEFTOVER_LOCATION = 'agent-host';
const LEFTOVER_LABEL_KEY = 'grok.cleanup.sessionLeftovers';

/** sessions 直下のディレクトリ 1 つ。 */
interface SessionDir {
    name: string;
    path: string;
    // 特定できた元のパスの綴り（特定できなければ null）
    spelling: string | null;
    size: number;
    fileCount: number;
    // プロジェクト別の許可のファイル
    grantFiles: ProbeEntry[];
    // 各セッションのディレクトリ
    sessionPaths: string[];
    // 名前から分かるセッションの ID
    sessionIds: string[];
}

/**
 * 同じパスのセッションをまとめた行。key は照合キーで、パスを特定できない行は sessions 直下のディレクトリ名かセッションの ID、
 * パスを特定できない付随データの行は LEFTOVER_ROW。
 */
interface SessionRow {
    key: string;
    pathUnknown: boolean;
    // sessions 直下のディレクトリ
    dirs: SessionDir[];
    sessionPaths: string[];
    // セッションの ID
    ids: Set<string>;
    // 新しい保存先の、プロジェクトのフォルダーの外にあるものとデバッグのログ
    entries: ProbeEntry[];
}

/** 新しい保存先のプロジェクトのフォルダー 1 つ。 */
interface ProjectFolder {
    entry: ProbeEntry;
    // 行の識別子と、フォルダーの中のその行のセッションだけのもの。別のパスが同じフォルダーを使うと複数になる。
    owners: Map<string, ProbeEntry[]>;
}

/** メモリのスコープ 1 つ。 */
interface MemoryScope {
    name: string;
    // memory-v2/workspaces/<name> と memory/<name>
    entries: ProbeEntry[];
    // 対応するパスの照合キー
    keys: Set<string>;
}

interface GrokLayout {
    records: GrokTrustRecord[];
    rows: SessionRow[];
    projects: ProjectFolder[];
    hostRoots: GrokHostRoot[];
    book: GrokPathBook;
    scopes: MemoryScope[];
}

/**
 * 項目ごとのセッションのファイルを、各項目から順番に少しずつまとめて読む。extract が真を返した項目は
 * 以降のセッションを読まない。まとめて読むごとに stop を確かめ、真なら打ち切る。
 */
async function readSessionFiles<T extends { sessionPaths: readonly string[] }>(
    probe: CleanupProbe,
    items: readonly T[],
    fileName: string,
    extract: (text: string, item: T) => boolean,
    stop: () => boolean = () => false
): Promise<void> {
    const cursors = new Map(items.map(item => [item, 0]));
    while (!stop()) {
        const batch: { item: T; path: string }[] = [];
        let added = true;
        while (added && batch.length < SESSION_READ_BATCH) {
            added = false;
            for (const [item, cursor] of cursors) {
                if (batch.length >= SESSION_READ_BATCH || cursor >= item.sessionPaths.length) continue;
                batch.push({ item, path: probe.join(item.sessionPaths[cursor], fileName) });
                cursors.set(item, cursor + 1);
                added = true;
            }
        }
        if (batch.length === 0) return;
        const heads = await probe.readHeads(
            batch.map(entry => entry.path),
            SESSION_FILE_MAX_BYTES
        );
        batch.forEach(({ item }, i) => {
            const head = heads[i];
            if (head && extract(head.toString('utf8'), item)) cursors.delete(item);
        });
    }
}

/** sessions 直下のディレクトリを一覧し、ディレクトリ名、.cwd、summary.json の info.cwd の順に元のパスを読む。 */
async function readSessionDirs(probe: CleanupProbe): Promise<SessionDir[]> {
    const root = await homePath(probe, SESSIONS_REL);
    const listed = (await probe.listNested(root, 1)).filter(entry => entry.type === 'dir');
    const contents = await probe.listEach(listed.map(entry => entry.path));
    const dirs = listed.map((entry, i): SessionDir => {
        const children = contents[i] ?? [];
        const sessions = children.filter(child => child.type === 'dir');
        return {
            name: entry.rel,
            path: entry.path,
            spelling: decodeGrokSessionDirName(probe.os, entry.rel),
            size: children.reduce((sum, child) => sum + child.size, 0),
            fileCount: children.reduce((sum, child) => sum + child.fileCount, 0),
            grantFiles: children.filter(
                child =>
                    child.type === 'file' && (child.name === SANDBOX_GRANTS_FILE || PERMISSION_FILE.test(child.name))
            ),
            sessionPaths: sessions.map(child => child.path),
            sessionIds: sessions.map(child => child.name).filter(isGrokSessionId),
        };
    });

    const withoutName = dirs.filter(dir => dir.spelling === null);
    const cwdHeads = await probe.readHeads(
        withoutName.map(dir => probe.join(dir.path, CWD_FILE)),
        CWD_MAX_BYTES
    );
    withoutName.forEach((dir, i) => {
        const head = cwdHeads[i];
        dir.spelling = head ? parseGrokCwdFile(probe.os, head.toString('utf8')) : null;
    });
    await readSessionFiles(
        probe,
        withoutName.filter(dir => dir.spelling === null),
        SUMMARY_FILE,
        (text, dir) => {
            dir.spelling ??= parseGrokSummaryCwd(probe.os, text);
            return dir.spelling !== null;
        }
    );
    return dirs;
}

/** 識別子の行を返す。無ければ作る。 */
function rowOf(rows: Map<string, SessionRow>, key: string, pathUnknown: boolean): SessionRow {
    let row = rows.get(key);
    if (!row) {
        row = { key, pathUnknown, dirs: [], sessionPaths: [], ids: new Set(), entries: [] };
        rows.set(key, row);
    }
    return row;
}

/** 同じパスのディレクトリを 1 行にまとめる。パスを特定できないディレクトリはそれぞれ 1 行にする。 */
function addSessionDirs(
    os: CleanupProbe['os'],
    rows: Map<string, SessionRow>,
    dirs: readonly SessionDir[],
    book: GrokPathBook
): void {
    for (const dir of dirs) {
        if (dir.spelling !== null) book.addPath(dir.spelling);
        const key = dir.spelling !== null ? grokPathKey(os, dir.spelling) : dir.name;
        const row = rowOf(rows, key, dir.spelling === null);
        row.dirs.push(dir);
        row.sessionPaths.push(...dir.sessionPaths);
        for (const id of dir.sessionIds) row.ids.add(id);
    }
}

/**
 * 新しい保存先のセッションを、同じパスの行にまとめる。パスの記録が無いセッションは、それぞれ 1 行にする。セッションのフォルダーが無く
 * 付随データだけのものは、入っているプロジェクトのフォルダーの名前が 1 つのパスだけと一致すればそのパスの行に、
 * それ以外は LEFTOVER_ROW にまとめる。
 */
function addHostSessions(
    os: CleanupProbe['os'],
    rows: Map<string, SessionRow>,
    host: GrokHostData,
    book: GrokPathBook
): ProjectFolder[] {
    const foldName = (name: string) => (os === 'win32' ? name.toLowerCase() : name);
    for (const { spelling } of host.sessions.values()) {
        if (spelling !== null) book.addPath(spelling);
    }
    const keysByFolder = new Map<string, Set<string>>();
    for (const key of book.keys()) {
        const name = foldName(grokProjectFolderName(os, book.display(key)));
        keysByFolder.set(name, (keysByFolder.get(name) ?? new Set()).add(key));
    }
    const keysOf = (project: GrokHostProject) => [...(keysByFolder.get(foldName(project.entry.name)) ?? [])];

    const keyById = new Map([...rows.values()].flatMap(row => [...row.ids].map(id => [id, row.key] as const)));
    const folderKeyById = new Map<string, string>();
    for (const project of host.projects) {
        const keys = keysOf(project);
        if (keys.length !== 1) continue;
        for (const id of project.sessions.keys()) folderKeyById.set(id, keys[0]);
    }
    for (const session of host.sessions.values()) {
        const pathKey =
            session.spelling !== null
                ? grokPathKey(os, session.spelling)
                : (keyById.get(session.id) ?? (session.hasBody ? undefined : folderKeyById.get(session.id)));
        const key = pathKey ?? (session.hasBody ? session.id : LEFTOVER_ROW);
        const row = rowOf(rows, key, pathKey === undefined);
        row.ids.add(session.id);
        row.entries.push(...session.entries);
        keyById.set(session.id, key);
    }

    const hostKeys = new Set([...host.sessions.keys()].map(id => keyById.get(id)));
    return host.projects.map((project): ProjectFolder => {
        const owners = new Map<string, ProbeEntry[]>();
        const own = (key: string, entries: readonly ProbeEntry[]) =>
            owners.set(key, [...(owners.get(key) ?? []), ...entries]);
        for (const [id, entries] of project.sessions) own(keyById.get(id) ?? LEFTOVER_ROW, entries);
        const samePath = keysOf(project);
        for (const key of samePath.filter(item => hostKeys.has(item))) own(key, []);
        // セッションが 1 つも関わらないフォルダーは、名前が一致する唯一のパスの行か、付随データの行に含める
        if (owners.size === 0) {
            const known = samePath.length === 1;
            own(rowOf(rows, known ? samePath[0] : LEFTOVER_ROW, !known).key, []);
        }
        return { entry: project.entry, owners };
    });
}

/** デバッグのログのうち、名前が行のセッションの ID のものを行に加える。 */
async function addDebugLogs(probe: CleanupProbe, rows: ReadonlyMap<string, SessionRow>): Promise<void> {
    const rowById = new Map([...rows.values()].flatMap(row => [...row.ids].map(id => [id, row] as const)));
    if (rowById.size === 0) return;
    const rowOfName = (name: string) => rowById.get(grokSessionIdOfName(name) ?? '');
    const logs = await probe.list(await homePath(probe, DEBUG_REL), name => rowOfName(name) !== undefined);
    for (const log of logs) rowOfName(log.name)?.entries.push(log);
}

/** memory-v2/workspaces のスコープを、同名の旧メモリと一緒に一覧する。global は含めない。 */
async function readMemoryScopes(probe: CleanupProbe): Promise<MemoryScope[]> {
    const listed = await probe.list(await homePath(probe, MEMORY_WORKSPACES_REL), name => name !== GLOBAL_MEMORY_SCOPE);
    const dirs = listed.filter(entry => entry.type === 'dir');
    if (dirs.length === 0) return [];
    const names = new Set(dirs.map(dir => dir.name));
    const legacy = await probe.list(await homePath(probe, LEGACY_MEMORY_REL), name => names.has(name));
    return dirs.map(dir => ({
        name: dir.name,
        entries: [dir, ...legacy.filter(entry => entry.name === dir.name)],
        keys: new Set<string>(),
    }));
}

/**
 * セッションに記録された memory_workspace_path で、スコープとパスを対応付ける。パスごとに対応が取れたら
 * 以降のセッションを読まず、すべてのスコープに対応が付けば打ち切る。内容はこの項目以外を使わない。
 * 対応が取れたパスの照合キーを返す。
 */
async function mapScopesByPromptContext(
    probe: CleanupProbe,
    rows: readonly SessionRow[],
    scopes: readonly MemoryScope[]
): Promise<Set<string>> {
    const byName = new Map(scopes.map(scope => [scope.name, scope]));
    const mapped = new Set<string>();
    await readSessionFiles(
        probe,
        rows.filter(row => !row.pathUnknown),
        PROMPT_CONTEXT_FILE,
        (text, row) => {
            const name = parseGrokPromptContextScope(text);
            const scope = name !== null ? byName.get(name) : undefined;
            if (!scope) return false;
            scope.keys.add(row.key);
            mapped.add(row.key);
            return true;
        },
        () => scopes.every(scope => scope.keys.size > 0)
    );
    return mapped;
}

/**
 * パスの原文、.git/config の origin、summary.json の git_remotes からスコープ名を計算し、実在するスコープと
 * 一致したものだけを対応付ける。一致しないものは対応付けないので、入力の規則が違っていてもパス不明のままになる。
 */
async function mapScopesByHash(
    probe: CleanupProbe,
    rows: readonly SessionRow[],
    book: GrokPathBook,
    scopes: readonly MemoryScope[],
    alreadyMapped: ReadonlySet<string>
): Promise<void> {
    const byName = new Map(scopes.map(scope => [scope.name, scope]));
    const adopt = (key: string, name: string | null) => {
        if (name !== null) byName.get(name)?.keys.add(key);
    };
    const keys = book.keys();
    const origins = await readGitOrigins(
        probe,
        keys.flatMap(key => book.spellings(key))
    );
    for (const key of keys) {
        for (const spelling of book.spellings(key)) {
            for (const name of grokMemoryScopesOfPath(probe.os, spelling)) adopt(key, name);
            for (const url of origins.get(spelling) ?? []) adopt(key, grokMemoryScopeOfRemote(url));
        }
    }
    await readSessionFiles(
        probe,
        rows.filter(row => !row.pathUnknown && !alreadyMapped.has(row.key)),
        SUMMARY_FILE,
        (text, row) => {
            const urls = parseGrokSummaryRemotes(text);
            for (const url of urls) adopt(row.key, grokMemoryScopeOfRemote(url));
            return urls.length > 0;
        }
    );
}

/** 例外の 1 行目（パーサーのメッセージは 2 行目以降にファイル本文の抜粋を含む）。 */
function firstLine(error: unknown): string {
    return (error instanceof Error ? error.message : String(error)).split('\n')[0];
}

/** 信頼の記録を読む。読めない場合はログを残して空にする（他の行の表示を止めない）。 */
async function readTrustRecordsSafely(context: GrokCleanupContext): Promise<GrokTrustRecord[]> {
    try {
        return await readGrokTrustRecords(context.fs);
    } catch (error) {
        console.error(`Failed to read Grok trusted folders (${JSON.stringify(context.env)}): ${firstLine(error)}`);
        return [];
    }
}

/** 新しい保存先を読む。読めない場合はログを残して空にする（sessions の行の表示を止めない）。 */
async function readHostSafely(context: GrokCleanupContext): Promise<GrokHostData> {
    try {
        return await readGrokHost(context);
    } catch (error) {
        console.error(`Failed to read Grok sessions (${JSON.stringify(context.env)}):`, error);
        return { roots: [], sessions: new Map(), projects: [] };
    }
}

async function buildLayout(context: GrokCleanupContext): Promise<GrokLayout> {
    const { probe } = context;
    const book = new GrokPathBook(probe.os);
    const records = await readTrustRecordsSafely(context);
    for (const record of records) {
        if (isGrokAbsolutePath(probe.os, record.key)) book.addRecordKey(record.key);
    }
    const byKey = new Map<string, SessionRow>();
    addSessionDirs(probe.os, byKey, await readSessionDirs(probe), book);
    const host = await readHostSafely(context);
    const projects = addHostSessions(probe.os, byKey, host, book);
    await addDebugLogs(probe, byKey);
    const rows = [...byKey.values()];
    const scopes = await readMemoryScopes(probe);
    if (scopes.length > 0) {
        const mapped = await mapScopesByPromptContext(probe, rows, scopes);
        await mapScopesByHash(probe, rows, book, scopes, mapped);
    }
    return { records, rows, projects, hostRoots: host.roots, book, scopes };
}

// 1 回のスキャン・削除で共有する走査の結果。
const layouts = new WeakMap<GrokCleanupContext, Promise<GrokLayout>>();

/** 走査の結果を返す。同じコンテキストでは 1 度だけ走査する。 */
function loadLayout(context: GrokCleanupContext): Promise<GrokLayout> {
    let layout = layouts.get(context);
    if (!layout) {
        layout = buildLayout(context);
        layouts.set(context, layout);
    }
    return layout;
}

/** 行の表示に使う名前。パスを特定できない行は識別子をそのまま、付随データの行は場所を表示する。 */
function rowDisplayName(
    row: SessionRow,
    book: GrokPathBook
): Pick<CandidateSource, 'displayName' | 'pathUnknown' | 'pathUnknownLabelKey'> {
    if (row.key === LEFTOVER_ROW) {
        return { displayName: LEFTOVER_LOCATION, pathUnknown: true, pathUnknownLabelKey: LEFTOVER_LABEL_KEY };
    }
    return row.pathUnknown ? { pathUnknown: true } : { displayName: book.display(row.key) };
}

/** 行を走査して削除する。走査に失敗したら何も消さず、選択全体（'all' は候補キー）を消せなかったものとして返す。 */
async function removeResolved(
    context: GrokCleanupContext,
    key: string,
    names: 'all' | readonly string[],
    toRows: (layout: GrokLayout) => { name: string; targets: RemoveTarget[] }[]
): Promise<GrokRemoval> {
    let layout: GrokLayout;
    try {
        layout = await loadLayout(context);
    } catch (error) {
        console.error(`Failed to resolve Grok ${key} (${JSON.stringify(context.env)}):`, error);
        return { skipped: names === 'all' ? [key] : [...names], failedPaths: [] };
    }
    return removeRows(context, toRows(layout), names);
}

// ------------------------------------------------------------
// セッション
// ------------------------------------------------------------

/** エントリの大きさと件数の合計。 */
function sumOf(entries: readonly { size: number; fileCount: number }[]): { size: number; fileCount: number } {
    return {
        size: entries.reduce((sum, entry) => sum + entry.size, 0),
        fileCount: entries.reduce((sum, entry) => sum + entry.fileCount, 0),
    };
}

/** セッションの行。同じパスのセッションは保存先によらず 1 行で、許可のファイルの件数を添える。 */
function resolveGrokSessionRows(context: GrokCleanupContext): Promise<CandidateSource[]> {
    return resolveRows(context, 'sessions', async () => {
        const { rows, projects, book } = await loadLayout(context);
        return rows.map((row): CandidateSource => {
            const grants = row.dirs.reduce((sum, dir) => sum + dir.grantFiles.length, 0);
            const parts = [
                ...row.dirs,
                ...row.entries,
                ...projects.flatMap(({ entry, owners }) => {
                    const entries = owners.get(row.key);
                    return entries && owners.size === 1 ? [entry] : (entries ?? []);
                }),
            ];
            return {
                name: row.key,
                ...rowDisplayName(row, book),
                badges: grants > 0 ? [{ key: 'grants', count: grants }] : [],
                ...sumOf(parts),
                // データベースの行だけが残っているセッションには、ファイルの大きさが無い
                ...(parts.length === 0 ? { sizeUnknown: true } : {}),
            };
        });
    });
}

/**
 * 選ばれた行ごとの削除の対象。プロジェクトのフォルダーは、使っている行がすべて選ばれたときだけ丸ごと消し、
 * それ以外は選ばれた行のセッションだけのものを消す。
 */
function sessionTargets(
    { rows, projects }: GrokLayout,
    isChosen: (key: string) => boolean
): { name: string; targets: RemoveTarget[] }[] {
    const targets = new Map<string, RemoveTarget[]>(
        rows.map(row => [
            row.key,
            [
                ...row.dirs.map((dir): RemoveTarget => ({ path: dir.path, type: 'dir' })),
                ...row.entries.map(removeTargetOf),
            ],
        ])
    );
    for (const { entry, owners } of projects) {
        const chosen = [...owners.keys()].filter(isChosen);
        if (chosen.length === owners.size) {
            targets.get(chosen[0])?.push(removeTargetOf(entry));
            continue;
        }
        for (const key of chosen) targets.get(key)?.push(...(owners.get(key) ?? []).map(removeTargetOf));
    }
    return [...targets].map(([name, list]) => ({ name, targets: list }));
}

/**
 * 選ばれた行のセッションを、付随するものごと削除する。names='all' は sessions のディレクトリも削除する。
 * すべて消せた行のセッションだけ、データベースの行とワークスペースの一覧のパスも消す。
 */
async function removeGrokSessionRows(
    context: GrokCleanupContext,
    key: string,
    names: 'all' | readonly string[]
): Promise<GrokRemoval> {
    const { probe } = context;
    let layout: GrokLayout;
    try {
        layout = await loadLayout(context);
    } catch (error) {
        console.error(`Failed to resolve Grok ${key} (${JSON.stringify(context.env)}):`, error);
        return { skipped: names === 'all' ? [key] : [...names], failedPaths: [] };
    }
    const wanted = names === 'all' ? null : new Set(names);
    const isChosen = (name: string) => !wanted || wanted.has(name);
    const targets = sessionTargets(layout, isChosen);
    const removal = await removeRows(context, targets, names);
    if (!wanted) {
        const roots = await probe.listNested(await homePath(probe, SESSIONS_REL), 0);
        const left = await probe.removeReporting(
            roots.filter(root => root.type === 'dir').map(root => ({ path: root.path, type: 'dir' }))
        );
        if (left.flat().length > 0) removal.skipped.push(key);
        removal.failedPaths = [...new Set([...removal.failedPaths, ...left.flat()])];
    }

    const failed = new Set(removal.skipped);
    const isGone = (name: string) => isChosen(name) && !failed.has(name);
    const gone = layout.rows.filter(row => isGone(row.key));
    if (gone.length === 0) return removal;
    const goneKeys = new Set(gone.map(row => row.key));
    const kept = layout.rows.filter(row => !goneKeys.has(row.key));
    const keptKeys = new Set(kept.map(row => row.key));
    const keptIds = new Set(kept.flatMap(row => [...row.ids]));
    const failedRecords = await removeGrokHostRecords(context, layout.hostRoots, {
        ids: new Set(gone.flatMap(row => [...row.ids]).filter(id => !keptIds.has(id))),
        isGonePath: path => {
            const pathKey = grokPathKey(probe.os, path);
            return wanted ? goneKeys.has(pathKey) : !keptKeys.has(pathKey);
        },
    });
    if (failedRecords.length > 0) {
        removal.skipped.push(key);
        removal.failedPaths.push(...failedRecords);
    }
    return removal;
}

/**
 * セッションの候補に、行に含まれない sessions 直下のファイル（検索の索引など）の大きさと、データベースを扱えない環境の注記を加える。
 * sessions 直下のファイルは、候補全体を選んだときに消える。
 */
export async function completeGrokSessionCandidate(
    context: GrokCleanupContext,
    candidate: CleanupCandidate
): Promise<CleanupCandidate> {
    const { probe, store, env } = context;
    try {
        const root = await homePath(probe, SESSIONS_REL);
        const files = (await probe.listNested(root, 1)).filter(entry => entry.type === 'file');
        const names = new Set(files.map(entry => entry.rel));
        const loose = names.size > 0 ? await probe.list(root, name => names.has(name)) : [];
        const { size, fileCount } = sumOf(loose);
        const notice = sqliteFilesOnlyNotice(await store.availability());
        return {
            ...candidate,
            exists: candidate.exists || loose.length > 0,
            size: candidate.size + size,
            fileCount: candidate.fileCount + fileCount,
            ...(notice && (await hasGrokSessionDatabase(context)) ? notice : {}),
        };
    } catch (error) {
        console.error(`Failed to complete Grok sessions (${JSON.stringify(env)}):`, error);
        return candidate;
    }
}

// ------------------------------------------------------------
// プロジェクト記録
// ------------------------------------------------------------

/** キーの文字列を照合キーでまとめた行。パスの形でないキーは、キーの原文を「パス不明」として表示する。 */
function resolveGrokRecordRows(context: GrokCleanupContext): Promise<CandidateSource[]> {
    return resolveRows(context, 'project records', async () => {
        const { probe } = context;
        const { records, book } = await loadLayout(context);
        const groups = new Map<string, { raw: string; keys: number; trusted: number; untrusted: number }>();
        for (const record of records) {
            const key = grokPathKey(probe.os, record.key);
            if (key.length === 0) continue;
            const group = groups.get(key) ?? { raw: record.key, keys: 0, trusted: 0, untrusted: 0 };
            group.keys += 1;
            if (record.trusted === true) group.trusted += 1;
            if (record.trusted === false) group.untrusted += 1;
            groups.set(key, group);
        }
        return [...groups].map(([key, group]): CandidateSource => {
            const countOf = (count: number) => (group.keys > 1 ? { count } : {});
            const unset = group.keys - group.trusted - group.untrusted;
            const badges: CleanupChildBadge[] = [
                ...(group.trusted > 0 ? [{ key: 'trusted' as const, ...countOf(group.trusted) }] : []),
                ...(group.untrusted > 0 ? [{ key: 'untrusted' as const, ...countOf(group.untrusted) }] : []),
                ...(unset > 0 ? [{ key: 'trustUnset' as const, ...countOf(unset) }] : []),
                ...(group.keys > 1 ? [{ key: 'duplicateKeys' as const, count: group.keys }] : []),
            ];
            const isPath = isGrokAbsolutePath(probe.os, group.raw);
            return {
                name: key,
                displayName: isPath ? book.display(key) : group.raw,
                ...(isPath ? {} : { pathUnknown: true }),
                badges,
                size: 0,
                fileCount: 1,
                sizeUnknown: true,
            };
        });
    });
}

/**
 * 信頼の記録から、選ばれた行のキーのテーブルをまとめて削除する。ロックは取らない。
 * 一致するキーが無い名前は消せなかったものとして返す。削除できなかった場合は選択全体（'all' は候補キー）と、ファイルのパスを返す。
 */
async function removeGrokRecordRows(
    context: GrokCleanupContext,
    key: string,
    names: 'all' | readonly string[]
): Promise<GrokRemoval> {
    const { probe, fs } = context;
    const wanted = names === 'all' ? null : new Set(names);
    const matched = new Set<string>();
    try {
        await removeGrokTrustRecords(fs, recordKey => {
            const compareKey = grokPathKey(probe.os, recordKey);
            const hit = compareKey.length > 0 && (!wanted || wanted.has(compareKey));
            if (hit) matched.add(compareKey);
            return hit;
        });
        return { skipped: names === 'all' ? [] : names.filter(name => !matched.has(name)), failedPaths: [] };
    } catch (error) {
        console.error(`Failed to remove Grok trusted folders (${JSON.stringify(context.env)}): ${firstLine(error)}`);
        return {
            skipped: names === 'all' ? [key] : [...names],
            failedPaths: [await fs.displayPath(GROK_TRUSTED_FOLDERS_REL)],
        };
    }
}

// ------------------------------------------------------------
// プロジェクト別の許可
// ------------------------------------------------------------

/** 行の許可のファイルの名前（重複なし・並べ替え済み）。 */
function grantFileNames(row: SessionRow): string[] {
    return [...new Set(row.dirs.flatMap(dir => dir.grantFiles.map(file => file.name)))].sort();
}

/**
 * 許可のファイルがあるパスの行。下位フォルダに permission*.toml がある行は、削除の確認で一緒に消せるように添える
 * （上位の許可が無くなると、下位フォルダの旧形式のファイルが再び効く可能性がある）。
 */
function resolveGrokGrantRows(context: GrokCleanupContext): Promise<CandidateSource[]> {
    return resolveRows(context, 'project grants', async () => {
        const { probe } = context;
        const { rows, book } = await loadLayout(context);
        const withGrants = rows.filter(row => row.dirs.some(dir => dir.grantFiles.length > 0));
        return withGrants.map((row): CandidateSource => {
            const files = row.dirs.flatMap(dir => dir.grantFiles);
            const related = row.pathUnknown
                ? []
                : withGrants.filter(
                      other =>
                          !other.pathUnknown &&
                          isGrokSubpathKey(probe.os, row.key, other.key) &&
                          grantFileNames(other).some(name => PERMISSION_FILE.test(name))
                  );
            return {
                name: row.key,
                ...rowDisplayName(row, book),
                size: files.reduce((sum, file) => sum + file.size, 0),
                fileCount: files.length,
                relatedChildren: related.map(other => ({
                    name: other.key,
                    label: book.display(other.key),
                    files: grantFileNames(other),
                })),
            };
        });
    });
}

/** 選ばれたパスの許可のファイルだけを削除する。.lock、.cwd とセッションは残す。 */
function removeGrokGrantRows(
    context: GrokCleanupContext,
    key: string,
    names: 'all' | readonly string[]
): Promise<GrokRemoval> {
    return removeResolved(context, key, names, ({ rows }) =>
        rows.map(row => ({
            name: row.key,
            targets: row.dirs.flatMap(dir =>
                dir.grantFiles.map((file): RemoveTarget => ({ path: file.path, type: 'file' }))
            ),
        }))
    );
}

// ------------------------------------------------------------
// プロジェクトメモリ
// ------------------------------------------------------------

/** スコープごとの行。対応するパスを表示し、複数あれば確認に列挙する。対応が取れないものはスコープ名で表示する。 */
function resolveGrokMemoryRows(context: GrokCleanupContext): Promise<CandidateSource[]> {
    return resolveRows(context, 'project memory', async () => {
        const { scopes, book } = await loadLayout(context);
        return scopes.map((scope): CandidateSource => {
            const paths = [...scope.keys].map(key => book.display(key)).sort();
            return {
                name: scope.name,
                ...(paths.length > 0
                    ? { displayName: paths.join('\n') }
                    : { pathUnknown: true, pathUnknownLabelKey: MEMORY_PATH_UNKNOWN_LABEL_KEY }),
                ...(paths.length > 1 ? { sharedPaths: paths } : {}),
                size: scope.entries.reduce((sum, entry) => sum + entry.size, 0),
                fileCount: scope.entries.reduce((sum, entry) => sum + entry.fileCount, 0),
            };
        });
    });
}

/** 選ばれたスコープの memory-v2/workspaces/<name> と memory/<name> を丸ごと削除する。 */
function removeGrokMemoryRows(
    context: GrokCleanupContext,
    key: string,
    names: 'all' | readonly string[]
): Promise<GrokRemoval> {
    return removeResolved(context, key, names, ({ scopes }) =>
        scopes.map(scope => ({
            name: scope.name,
            targets: scope.entries.map((entry): RemoveTarget => ({ path: entry.path, type: 'dir' })),
        }))
    );
}

/** ワークスペースのパスごとの候補の行の解決と削除（候補キー → 処理）。 */
export const GROK_PROJECT_CLEANUPS: Record<string, GrokRowCleanup> = {
    [GROK_SESSIONS_CLEANUP_KEY]: { rows: resolveGrokSessionRows, remove: removeGrokSessionRows },
    [GROK_PROJECT_RECORDS_CLEANUP_KEY]: { rows: resolveGrokRecordRows, remove: removeGrokRecordRows },
    [GROK_PROJECT_GRANTS_CLEANUP_KEY]: { rows: resolveGrokGrantRows, remove: removeGrokGrantRows },
    [GROK_PROJECT_MEMORY_CLEANUP_KEY]: { rows: resolveGrokMemoryRows, remove: removeGrokMemoryRows },
};
