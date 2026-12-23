import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { createCleanupProbe } from '../common/cleanup/CleanupProbe';
import { NativeSqliteStore } from '../common/sqlite/nativeSqliteStore';
import { listOpenCodeDatabases } from './openCodeDatabases';
import { OpenCodeLegacySessionCleanup } from './OpenCodeLegacySessionCleanup';
import { createTestHome, type TestHome } from './openCodeTestHome';

const ENV: AgentEnvironment = { kind: 'native' };
const LEGACY_SCHEMA = `
CREATE TABLE session (id TEXT PRIMARY KEY);
CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE);
CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT NOT NULL REFERENCES message(id) ON DELETE CASCADE);
INSERT INTO session VALUES ('ses_old1'), ('ses_old2');
INSERT INTO message VALUES ('msg_1', 'ses_old1');
INSERT INTO part VALUES ('prt_1', 'msg_1');
`;
let home: TestHome;

beforeEach(() => {
    home = createTestHome();
});

afterEach(() => {
    home.dispose();
});

describe('listOpenCodeDatabases', () => {
    it('データのフォルダーの OpenCode のデータベースだけを並べる', async () => {
        for (const name of ['opencode.db', 'opencode.db-wal', 'opencode-next.db', 'opencode-local.db', 'other.db']) {
            home.write(home.path(`.local/share/opencode/${name}`));
        }
        const databases = await listOpenCodeDatabases(createCleanupProbe(ENV, home.detector));
        expect(databases.map(database => database.name)).toEqual([
            'opencode-local.db',
            'opencode-next.db',
            'opencode.db',
        ]);
    });
});

describe('OpenCodeLegacySessionCleanup', () => {
    it('1.x のセッションの行だけを消し、OpenCode 2 のセッションを残す', async () => {
        home.exec(`${LEGACY_SCHEMA} CREATE TABLE session_v2 (id TEXT); INSERT INTO session_v2 VALUES ('ses_new')`);
        const cleanup = new OpenCodeLegacySessionCleanup(home.detector);
        const children = await cleanup.listChildren(ENV);
        expect(children.map(child => [child.name, child.badges])).toEqual([
            ['opencode.db', [{ key: 'sessions', count: 2 }]],
        ]);
        expect(await cleanup.remove(ENV, ['opencode.db', 'gone.db'])).toEqual(['gone.db']);
        for (const table of ['session', 'message', 'part']) {
            expect(home.values(`SELECT COUNT(*) FROM ${table}`)).toEqual([0]);
        }
        expect(home.values('SELECT id FROM session_v2')).toEqual(['ses_new']);
        expect(await cleanup.listChildren(ENV)).toEqual([]);
    });

    it('OpenCode 2 のセッションの表が無いデータベースと、表の無いデータベースには触れない', async () => {
        home.exec(LEGACY_SCHEMA);
        home.exec('CREATE TABLE session_v2 (id TEXT)', 'opencode-local.db');
        const cleanup = new OpenCodeLegacySessionCleanup(home.detector);
        expect(await cleanup.listChildren(ENV)).toEqual([]);
        expect(await cleanup.remove(ENV, 'all')).toEqual([]);
        expect(home.values('SELECT COUNT(*) FROM session')).toEqual([2]);
    });
});

describe('検索の索引を持つデータベースの空き領域の回収', () => {
    // OpenCode の索引の 2 つの形。索引の行は session_search_document の id で対応付く。
    const layouts = {
        compact: `
CREATE TABLE session_search_document (id INTEGER PRIMARY KEY, source_id TEXT NOT NULL UNIQUE, session_id TEXT NOT NULL);
CREATE VIRTUAL TABLE session_search USING fts5(title, content='', contentless_delete=1);`,
        text: `
CREATE TABLE session_search_document (id INTEGER PRIMARY KEY, source_id TEXT NOT NULL UNIQUE, session_id TEXT NOT NULL, title);
CREATE VIRTUAL TABLE session_search USING fts5(title, content='session_search_document', content_rowid='id');`,
    };

    for (const [layout, schema] of Object.entries(layouts)) {
        it(`行を消して詰め直した後も、検索の結果が変わらない（${layout}）`, async () => {
            home.exec(schema);
            const inserts: string[] = [];
            for (let id = 1; id <= 200; id++) {
                const title = `word${id} ${'filler '.repeat(50)}`;
                const columns =
                    layout === 'text' ? '(id, source_id, session_id, title)' : '(id, source_id, session_id)';
                const values = `${id}, 'src${id}', 'ses${id}'${layout === 'text' ? `, '${title}'` : ''}`;
                inserts.push(`INSERT INTO session_search_document ${columns} VALUES (${values})`);
                inserts.push(`INSERT INTO session_search (rowid, title) VALUES (${id}, '${title}')`);
            }
            const removeOdd =
                layout === 'text'
                    ? "INSERT INTO session_search (session_search, rowid, title) SELECT 'delete', id, title FROM session_search_document WHERE id % 2 = 1"
                    : 'DELETE FROM session_search WHERE rowid % 2 = 1';
            home.exec(
                `BEGIN; ${inserts.join(';')}; ${removeOdd}; DELETE FROM session_search_document WHERE id % 2 = 1; COMMIT`
            );
            const search = (word: string) =>
                home.values(
                    `SELECT d.source_id FROM session_search JOIN session_search_document AS d ON d.id = session_search.rowid WHERE session_search MATCH '${word}' ORDER BY d.id`
                );
            const before = [search('word10'), search('word11'), search('filler')];
            await new NativeSqliteStore().compact(home.path('.local/share/opencode/opencode.db'));
            expect([search('word10'), search('word11'), search('filler')]).toEqual(before);
            expect(before[0]).toEqual(['src10']);
            expect(before[2]).toHaveLength(100);
            expect(home.values('PRAGMA integrity_check')).toEqual(['ok']);
        });
    }
});
