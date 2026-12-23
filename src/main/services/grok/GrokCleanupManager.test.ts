import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { dirname, join } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DATABASE_COMPACTION_CLEANUP_KEY } from '../../../shared/agents/databaseCompaction';
import {
    CLEANUP_CANDIDATES,
    GROK_LEFTOVER_CLEANUP_KEYS,
    GROK_OLD_VERSION_CLEANUP_KEYS,
    GROK_SESSIONS_CLEANUP_KEY,
    GROK_TEMP_CLEANUP_KEYS,
} from '../../../shared/agents/grok/constants';
import type { AgentEnvironment, CleanupCandidate } from '../../../shared/agents/types';
import type { WslDetector } from '../common/wsl/WslDetector';
import { GrokCleanupManager } from './GrokCleanupManager';
import { grokProjectFolderName } from './grokHostFormat';
import { grokPathKey } from './grokProjectPaths';

const ENV: AgentEnvironment = { kind: 'native' };
const OS = process.platform === 'win32' ? 'win32' : process.platform === 'darwin' ? 'darwin' : 'linux';
const OLD_ID = '11111111-1111-4111-8111-111111111111';
const NEW_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_ID = '33333333-3333-4333-8333-333333333333';
const SANDBOX_ID = '44444444-4444-4444-8444-444444444444';
const GONE_ID = '55555555-5555-4555-8555-555555555555';
const PATHLESS_ID = '66666666-6666-4666-8666-666666666666';
const CURRENT_RUNTIME = 'a'.repeat(64);
const OLD_RUNTIME = 'b'.repeat(64);

let root: string;
let home: string;
let temp: string;
let grok: string;
let alpha: string;
let beta: string;
let manager: GrokCleanupManager;

/** ホームと一時フォルダを root の中へ向ける。向けられなければ、実際のホームに触らないように止める。 */
function useFakeHome(): void {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), 'adk-grok-cleanup-test-')));
    home = join(root, 'home');
    temp = join(root, 'temp');
    mkdirSync(home);
    mkdirSync(temp);
    vi.stubEnv('USERPROFILE', home);
    vi.stubEnv('HOME', home);
    vi.stubEnv('LOCALAPPDATA', join(home, 'AppData', 'Local'));
    vi.stubEnv('GROK_HOME', '');
    for (const name of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(name, temp);
    if (homedir() !== home || tmpdir() !== temp) throw new Error('The home directory could not be redirected');
}

/** ~/.grok からの相対パスにファイルを作る。minutesAgo を渡すと更新日時を過去にする。 */
function put(rel: string, content = 'x', minutesAgo = 0): void {
    putAt(join(grok, rel), content, minutesAgo);
}

function putAt(path: string, content = 'x', minutesAgo = 0): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    const at = new Date(Date.now() - minutesAgo * 60_000);
    utimesSync(path, at, at);
}

const has = (rel: string) => existsSync(join(grok, rel));

/** セッションのデータベースを作り、セッションごとのキーを入れる。 */
function putDataDb(host: string, configs: Record<string, string>, otherKeys: string[] = []): void {
    mkdirSync(join(grok, host), { recursive: true });
    const db = new DatabaseSync(join(grok, host, 'data.sqlite'));
    db.exec('PRAGMA journal_mode=WAL');
    for (const table of ['ItemTable', 'cursorDiskKV']) {
        db.exec(`CREATE TABLE ${table} (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)`);
    }
    const item = db.prepare('INSERT INTO ItemTable VALUES (?, ?)');
    const disk = db.prepare('INSERT INTO cursorDiskKV VALUES (?, ?)');
    for (const [id, path] of Object.entries(configs)) {
        item.run(`agentHostDaemon:execConfig:${id}`, Buffer.from(JSON.stringify({ workspacePaths: [path] })));
        item.run(`agentHostDaemon:sessionHost:${id}:123`, 'x');
        disk.run(`agentHostDaemon:requestedModel:${id}`, 'model');
    }
    for (const key of otherKeys) item.run(key, 'x');
    db.close();
}

function values(rel: string, sql: string): unknown[] {
    const db = new DatabaseSync(join(grok, rel), { readOnly: true });
    try {
        return db
            .prepare(sql)
            .all()
            .map(row => Object.values(row)[0]);
    } finally {
        db.close();
    }
}

/** 新しい保存先にセッションと付随データを作り、作ったファイルの相対パスを返す。 */
function putHostSession(id: string, path: string, host = 'agent-host'): string[] {
    const project = `${host}/projects/${grokProjectFolderName(OS, path)}`;
    put(`${host}/sessions/${id}/meta.json`, JSON.stringify({ sessionId: id, workspacePaths: [path] }));
    const rels = [
        `${host}/sessions/${id}/session.sqlite`,
        `${host}/last-heads/${id}.json`,
        `${host}/session-leases/${id}.lock`,
        `${host}/session-writers/${id}.lock`,
        `${host}/web-fetch/${id}/page.md`,
        `${project}/agent-transcripts/${id}/${id}.jsonl`,
        `${project}/agent-notes/${id}/note.md`,
        `${project}/execute-runs/${id}/out.txt`,
        `debug/${id}.txt`,
    ];
    for (const rel of rels) put(rel);
    return rels;
}

async function candidate(key: string): Promise<CleanupCandidate> {
    const found = (await manager.scan(ENV)).candidates.find(item => item.key === key);
    if (!found) throw new Error(`No candidate ${key}`);
    return found;
}

const childNames = async (key: string) => ((await candidate(key)).children ?? []).map(child => child.name).sort();
const keyOf = (path: string) => grokPathKey(OS, path);

beforeEach(() => {
    useFakeHome();
    grok = join(home, '.grok');
    alpha = join(root, 'work', 'alpha');
    beta = join(root, 'work', 'beta');
    manager = new GrokCleanupManager({} as WslDetector);
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
});

describe('セッションの行', () => {
    it('同じパスのセッションは、保存先によらず 1 行になる', async () => {
        put(`sessions/${encodeURIComponent(alpha)}/${OLD_ID}/summary.json`, '{}');
        putHostSession(NEW_ID, alpha);
        putHostSession(SANDBOX_ID, alpha, 'daemon/run/strict');
        putHostSession(OTHER_ID, beta);

        const { children } = await candidate(GROK_SESSIONS_CLEANUP_KEY);
        expect(children?.map(child => child.displayName).sort()).toEqual([alpha, beta].sort());
        expect(children?.every(child => !child.pathUnknown)).toBe(true);
    });

    it('1 行を消すと、そのパスのセッションの付随データと記録がすべて消え、別のパスのセッションは残る', async () => {
        put(`sessions/${encodeURIComponent(alpha)}/${OLD_ID}/summary.json`, '{}');
        put(`debug/${OLD_ID}.txt`);
        const alphaProject = `agent-host/projects/${grokProjectFolderName(OS, alpha)}`;
        const betaProject = `agent-host/projects/${grokProjectFolderName(OS, beta)}`;
        const gone = [...putHostSession(NEW_ID, alpha), ...putHostSession(SANDBOX_ID, alpha, 'daemon/run/strict')];
        const kept = putHostSession(OTHER_ID, beta);
        put(`${alphaProject}/terminals/1.txt`);
        put(`${betaProject}/terminals/1.txt`);
        put(`agent-host/deleted-sessions/${NEW_ID}`, '');
        putDataDb('agent-host', { [NEW_ID]: alpha, [OTHER_ID]: beta }, [
            `agentHostDaemon:subagentInvocation:${GONE_ID}:${NEW_ID}:tool`,
            'agentHostDaemon:settings',
            `unrelated:${NEW_ID}`,
        ]);
        const drafts = new DatabaseSync(join(grok, 'agent-host', 'grok-feedback-drafts.sqlite'));
        drafts.exec('CREATE TABLE feedback_drafts (session_id TEXT, draft_id TEXT)');
        drafts.exec(`INSERT INTO feedback_drafts VALUES ('${NEW_ID}', '1'), ('${OTHER_ID}', '1')`);
        drafts.close();
        const search = new DatabaseSync(join(grok, 'sessions', 'session_search.sqlite'));
        search.exec('CREATE TABLE session_docs (session_id TEXT PRIMARY KEY, cwd TEXT, content TEXT)');
        const insert = search.prepare('INSERT INTO session_docs VALUES (?, ?, ?)');
        insert.run(OLD_ID, alpha, 'prompt');
        insert.run(OTHER_ID, beta, 'prompt');
        search.close();
        put('agent-host/remote-control-workspaces.json', JSON.stringify([alpha, beta]));
        put('agent-host/remote-control-workspace-stable-paths.json', JSON.stringify({ [alpha]: alpha, [beta]: beta }));

        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: [keyOf(alpha)] },
        });

        expect(report.skipped).toBeUndefined();
        expect(report.failedPaths).toBeUndefined();
        expect(gone.filter(has)).toEqual([]);
        expect(has(alphaProject)).toBe(false);
        expect(has(`debug/${OLD_ID}.txt`)).toBe(false);
        expect(has(`agent-host/deleted-sessions/${NEW_ID}`)).toBe(false);
        expect(has(`sessions/${encodeURIComponent(alpha)}`)).toBe(false);
        expect(kept.filter(rel => !has(rel))).toEqual([]);
        expect(has(`${betaProject}/terminals/1.txt`)).toBe(true);
        expect(values('agent-host/data.sqlite', 'SELECT key FROM ItemTable ORDER BY key')).toEqual([
            `agentHostDaemon:execConfig:${OTHER_ID}`,
            `agentHostDaemon:sessionHost:${OTHER_ID}:123`,
            'agentHostDaemon:settings',
            `unrelated:${NEW_ID}`,
        ]);
        expect(values('agent-host/data.sqlite', 'SELECT key FROM cursorDiskKV')).toEqual([
            `agentHostDaemon:requestedModel:${OTHER_ID}`,
        ]);
        expect(values('agent-host/grok-feedback-drafts.sqlite', 'SELECT session_id FROM feedback_drafts')).toEqual([
            OTHER_ID,
        ]);
        expect(values('sessions/session_search.sqlite', 'SELECT session_id FROM session_docs')).toEqual([OTHER_ID]);
        const read = (name: string) => JSON.parse(readFileSync(join(grok, 'agent-host', name), 'utf8')) as unknown;
        expect(read('remote-control-workspaces.json')).toEqual([beta]);
        expect(read('remote-control-workspace-stable-paths.json')).toEqual({ [beta]: beta });
        expect(report.candidates.find(item => item.key === GROK_SESSIONS_CLEANUP_KEY)?.children).toHaveLength(1);
    });

    it('同じフォルダー名になる別のパスのセッションがあるうちは、共有する端末の出力を残す', async () => {
        const dashed = join(root, 'work', 'a-b');
        const nested = join(root, 'work', 'a', 'b');
        const project = `agent-host/projects/${grokProjectFolderName(OS, dashed)}`;
        expect(grokProjectFolderName(OS, nested)).toBe(grokProjectFolderName(OS, dashed));
        putHostSession(NEW_ID, dashed);
        putHostSession(OTHER_ID, nested);
        put(`${project}/terminals/1.txt`);

        const remove = (path: string) =>
            manager.deleteSelected(ENV, {
                dirs: [],
                childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: [keyOf(path)] },
            });
        await remove(dashed);
        expect(has(`${project}/agent-transcripts/${NEW_ID}`)).toBe(false);
        expect(has(`${project}/agent-transcripts/${OTHER_ID}`)).toBe(true);
        expect(has(`${project}/terminals/1.txt`)).toBe(true);
        await remove(nested);
        expect(has(project)).toBe(false);
    });

    it('本体の無いセッションの付随データを、分かればパスの行に、分からなければ 1 行にまとめて消せる', async () => {
        put(`agent-host/session-writers/${GONE_ID}.lock`);
        put(`agent-host/deleted-sessions/${OLD_ID}`, '');
        put('agent-host/projects/lost-folder/terminals/1.txt');
        putDataDb('agent-host', { [NEW_ID]: alpha });

        const { children } = await candidate(GROK_SESSIONS_CLEANUP_KEY);
        expect(children?.map(child => child.pathUnknownLabelKey ?? child.displayName).sort()).toEqual(
            [alpha, 'grok.cleanup.sessionLeftovers'].sort()
        );
        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: children?.map(child => child.name) ?? [] },
        });
        expect(report.skipped).toBeUndefined();
        expect(has(`agent-host/session-writers/${GONE_ID}.lock`)).toBe(false);
        expect(has(`agent-host/deleted-sessions/${OLD_ID}`)).toBe(false);
        expect(has('agent-host/projects/lost-folder')).toBe(false);
        expect(values('agent-host/data.sqlite', 'SELECT key FROM ItemTable')).toEqual([]);
        expect(await childNames(GROK_SESSIONS_CLEANUP_KEY)).toEqual([]);
    });

    it('パスの記録が無い付随データは、入っているフォルダーの名前が一致するパスの行にする', async () => {
        const project = `agent-host/projects/${grokProjectFolderName(OS, alpha)}`;
        putHostSession(NEW_ID, alpha);
        put(`${project}/agent-transcripts/${GONE_ID}/${GONE_ID}.jsonl`);
        put(`agent-host/last-heads/${GONE_ID}.json`);
        expect(await childNames(GROK_SESSIONS_CLEANUP_KEY)).toEqual([keyOf(alpha)]);
        await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: [keyOf(alpha)] },
        });
        expect(has(`agent-host/last-heads/${GONE_ID}.json`)).toBe(false);
        expect(await childNames(GROK_SESSIONS_CLEANUP_KEY)).toEqual([]);
    });

    it('本体のあるセッションは、フォルダーの名前が一致してもパスの記録が無ければ別の行にし、別の行を消しても残す', async () => {
        const project = `agent-host/projects/${grokProjectFolderName(OS, alpha)}`;
        putHostSession(NEW_ID, alpha);
        put(`agent-host/sessions/${PATHLESS_ID}/session.sqlite`);
        put(`${project}/agent-transcripts/${PATHLESS_ID}/log.jsonl`);
        expect(await childNames(GROK_SESSIONS_CLEANUP_KEY)).toEqual([keyOf(alpha), PATHLESS_ID].sort());
        await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: [keyOf(alpha)] },
        });
        expect(has(`agent-host/sessions/${PATHLESS_ID}/session.sqlite`)).toBe(true);
        expect(has(`${project}/agent-transcripts/${PATHLESS_ID}/log.jsonl`)).toBe(true);
        expect(has(`${project}/agent-transcripts/${NEW_ID}`)).toBe(false);
    });

    it('データベースを更新できないときは、ファイルを消したうえでデータベースのパスを報告する', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const files = putHostSession(NEW_ID, alpha);
        put('agent-host/data.sqlite', 'not a database'.repeat(100));
        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: [keyOf(alpha)] },
        });
        expect(files.filter(has)).toEqual([]);
        expect(report.failedPaths).toEqual([join(grok, 'agent-host', 'data.sqlite')]);
        expect(report.skipped).toEqual([GROK_SESSIONS_CLEANUP_KEY]);
    });

    it('パスの記録が無いセッションは、パス不明の行にする', async () => {
        put(`agent-host/sessions/${PATHLESS_ID}/meta.json`, JSON.stringify({ workspacePaths: [] }));
        put(`agent-host/projects/unrooted-${PATHLESS_ID}/agent-transcripts/${PATHLESS_ID}/log.jsonl`);
        const { children } = await candidate(GROK_SESSIONS_CLEANUP_KEY);
        expect(children).toHaveLength(1);
        expect(children?.[0]).toMatchObject({ name: PATHLESS_ID, pathUnknown: true, fileCount: 2 });
        await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: [PATHLESS_ID] },
        });
        expect(has(`agent-host/projects/unrooted-${PATHLESS_ID}`)).toBe(false);
        expect(has(`agent-host/sessions/${PATHLESS_ID}`)).toBe(false);
    });

    it('候補全体を選ぶと新旧のセッションがすべて消え、設定とセッション以外の記録は残る', async () => {
        put('config.toml', 'x = 1');
        put(`sessions/${encodeURIComponent(alpha)}/${OLD_ID}/summary.json`, '{}');
        put('sessions/session_search.sqlite', '');
        const files = putHostSession(NEW_ID, beta);
        putDataDb('agent-host', { [NEW_ID]: beta }, ['agentHostDaemon:settings']);
        put('agent-host/remote-control-workspaces.json', JSON.stringify([alpha, beta, join(root, 'elsewhere')]));

        const report = await manager.deleteSelected(ENV, { dirs: [GROK_SESSIONS_CLEANUP_KEY], childSelections: {} });
        expect(report.skipped).toBeUndefined();
        expect(files.filter(has)).toEqual([]);
        expect(has('sessions')).toBe(false);
        expect(has('config.toml')).toBe(true);
        expect(values('agent-host/data.sqlite', 'SELECT key FROM ItemTable')).toEqual(['agentHostDaemon:settings']);
        expect(readFileSync(join(grok, 'agent-host', 'remote-control-workspaces.json'), 'utf8')).toBe('[]');
    });

    it('表の形が違うデータベースと、新しい保存先が無い環境でも、セッションを消せる', async () => {
        put(`sessions/${encodeURIComponent(alpha)}/${OLD_ID}/summary.json`, '{}');
        const search = new DatabaseSync(join(grok, 'sessions', 'session_search.sqlite'));
        search.exec('CREATE TABLE other (id TEXT)');
        search.close();
        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { [GROK_SESSIONS_CLEANUP_KEY]: [keyOf(alpha)] },
        });
        expect(report.skipped).toBeUndefined();
        expect(has(`sessions/${encodeURIComponent(alpha)}`)).toBe(false);
        expect(has('sessions/session_search.sqlite')).toBe(true);
    });
});

describe('旧バージョン', () => {
    it('退避された実行ファイルは grok 以外の名前も対象にし、起動に使うファイルは残す', async () => {
        const moved = ['agent.exe.old', 'grove.exe.old.12-3.old', 'grok.exe.stale', 'agent-host.exe.old.stale-1'];
        for (const name of [...moved, 'grok-0.2.93', 'grok-0.2.100', 'grok.exe', 'grove.exe', 'agent-host.version']) {
            put(`bin/${name}`);
        }
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.BIN)).toEqual([...moved, 'grok-0.2.93'].sort());
        await manager.deleteSelected(ENV, { dirs: [GROK_OLD_VERSION_CLEANUP_KEYS.BIN], childSelections: {} });
        expect(['grok-0.2.100', 'grok.exe', 'grove.exe', 'agent-host.version'].every(name => has(`bin/${name}`))).toBe(
            true
        );
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.BIN)).toEqual([]);
    });

    it('実行環境は、現行の実行ファイルに埋め込まれたものと付随物を残す', async () => {
        put('bin/grok.exe', `....${CURRENT_RUNTIME}....`);
        put(`runtime/${CURRENT_RUNTIME}/node/node`, 'x', 1);
        put(`runtime/.lock-${CURRENT_RUNTIME}`, '', 1);
        put(`runtime/${OLD_RUNTIME}/node/node`, 'x', 60);
        put(`runtime/.lock-${OLD_RUNTIME}`, '', 60);
        put(`runtime/.host-${OLD_RUNTIME}@linux@host@@1`, '', 60);
        for (const rel of [`runtime/${OLD_RUNTIME}`, `runtime/${OLD_RUNTIME}/node`]) {
            const at = new Date(Date.now() - 3_600_000);
            utimesSync(join(grok, rel), at, at);
        }
        put('runtime/.staging-1/node');
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.RUNTIME)).toEqual(['.staging-1', OLD_RUNTIME]);
        await manager.deleteSelected(ENV, { dirs: [GROK_OLD_VERSION_CLEANUP_KEYS.RUNTIME], childSelections: {} });
        expect(has(`runtime/${CURRENT_RUNTIME}/node/node`)).toBe(true);
        expect(has(`runtime/.lock-${CURRENT_RUNTIME}`)).toBe(true);
        expect(has(`runtime/${OLD_RUNTIME}`)).toBe(false);
        expect(has(`runtime/.host-${OLD_RUNTIME}@linux@host@@1`)).toBe(false);
    });

    it('現行の実行環境を見分けられないときは、旧バージョンを対象にしない', async () => {
        put('bin/grok.exe', 'no id');
        put(`runtime/${CURRENT_RUNTIME}/node`);
        put(`runtime/${OLD_RUNTIME}/node`);
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.RUNTIME)).toEqual([]);
        rmSync(join(grok, 'bin'), { recursive: true });
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.RUNTIME)).toEqual([]);
    });

    it.runIf(OS === 'win32')('Windows では、ダウンロードした実行ファイルを現行版の分も対象にする', async () => {
        put('bin/grok.exe');
        put('downloads/agent-host-2.0.25-windows-x86_64.exe');
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.DOWNLOADS)).toEqual([
            'agent-host-2.0.25-windows-x86_64.exe',
        ]);
    });

    it.runIf(OS === 'win32')('Git は番号と日時の両方が最も新しいものを残し、食い違うときは対象にしない', async () => {
        const git = join(home, 'AppData', 'Local', 'grok', 'git');
        const age = (name: string, minutes: number) => {
            putAt(join(git, name, 'git.exe'), 'x', minutes);
            const at = new Date(Date.now() - minutes * 60_000);
            utimesSync(join(git, name), at, at);
        };
        age('2.55.0.windows.5', 1);
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.GIT)).toEqual([]);
        age('2.9.0.windows.1', 60);
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.GIT)).toEqual(['2.9.0.windows.1']);
        age('2.55.0.windows.5', 120);
        expect(await childNames(GROK_OLD_VERSION_CLEANUP_KEYS.GIT)).toEqual([]);
    });
});

describe('残ったファイル', () => {
    it('サービスのログ、ロック、作業用のもの、旧保存先、壊れた索引、サンドボックスの目印を、名前で見分けて消す', async () => {
        const targets = [
            'agent-host/daemon-logs/daemon-1-a.log',
            'daemon/run/strict/daemon-logs/daemon-2-b.log',
            'agent-host/daemon-exits/daemon-1.json',
            'agent-host/daemon-1.sock.lock',
            'agent-host/repl/a.js',
            'agent-host/remote-control.lock',
            'agent-host/models_cache.json',
            'agent-host/models_cache.json.lock',
            'agent-host/statsig-bootstrap.json',
            'daemon/run/strict/daemon-cwd/a.txt',
            'process-records/host/1.json',
            'sessions/session_search.sqlite.corrupt.1700000000',
            'sessions/session_search.sqlite.corrupt.1700000000-wal',
            'agent-host/blobs.sqlite',
            'agent-host/blobs.sqlite-wal',
            'sandbox-blocked.123',
        ];
        const kept = [
            'agent-host/remote-control-workspaces.json',
            'daemon/run/strict/settings.json',
            'sessions/session_search.sqlite',
            'sandbox-blocked',
            'auth.json',
        ];
        for (const rel of [...targets, ...kept]) put(rel);
        expect(await childNames(GROK_LEFTOVER_CLEANUP_KEYS.SERVICE_FILES)).toEqual([
            'agent-host/models_cache.json',
            'agent-host/models_cache.json.lock',
            'agent-host/remote-control.lock',
            'agent-host/repl',
            'agent-host/statsig-bootstrap.json',
            'daemon/run/strict/daemon-cwd',
            'process-records',
        ]);
        expect(await childNames(GROK_LEFTOVER_CLEANUP_KEYS.LEGACY_BLOBS)).toEqual(['agent-host/blobs.sqlite']);
        const report = await manager.deleteSelected(ENV, {
            dirs: Object.values(GROK_LEFTOVER_CLEANUP_KEYS),
            childSelections: {},
        });
        expect(report.skipped).toBeUndefined();
        expect(targets.filter(has)).toEqual([]);
        expect(kept.filter(rel => !has(rel))).toEqual([]);
    });

    it('一時フォルダは、Grok の名前の形のものだけを対象にする', async () => {
        const id = '01234567-89ab-4cde-8f01-23456789abcd';
        const names: Record<string, string[]> = {
            [GROK_TEMP_CLEANUP_KEYS.GOAL_SCRATCH]: ['grok-goal-0123456789ab'],
            [GROK_TEMP_CLEANUP_KEYS.SNAPSHOT_INDEX]: [
                'grok-snapshot-index-1-1700000000000000000-1',
                'grok-snapshot-index-1-1700000000000000000-1.lock',
            ],
            [GROK_TEMP_CLEANUP_KEYS.VIDEO_FRAMES]: ['grok-video-1-1700000000000000000'],
            [GROK_TEMP_CLEANUP_KEYS.EDITOR_FILES]: [`grok-prompt-${id}.md`, `grok-transcript-${id}.ansi`],
            [GROK_TEMP_CLEANUP_KEYS.EDIT_FILES]: ['grok-edit-1-2.txt'],
            [GROK_TEMP_CLEANUP_KEYS.GIT_WORK]: ['grok-git-1'],
            [GROK_TEMP_CLEANUP_KEYS.WORKSPACES]: ['grok-thin-1-2', 'grok-workspace-ephemeral-1'],
            [GROK_TEMP_CLEANUP_KEYS.SEARCH_FILES]: ['grok-cursor-rg-1'],
        };
        const kept = ['grok-notes.txt', 'cursor-bash-state-a', 'cursor-hooks-a', 'cursorignore-utf8-a'];
        for (const name of [...Object.values(names).flat(), ...kept]) putAt(join(temp, name));
        for (const [key, expected] of Object.entries(names)) expect(await childNames(key)).toEqual(expected);
        await manager.deleteSelected(ENV, { dirs: Object.keys(names), childSelections: {} });
        expect(
            Object.values(names)
                .flat()
                .filter(name => existsSync(join(temp, name)))
        ).toEqual([]);
        expect(kept.filter(name => !existsSync(join(temp, name)))).toEqual([]);
    });
});

describe('候補の一覧', () => {
    it('セッションを消して増えた空き領域を、同じ操作で回収する', async () => {
        putDataDb('agent-host', { [NEW_ID]: alpha });
        const db = new DatabaseSync(join(grok, 'agent-host', 'data.sqlite'));
        db.prepare('INSERT INTO ItemTable VALUES (?, ?)').run(
            `agentHostDaemon:announcedSkills:${NEW_ID}`,
            'x'.repeat(400_000)
        );
        db.close();
        expect(await childNames(DATABASE_COMPACTION_CLEANUP_KEY)).toEqual([]);
        await manager.deleteSelected(ENV, {
            dirs: [GROK_SESSIONS_CLEANUP_KEY, DATABASE_COMPACTION_CLEANUP_KEY],
            childSelections: {},
        });
        expect(values('agent-host/data.sqlite', 'SELECT freelist_count FROM pragma_freelist_count')).toEqual([0]);
        expect(readFileSync(join(grok, 'agent-host', 'data.sqlite')).length).toBeLessThan(100_000);
    });

    it('すべての候補を定義の順に、初期状態で選ばずに場所と一緒に並べる', async () => {
        const { candidates } = await manager.scan(ENV);
        expect(candidates.map(item => item.key)).toEqual(CLEANUP_CANDIDATES.map(spec => spec.key));
        expect(candidates.every(item => !item.defaultChecked && !!item.location)).toBe(true);
    });
});
