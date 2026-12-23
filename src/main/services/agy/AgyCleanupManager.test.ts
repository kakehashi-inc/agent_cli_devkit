import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { dirname, join } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { BinaryWriter, WireType } from '@bufbuild/protobuf/wire';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentEnvironment, CleanupCandidate } from '../../../shared/agents/types';
import type { WslDetector } from '../common/wsl/WslDetector';
import { AgyCleanupManager } from './AgyCleanupManager';

const ENV: AgentEnvironment = { kind: 'native' };
const TOP = '11111111-1111-4111-8111-111111111111';
const CHILD = '22222222-2222-4222-8222-222222222222';
const GRANDCHILD = '33333333-3333-4333-8333-333333333333';
const OTHER = '44444444-4444-4444-8444-444444444444';
const GONE = '55555555-5555-4555-8555-555555555555';

let root: string;
let home: string;
let temp: string;
let data: string;
let manager: AgyCleanupManager;

/** ホームと一時フォルダを root の中へ向ける。向けられなければ、実際のホームに触らないように止める。 */
function useFakeHome(): void {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), 'adk-agy-cleanup-test-')));
    home = join(root, 'home');
    temp = join(root, 'temp');
    mkdirSync(home);
    mkdirSync(temp);
    vi.stubEnv('USERPROFILE', home);
    vi.stubEnv('HOME', home);
    vi.stubEnv('LOCALAPPDATA', join(home, 'AppData', 'Local'));
    for (const name of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(name, temp);
    if (homedir() !== home || tmpdir() !== temp) throw new Error('The home directory could not be redirected');
}

function put(rel: string, content: string | Uint8Array = 'x'): void {
    const path = join(data, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
}

const has = (rel: string) => existsSync(join(data, rel));

/** 会話のデータベースを作る。 */
function putConversation(id: string, parent: string | null, topId: string, workspace: string): void {
    mkdirSync(join(data, 'conversations'), { recursive: true });
    const writer = new BinaryWriter();
    if (parent) writer.tag(5, WireType.LengthDelimited).string(parent);
    writer.tag(6, WireType.LengthDelimited).string(topId);
    writer.tag(7, WireType.LengthDelimited).string(workspace);
    const db = new DatabaseSync(join(data, 'conversations', `${id}.db`));
    db.exec('CREATE TABLE trajectory_metadata_blob (id TEXT PRIMARY KEY, data BLOB)');
    db.prepare(`INSERT INTO trajectory_metadata_blob VALUES ('main', ?)`).run(writer.finish());
    db.close();
}

/** 会話に付随するデータを、すべての置き場所に作る。 */
function putCompanions(id: string): string[] {
    const rels = [
        `brain/${id}/transcript.jsonl`,
        `annotations/${id}.pbtxt`,
        `chapter_titles/${id}.pb`,
        `voice_chats/${id}.json`,
        `voice_chats/${id}.meta`,
        `browser_recordings/${id}/clip.mp4`,
        `conversations_precompact/${id}.db`,
        `conversations_precompact/${id}.db-wal`,
        `presence/${id}.lock`,
        `scratch/teamwork_tmp/${id}/note.md`,
    ];
    rels.forEach(rel => put(rel));
    return rels;
}

/** 会話要約のデータベースを作る。 */
function putSummaries(ids: readonly string[]): void {
    const db = new DatabaseSync(join(data, 'conversation_summaries.db'));
    db.exec(`CREATE TABLE conversation_summaries (conversation_id TEXT PRIMARY KEY, title TEXT);
        CREATE TABLE conversation_parents (conversation_id TEXT PRIMARY KEY, parent_id TEXT NOT NULL) WITHOUT ROWID;
        CREATE VIRTUAL TABLE conversations_fts USING fts5(conversation_id UNINDEXED, body)`);
    for (const id of ids) {
        db.prepare('INSERT INTO conversation_summaries VALUES (?, ?)').run(id, 'title');
        db.prepare('INSERT INTO conversation_parents VALUES (?, ?)').run(id, TOP);
        db.prepare('INSERT INTO conversations_fts VALUES (?, ?)').run(id, 'body');
    }
    db.close();
}

/** 会話要約のデータベースの各テーブルに残る会話 ID。 */
function summaryIds(): string[][] {
    const db = new DatabaseSync(join(data, 'conversation_summaries.db'), { readOnly: true });
    const tables = ['conversation_summaries', 'conversation_parents', 'conversations_fts'];
    const ids = tables.map(table =>
        db
            .prepare(`SELECT conversation_id AS id FROM ${table} ORDER BY 1`)
            .all()
            .map(row => String(row.id))
    );
    db.close();
    return ids;
}

async function candidate(key: string): Promise<CleanupCandidate> {
    const { candidates } = await manager.scan(ENV);
    return candidates.find(item => item.key === key) as CleanupCandidate;
}

const childNames = async (key: string) => ((await candidate(key)).children ?? []).map(child => child.name).sort();

beforeEach(() => {
    useFakeHome();
    data = join(home, '.gemini', 'antigravity-cli');
    mkdirSync(data, { recursive: true });
    manager = new AgyCleanupManager({} as WslDetector);
});

afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
});

describe('会話の削除', () => {
    let deleted: string[];
    let kept: string[];

    beforeEach(() => {
        putConversation(TOP, null, TOP, 'file:///c%3A/work/one');
        putConversation(CHILD, TOP, TOP, 'file:///c%3A/work/one');
        putConversation(GRANDCHILD, CHILD, TOP, 'file:///c%3A/work/one');
        putConversation(OTHER, null, OTHER, 'file:///c%3A/work/two');
        deleted = [TOP, CHILD, GRANDCHILD].flatMap(putCompanions);
        kept = putCompanions(OTHER);
        putSummaries([TOP, CHILD, GRANDCHILD, OTHER]);
    });

    const expectOnlyOtherLeft = () => {
        expect(readdirSync(join(data, 'conversations'))).toEqual([`${OTHER}.db`]);
        expect(deleted.filter(has)).toEqual([]);
        expect(kept.filter(rel => !has(rel))).toEqual([]);
        expect(summaryIds()).toEqual([[OTHER], [OTHER], [OTHER]]);
    };

    it('会話を選ぶと、サブエージェントの会話と付随データと要約の行も消える', async () => {
        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { conversations: [`${TOP}.db`] },
        });
        expect([report.skipped, report.failedPaths]).toEqual([undefined, undefined]);
        expectOnlyOtherLeft();
    });

    it('プロジェクトを選んでも同じ範囲が消える', async () => {
        const project = (await candidate('projects')).children?.find(child => /one$/.test(child.displayName ?? ''));
        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { projects: [project?.name ?? ''] },
        });
        expect([report.skipped, report.failedPaths]).toEqual([undefined, undefined]);
        expectOnlyOtherLeft();
    });

    it('サブエージェントの会話だけを選ぶと、親の会話は残る', async () => {
        await manager.deleteSelected(ENV, { dirs: [], childSelections: { conversations: [`${CHILD}.db`] } });
        expect(readdirSync(join(data, 'conversations')).sort()).toEqual([`${TOP}.db`, `${OTHER}.db`]);
        expect(has(`presence/${TOP}.lock`)).toBe(true);
    });
});

describe('会話の無い付随データ', () => {
    it('会話のあるものを除いて一覧し、選んだ行だけを消す', async () => {
        putConversation(OTHER, null, OTHER, 'file:///c%3A/work/two');
        putCompanions(OTHER);
        putCompanions(GONE);
        expect(await childNames('presence')).toEqual([`${GONE}.lock`]);
        expect(await childNames('voice-chats')).toEqual([`${GONE}.json`, `${GONE}.meta`]);
        expect(await childNames('conversations-precompact')).toEqual([`${GONE}.db`, `${GONE}.db-wal`]);

        await manager.deleteSelected(ENV, { dirs: ['presence', 'conversations-precompact'], childSelections: {} });
        expect(readdirSync(join(data, 'presence'))).toEqual([`${OTHER}.lock`]);
        expect(readdirSync(join(data, 'conversations_precompact')).sort()).toEqual([`${OTHER}.db`, `${OTHER}.db-wal`]);
        expect(has(`voice_chats/${GONE}.meta`)).toBe(true);
    });
});

describe('会話要約のデータベース', () => {
    it('本体と付随するファイルを 1 つの行にまとめて消す', async () => {
        for (const suffix of ['', '-wal', '-shm']) put(`conversation_summaries.db${suffix}`, 'abc');
        put('conversation_summaries.db.bak');
        const found = await candidate('conversation-summaries');
        expect([found.exists, found.size, found.fileCount, found.children?.length]).toEqual([true, 9, 3, 1]);

        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { 'conversation-summaries': ['conversation_summaries.db'] },
        });
        expect(report.skipped).toBeUndefined();
        expect(readdirSync(data)).toEqual(['conversation_summaries.db.bak']);
    });

    // 開いているファイルを消せないのは Windows だけ。
    it.runIf(process.platform === 'win32')('本体を消せないときは、付随するファイルも残す', async () => {
        const db = new DatabaseSync(join(data, 'conversation_summaries.db'));
        db.exec('PRAGMA journal_mode=WAL; CREATE TABLE item (body TEXT)');
        const report = await manager.deleteSelected(ENV, { dirs: ['conversation-summaries'], childSelections: {} });
        expect(report.skipped).toEqual(['conversation_summaries.db']);
        expect(report.failedPaths).toEqual([join(data, 'conversation_summaries.db')]);
        expect(readdirSync(data).sort()).toEqual([
            'conversation_summaries.db',
            'conversation_summaries.db-shm',
            'conversation_summaries.db-wal',
        ]);
        db.close();
    });

    it('空き領域の回収の対象になる', async () => {
        const db = new DatabaseSync(join(data, 'conversation_summaries.db'));
        db.exec('CREATE TABLE item (body TEXT)');
        const insert = db.prepare('INSERT INTO item VALUES (?)');
        for (let index = 0; index < 100; index++) insert.run('x'.repeat(4000));
        db.exec('DELETE FROM item');
        db.close();
        expect(await childNames('database-free-space')).toEqual(['conversation_summaries.db']);
        await manager.deleteSelected(ENV, { dirs: ['database-free-space'], childSelections: {} });
        expect(await childNames('database-free-space')).toEqual([]);
    });
});

describe('独立した項目', () => {
    it('暗黙の操作記録、サイドカーのデータ、一時ファイルを消し、無関係なものは残す', async () => {
        put(`implicit/${GONE}.pb`);
        put('sidecar_data/example/data/state.json');
        mkdirSync(join(temp, 'antigravity-cli-ro-123'));
        writeFileSync(join(temp, 'antigravity-cli-ro-123', 'file'), 'x');
        writeFileSync(join(temp, 'antigravity-notes.txt'), 'x');
        expect(await childNames('implicit')).toEqual([`${GONE}.pb`]);
        expect(await childNames('sidecar-data')).toEqual(['example']);
        expect(await childNames('temp-files')).toEqual(['antigravity-cli-ro-123']);

        const report = await manager.deleteSelected(ENV, {
            dirs: ['implicit', 'sidecar-data', 'temp-files'],
            childSelections: {},
        });
        expect(report.skipped).toBeUndefined();
        expect([has('implicit'), has('sidecar_data')]).toEqual([false, false]);
        expect(readdirSync(temp)).toEqual(['antigravity-notes.txt']);
    });

    it('更新のロックと、退避された旧バージョンの実行ファイルを消し、現行の実行ファイルを残す', async () => {
        const windows = process.platform === 'win32';
        const bin = windows ? join(home, 'AppData', 'Local', 'agy', 'bin') : join(home, '.local', 'bin');
        const current = windows ? 'agy.exe' : 'agy';
        const old = `${current}.${Date.now()}000000.old`;
        const notBinary = `${current}.1700000000000000000.old`;
        const binary = windows ? Buffer.from('MZ') : Buffer.from([0x7f, 0x45, 0x4c, 0x46]);
        mkdirSync(bin, { recursive: true });
        writeFileSync(join(bin, old), binary);
        writeFileSync(join(bin, notBinary), 'text');
        put('updater/update.lock');
        // 現行の実行ファイルが無ければ、旧バージョンを対象にしない
        expect(await childNames('old-binaries')).toEqual([]);
        writeFileSync(join(bin, current), binary);
        expect(await childNames('old-binaries')).toEqual([old]);

        const report = await manager.deleteSelected(ENV, {
            dirs: ['update-lock', 'old-binaries'],
            childSelections: {},
        });
        expect(report.skipped).toBeUndefined();
        expect(has('updater/update.lock')).toBe(false);
        expect(readdirSync(bin).sort()).toEqual([current, notBinary].sort());
    });

    it('すべての項目が初期状態で選ばれず、場所を持つ', async () => {
        const { candidates } = await manager.scan(ENV);
        expect(candidates.filter(item => item.defaultChecked || !item.location)).toEqual([]);
    });
});
