import { existsSync } from 'fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { OpenCodeProjectCleanup } from './OpenCodeProjectCleanup';
import { createCurrentDatabase, createTestHome, type TestHome } from './openCodeTestHome';

const ENV: AgentEnvironment = { kind: 'native' };
const DATA = '.local/share/opencode';
const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const HASHES = { own: 'a'.repeat(64), shared: 'b'.repeat(64), other: 'c'.repeat(64), label: 'd'.repeat(64) };
let home: TestHome;

/** 名前で選んで消し、消せなかった名前と残ったパスを返す。 */
async function remove(displayName: string) {
    const cleanup = new OpenCodeProjectCleanup(home.detector);
    const child = (await cleanup.listChildren(ENV)).find(item => item.displayName === displayName);
    if (!child) throw new Error(`Not listed: ${displayName}`);
    const failedPaths: string[] = [];
    return { failed: await cleanup.remove(ENV, [child.name], [], failedPaths), failedPaths, name: child.name };
}

const displayOf = (path: string) => (process.platform === 'win32' ? `D:\\w\\${path}` : `/w/${path}`);
const dirOf = (path: string) => (process.platform === 'win32' ? `D:/w/${path}` : `/w/${path}`);
const dataPath = (rel: string) => home.path(`${DATA}/${rel}`);

beforeEach(() => {
    home = createTestHome();
});

afterEach(() => {
    vi.restoreAllMocks();
    home.dispose();
});

/** 2 つのプロジェクトと、それぞれのセッション、付随データ、ファイルを作る。 */
function createTwoProjects(): void {
    createCurrentDatabase(home);
    home.exec(`
INSERT INTO project VALUES ('p1', '${dirOf('a')}'), ('p2', '${dirOf('b')}');
INSERT INTO session_v2 VALUES ('ses_1', 'p1', NULL, '${dirOf('a')}', ''), ('ses_child', 'p1', 'ses_1', '${dirOf('a')}', ''),
    ('ses_2', 'p2', NULL, '${dirOf('b')}', '');
INSERT INTO artifact VALUES ('art_1', 'p1', 'ses_1', '${dirOf('a')}'), ('art_2', 'p2', 'ses_2', '${dirOf('b')}');
INSERT INTO automation VALUES ('aut_1', 'p1', 'ses_1', '${dirOf('a')}'), ('aut_2', 'p2', 'ses_2', '${dirOf('b')}');
INSERT INTO blob VALUES ('old1', x'01'), ('oldshared', x'02');
INSERT INTO blob_ref VALUES ('ses_1', 'old1'), ('ses_1', 'oldshared'), ('ses_2', 'oldshared');
INSERT INTO codemode_repl_blob VALUES ('repl1', x'01'), ('replshared', x'02');
INSERT INTO codemode_repl_blob_ref VALUES ('ses_child', 'repl1'), ('ses_child', 'replshared'), ('ses_2', 'replshared');
INSERT INTO blob_v2 VALUES ('blob_own', 'ses_1', '${HASHES.own}'), ('blob_dup', 'ses_1', '${HASHES.shared}'),
    ('blob_other', 'ses_2', '${HASHES.shared}'), ('blob_two', 'ses_1', '${HASHES.other}'),
    ('blob_label', 'ses_child', '${HASHES.label}');
INSERT INTO blob_ref_v2 VALUES ('ses_1', 'blob_own'), ('ses_1', 'blob_dup'), ('ses_2', 'blob_other'),
    ('ses_1', 'blob_two'), ('ses_2', 'blob_two');
INSERT INTO kv VALUES ('plugin:0067:session:ses_1', '{}'), ('plugin:0067:session:ses_2', '{}'),
    ('plugin:0067:artifact-slug:art_1', '"x"'), ('plugin:0067:watch-deleted:ses_1', '1'),
    ('push:session:ses_1', '{}'), ('push:settings', '{}'),
    ('push:device:d1', '{"id":"d1","sessions":{"ses_1":{},"ses_2":{}}}');
`);
    for (const hash of Object.values(HASHES)) home.write(dataPath(`blobs/${hash}`), { readOnly: true });
    for (const name of ['art_1', `art_1.staging-${UUID}`, `art_1.backup-${UUID}`, 'art_2']) {
        home.write(dataPath(`artifacts/${name}/index.html`));
    }
    for (const id of ['ses_1', 'ses_child', 'ses_2']) {
        home.write(home.temp(`opencode/images/${id}/image.png`));
        home.write(home.temp(`opencode/videos/${id}/video.mp4`));
    }
}

describe('OpenCodeProjectCleanup', () => {
    it('プロジェクトの付随する行だけを消し、ほかのプロジェクトの行と共有する内容を残す', async () => {
        createTwoProjects();
        expect((await remove(displayOf('a'))).failed).toEqual([]);
        expect(home.values('SELECT id FROM project')).toEqual(['p2']);
        expect(home.values('SELECT id FROM session_v2')).toEqual(['ses_2']);
        expect(home.values('SELECT id FROM artifact')).toEqual(['art_2']);
        expect(home.values('SELECT id FROM automation')).toEqual(['aut_2']);
        expect(home.values('SELECT hash FROM blob')).toEqual(['oldshared']);
        expect(home.values('SELECT hash FROM codemode_repl_blob')).toEqual(['replshared']);
        expect(home.values('SELECT id FROM blob_v2 ORDER BY id')).toEqual(['blob_other', 'blob_two']);
        expect(home.values('SELECT key FROM kv ORDER BY key')).toEqual([
            'plugin:0067:session:ses_2',
            'plugin:0067:watch-deleted:ses_1',
            'push:device:d1',
            'push:settings',
        ]);
        expect(home.values("SELECT value FROM kv WHERE key='push:device:d1'")).toEqual([
            '{"id":"d1","sessions":{"ses_2":{}}}',
        ]);
    });

    it('読み取り専用の blob を含むファイルを消し、残る行が使う内容のファイルを残す', async () => {
        createTwoProjects();
        await remove(displayOf('a'));
        const left = Object.entries(HASHES).filter(([, hash]) => existsSync(dataPath(`blobs/${hash}`)));
        expect(left.map(([name]) => name)).toEqual(['shared', 'other']);
        expect(existsSync(dataPath('artifacts/art_1'))).toBe(false);
        expect(existsSync(dataPath(`artifacts/art_1.staging-${UUID}`))).toBe(false);
        expect(existsSync(dataPath(`artifacts/art_1.backup-${UUID}`))).toBe(false);
        expect(existsSync(dataPath('artifacts/art_2/index.html'))).toBe(true);
        for (const media of ['images', 'videos']) {
            expect(existsSync(home.temp(`opencode/${media}/ses_1`))).toBe(false);
            expect(existsSync(home.temp(`opencode/${media}/ses_child`))).toBe(false);
            expect(existsSync(home.temp(`opencode/${media}/ses_2`))).toBe(true);
        }
    });

    it('同じフォルダーのほかのデータベースが使う blob のファイルを残す', async () => {
        createTwoProjects();
        createCurrentDatabase(home, 'opencode-local.db');
        home.exec(`INSERT INTO blob_v2 VALUES ('blob_x', NULL, '${HASHES.own}')`, 'opencode-local.db');
        expect((await remove(displayOf('a'))).failed).toEqual([]);
        expect(existsSync(dataPath(`blobs/${HASHES.own}`))).toBe(true);
        expect(existsSync(dataPath(`blobs/${HASHES.label}`))).toBe(false);
    });

    it('ほかのデータベースを読めないときは blob のファイルを残し、残ったパスとして返す', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        createTwoProjects();
        home.write(dataPath('opencode-broken.db'));
        const { failed, failedPaths, name } = await remove(displayOf('a'));
        expect(failed).toEqual([name]);
        expect(failedPaths.sort()).toEqual([HASHES.own, HASHES.label].map(hash => dataPath(`blobs/${hash}`)).sort());
        expect(existsSync(dataPath(`blobs/${HASHES.own}`))).toBe(true);
    });

    it('一時的な作業場所のプロジェクトは、フォルダーごと消す', async () => {
        createCurrentDatabase(home);
        const folder = dataPath(`scratch/${UUID}`);
        home.exec(`INSERT INTO project VALUES ('scratch-${UUID}', '${folder}')`);
        home.write(dataPath(`scratch/${UUID}/note.txt`));
        home.write(dataPath('scratch/other/note.txt'));
        const cleanup = new OpenCodeProjectCleanup(home.detector);
        expect(await cleanup.remove(ENV, 'all')).toEqual([]);
        expect(existsSync(folder)).toBe(false);
        expect(existsSync(dataPath('scratch/other/note.txt'))).toBe(true);
    });

    it('付随する表が無い版と、成果物を kv に記録する版でも消せる', async () => {
        home.exec(`
CREATE TABLE project (id TEXT PRIMARY KEY, worktree TEXT NOT NULL);
CREATE TABLE session_v2 (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    parent_id TEXT, directory TEXT NOT NULL, path TEXT);
CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE blob_v2 (id TEXT PRIMARY KEY, session_id TEXT);
INSERT INTO project VALUES ('p1', '${dirOf('a')}');
INSERT INTO session_v2 VALUES ('ses_1', 'p1', NULL, '${dirOf('a')}', '');
INSERT INTO blob_v2 VALUES ('blob_1', 'ses_1'), ('blob_2', NULL);
INSERT INTO kv VALUES
    ('artifact:item:art_1', '{"projectID":"p1","directory":"${dirOf('a')}","info":{"sessionID":"ses_1"}}'),
    ('artifact:item:art_2', '{"projectID":"p2","directory":"${dirOf('b')}","info":{}}');
`);
        home.write(dataPath('artifacts/art_1/index.html'));
        home.write(dataPath('blobs/blob_1'), { readOnly: true });
        home.write(dataPath('blobs/blob_2'), { readOnly: true });
        expect((await remove(displayOf('a'))).failed).toEqual([]);
        expect(home.values('SELECT key FROM kv')).toEqual(['artifact:item:art_2']);
        expect(home.values('SELECT id FROM blob_v2')).toEqual(['blob_2']);
        expect(existsSync(dataPath('artifacts/art_1'))).toBe(false);
        expect(existsSync(dataPath('blobs/blob_1'))).toBe(false);
        expect(existsSync(dataPath('blobs/blob_2'))).toBe(true);
    });
});
