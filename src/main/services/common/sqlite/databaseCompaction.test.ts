import { existsSync, mkdtempSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DATABASE_COMPACTION_CLEANUP_KEY } from '../../../../shared/agents/databaseCompaction';
import type { AgentEnvironment } from '../../../../shared/agents/types';
import { compactSelectedDatabases, createDatabaseCompactionHandler, freeBytesOf } from './databaseCompaction';
import { NativeSqliteStore } from './nativeSqliteStore';

const ENV: AgentEnvironment = { kind: 'native' };
let dir: string;

/** 行を消して空き領域のできたデータベースを作る。 */
function createDatabase(name: string, rows: number): string {
    const path = join(dir, name);
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode=WAL; CREATE TABLE item(id INTEGER PRIMARY KEY, body TEXT)');
    const insert = db.prepare('INSERT INTO item(body) VALUES (?)');
    db.exec('BEGIN');
    for (let index = 0; index < rows; index++) insert.run('x'.repeat(4000));
    db.exec('COMMIT');
    db.exec('DELETE FROM item WHERE id > 1');
    db.close();
    return path;
}

function handlerFor(...names: string[]) {
    return createDatabaseCompactionHandler({
        store: () => new NativeSqliteStore(),
        databases: async () => names.map(name => ({ name, path: join(dir, name) })),
    });
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'adk-compaction-test-'));
});

afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
});

describe('createDatabaseCompactionHandler', () => {
    it('空き領域のあるデータベースだけを、回収できる大きさと一緒に並べる', async () => {
        createDatabase('large.db', 100);
        createDatabase('small.db', 1);
        const children = await handlerFor('large.db', 'small.db', 'missing.db').listChildren(ENV);
        expect(children.map(child => child.name)).toEqual(['large.db']);
        expect(children[0].size).toBeGreaterThan(300_000);
    });

    it('回収するとファイルが小さくなり、行は残り、一覧から外れる', async () => {
        const path = createDatabase('large.db', 100);
        const before = statSync(path).size;
        const handler = handlerFor('large.db');
        expect(await handler.remove(ENV, ['large.db'], [])).toEqual([]);
        expect(statSync(path).size).toBeLessThan(before / 10);
        expect(await handler.listChildren(ENV)).toEqual([]);
        const db = new DatabaseSync(path);
        expect(db.prepare('SELECT COUNT(*) AS count FROM item').get()?.count).toBe(1);
        db.close();
        expect(existsSync(`${path}-wal`)).toBe(false);
    });

    it('ほかの接続が読み取り中のデータベースは回収できなかったものとして返す', { timeout: 20_000 }, async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const path = createDatabase('large.db', 100);
        const reader = new DatabaseSync(path);
        reader.exec('BEGIN; SELECT COUNT(*) FROM item');
        const writer = new DatabaseSync(path);
        writer.exec("INSERT INTO item(body) VALUES ('new')");
        const failed = await handlerFor('large.db').remove(ENV, 'all', []);
        reader.exec('COMMIT');
        reader.close();
        writer.close();
        expect(failed).toEqual(['large.db']);
    });
});

describe('compactSelectedDatabases', () => {
    it('選択されていなければ何もしない', async () => {
        const path = createDatabase('large.db', 100);
        const before = statSync(path).size;
        await compactSelectedDatabases(handlerFor('large.db'), ENV, { dirs: ['log'], childSelections: {} });
        expect(statSync(path).size).toBe(before);
    });

    it('候補全体の選択ですべて回収する', async () => {
        const path = createDatabase('large.db', 100);
        const before = statSync(path).size;
        const selection = { dirs: [DATABASE_COMPACTION_CLEANUP_KEY], childSelections: {} };
        expect(await compactSelectedDatabases(handlerFor('large.db'), ENV, selection)).toEqual([]);
        expect(statSync(path).size).toBeLessThan(before);
    });
});

describe('freeBytesOf', () => {
    it('読めなかったデータベースは 0 にする', () => {
        expect(freeBytesOf(null)).toBe(0);
        expect(freeBytesOf([[{ free: 3, size: 4096 }]])).toBe(12_288);
    });
});
