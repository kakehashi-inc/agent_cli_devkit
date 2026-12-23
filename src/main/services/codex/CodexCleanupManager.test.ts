import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'fs';
import { homedir, tmpdir } from 'os';
import { dirname, join } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLEANUP_CANDIDATES } from '../../../shared/agents/codex/constants';
import type { CodexEnvironment } from '../../../shared/agents/codex/types';
import type { WslDetector } from '../common/wsl/WslDetector';
import { CodexCleanupManager } from './CodexCleanupManager';

const ENV: CodexEnvironment = { kind: 'native' };
const ROOT = '01a00000-0000-7000-8000-000000000001';
const AGENT = '01a00000-0000-7000-8000-000000000002';
const NESTED_AGENT = '01a00000-0000-7000-8000-000000000003';
const SIDE_CHAT = '01a00000-0000-7000-8000-000000000004';
const OTHER = '01a00000-0000-7000-8000-000000000005';
const DELETED = [ROOT, AGENT, NESTED_AGENT, SIDE_CHAT];
const ALL = [...DELETED, OTHER];
const UUID = '1116dff7-7a5f-4073-a40e-97885fbb03d3';
const onWindows = process.platform === 'win32';

let base: string;
let home: string;
let temp: string;
let manager: CodexCleanupManager;

const codex = (...parts: string[]) => join(home, '.codex', ...parts);

function put(path: string, content = 'x'): string {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    return path;
}

function putDir(path: string): string {
    put(join(path, 'file.txt'));
    return path;
}

/** リンクを張る。Windows では権限の要らないジャンクションにする。 */
function link(target: string, path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    symlinkSync(target, path, onWindows ? 'junction' : 'dir');
}

function createDatabase(path: string, ...statements: string[]): string {
    mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    for (const statement of statements) db.exec(statement);
    db.close();
    return path;
}

/** 各スレッドの行を入れる文。値の並びは ID ごとに row で作る。 */
const insertAll = (table: string, row: (id: string) => string) =>
    `INSERT INTO ${table} VALUES ${ALL.map(id => `(${row(id)})`).join(',')}`;

/** 1 列目の値を並べて返す。 */
function column(path: string, sql: string): unknown[] {
    const db = new DatabaseSync(path);
    const values = db
        .prepare(sql)
        .all()
        .map(row => Object.values(row)[0]);
    db.close();
    return values;
}

async function childNames(key: string): Promise<string[]> {
    const { candidates } = await manager.scan(ENV);
    const found = candidates.find(candidate => candidate.key === key);
    if (!found) throw new Error(`No candidate: ${key}`);
    return (found.children ?? []).map(child => child.name).sort();
}

const deleteAll = (...keys: string[]) => manager.deleteSelected(ENV, { dirs: keys, childSelections: {} });

beforeEach(() => {
    base = realpathSync.native(mkdtempSync(join(tmpdir(), 'adk-codex-cleanup-test-')));
    home = join(base, 'home');
    temp = join(base, 'temp');
    mkdirSync(home);
    mkdirSync(temp);
    for (const name of ['HOME', 'USERPROFILE']) vi.stubEnv(name, home);
    for (const name of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(name, temp);
    // 実際のホームと一時フォルダを対象にしない
    if (homedir() !== home || tmpdir() !== temp) throw new Error('The home and temp folders are not replaced');
    manager = new CodexCleanupManager({} as WslDetector);
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(base, { recursive: true, force: true });
});

describe('候補の定義', () => {
    it('どれも最初は選ばれておらず、場所が付く', async () => {
        expect(CLEANUP_CANDIDATES.every(candidate => !candidate.defaultChecked)).toBe(true);
        const { candidates } = await manager.scan(ENV);
        expect(candidates.map(candidate => candidate.key)).toEqual(CLEANUP_CANDIDATES.map(({ key }) => key));
        expect(candidates.every(candidate => candidate.location)).toBe(true);
        expect(candidates.filter(candidate => candidate.exists)).toEqual([]);
    });
});

describe('セッションの削除', () => {
    const rolloutPath = (id: string) =>
        codex('sessions', '2026', '12', '01', `rollout-2026-12-01T00-00-00-${id}.jsonl`);

    function putRollout(id: string, meta: Record<string, unknown>): void {
        const payload = { id, cwd: '/work/other', source: 'cli', ...meta };
        put(rolloutPath(id), `${JSON.stringify({ type: 'session_meta', payload })}\n`);
    }

    /** セッションごとのファイル。 */
    const threadFiles = (id: string) => [
        rolloutPath(id),
        codex('shell_snapshots', `${id}.1.sh`),
        codex('thread-writer-locks', `${id}.lock`),
        codex('rollout-migrations', `${id}.pending`),
        codex('tui-luna-reserve', `${id}.json`),
        codex('tui-thread-reference-capabilities', id),
        codex('generated_images', id, 'image.png'),
        codex('visualization-viewers', id, 'artifact', 'index.html'),
        codex('visualizations', '2026', '12', '01', id, 'chart.html'),
        join(temp, 'hook_outputs', id, 'output.txt'),
    ];

    beforeEach(() => {
        putRollout(ROOT, { cwd: '/work/root' });
        putRollout(AGENT, {});
        // DB に親子関係の行が無いサブエージェント
        putRollout(NESTED_AGENT, { source: { subagent: { thread_spawn: { parent_thread_id: AGENT, depth: 2 } } } });
        putRollout(SIDE_CHAT, { attached_thread: true, forked_from_id: ROOT, thread_source: 'tui_side_chat' });
        putRollout(OTHER, {});
        for (const id of ALL)
            threadFiles(id)
                .slice(1)
                .forEach(path => put(path));
        put(codex('history.jsonl'), ALL.map(id => `${JSON.stringify({ session_id: id, text: 'hi' })}\n`).join(''));
        put(codex('session_index.jsonl'), ALL.map(id => `${JSON.stringify({ id, thread_name: 'n' })}\n`).join(''));
    });

    function createDatabases(): void {
        createDatabase(
            codex('state_5.sqlite'),
            'CREATE TABLE threads(id TEXT PRIMARY KEY, cwd TEXT, updated_at INTEGER, attached_thread_parent_id TEXT, thread_source TEXT)',
            'CREATE TABLE thread_spawn_edges(parent_thread_id TEXT, child_thread_id TEXT PRIMARY KEY, status TEXT)',
            'CREATE TABLE session_model_ids(session_id TEXT, model TEXT)',
            'CREATE TABLE thread_attachments(id TEXT, thread_id TEXT REFERENCES threads(id) ON DELETE CASCADE)',
            insertAll('threads', id => {
                const cwd = id === ROOT ? '/work/root' : '/work/other';
                return `'${id}','${cwd}',1700000000,NULL,'user'`;
            }),
            `INSERT INTO thread_spawn_edges VALUES ('${ROOT}','${AGENT}','closed')`,
            insertAll('session_model_ids', id => `'${id}','m'`),
            insertAll('thread_attachments', id => `'a-${id}','${id}'`)
        );
        createDatabase(
            codex('queue_1.sqlite'),
            'CREATE TABLE queued_items(id INTEGER PRIMARY KEY, thread_id TEXT)',
            'CREATE TABLE queued_thread_revisions(revision INTEGER PRIMARY KEY, thread_id TEXT UNIQUE)',
            insertAll('queued_items', id => `NULL,'${id}'`),
            `CREATE TRIGGER touch AFTER DELETE ON queued_items BEGIN
                INSERT OR REPLACE INTO queued_thread_revisions(thread_id) VALUES (OLD.thread_id); END`,
            insertAll('queued_thread_revisions', id => `NULL,'${id}'`)
        );
        createDatabase(
            codex('turn_metadata_1.sqlite'),
            'CREATE TABLE turns(id INTEGER PRIMARY KEY, rollout TEXT)',
            'CREATE TABLE facts(turn INTEGER REFERENCES turns(id) ON DELETE CASCADE)',
            insertAll('turns', id => `NULL,'${id}'`),
            'INSERT INTO facts SELECT id FROM turns'
        );
        createDatabase(
            codex('rollout-images', 'images_1.sqlite'),
            'CREATE TABLE images(digest TEXT PRIMARY KEY, bytes BLOB)',
            `CREATE TABLE image_owners(thread_id TEXT, session_id TEXT, digest TEXT REFERENCES images(digest),
                PRIMARY KEY(thread_id, session_id, digest)) WITHOUT ROWID`,
            `CREATE TRIGGER delete_unowned_image AFTER DELETE ON image_owners
                WHEN NOT EXISTS (SELECT 1 FROM image_owners WHERE digest = OLD.digest)
                BEGIN DELETE FROM images WHERE digest = OLD.digest; END`,
            "INSERT INTO images VALUES ('shared', 'x'), ('own', 'x')",
            `INSERT INTO image_owners VALUES ('${ROOT}','s','shared'), ('${OTHER}','s','shared'), ('${AGENT}','s','own')`
        );
        for (const name of ['agent_message_board_1.sqlite', 'message_board_guardian_1.sqlite']) {
            createDatabase(
                codex(name),
                'CREATE TABLE channels(board TEXT, name TEXT)',
                'CREATE TABLE posts(board TEXT, body TEXT)',
                insertAll('channels', id => `'${id}','c'`),
                insertAll('posts', id => `'${id}','p'`)
            );
        }
        // 表の少ない版の DB
        createDatabase(
            codex('sqlite', 'state_5.sqlite'),
            'CREATE TABLE threads(id TEXT PRIMARY KEY, cwd TEXT)',
            insertAll('threads', id => `'${id}','/work/${id === ROOT ? 'root' : 'other'}'`)
        );
    }

    const expectFilesOfOnly = (kept: readonly string[]) => {
        for (const id of ALL) {
            for (const path of threadFiles(id)) expect([path, existsSync(path)]).toEqual([path, kept.includes(id)]);
        }
        for (const [name, key] of [
            ['history.jsonl', 'session_id'],
            ['session_index.jsonl', 'id'],
        ]) {
            const lines = readFileSync(codex(name), 'utf8').trim().split('\n');
            expect(lines.map(line => (JSON.parse(line) as Record<string, unknown>)[key])).toEqual(kept);
        }
    };

    it('サブエージェントとサイドチャットのセッションも、行とファイルを残さず消す', async () => {
        createDatabases();
        const { candidates } = await manager.scan(ENV);
        const row = candidates
            .find(candidate => candidate.key === 'session-projects')
            ?.children?.find(child => child.threadCount === 1);
        if (!row) throw new Error('No row');
        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { 'session-projects': [row.name] },
        });
        expect(report.skipped).toBeUndefined();
        expect(report.failedPaths).toBeUndefined();
        expectFilesOfOnly([OTHER]);
        const state = codex('state_5.sqlite');
        expect(column(state, 'SELECT id FROM threads')).toEqual([OTHER]);
        expect(column(state, 'SELECT child_thread_id FROM thread_spawn_edges')).toEqual([]);
        expect(column(state, 'SELECT session_id FROM session_model_ids')).toEqual([OTHER]);
        expect(column(state, 'SELECT thread_id FROM thread_attachments')).toEqual([OTHER]);
        expect(column(codex('sqlite', 'state_5.sqlite'), 'SELECT id FROM threads')).toEqual([OTHER]);
        expect(column(codex('queue_1.sqlite'), 'SELECT thread_id FROM queued_items')).toEqual([OTHER]);
        expect(column(codex('queue_1.sqlite'), 'SELECT thread_id FROM queued_thread_revisions')).toEqual([OTHER]);
        expect(column(codex('turn_metadata_1.sqlite'), 'SELECT rollout FROM turns')).toEqual([OTHER]);
        expect(column(codex('turn_metadata_1.sqlite'), 'SELECT COUNT(*) FROM facts')).toEqual([1]);
        const images = codex('rollout-images', 'images_1.sqlite');
        expect(column(images, 'SELECT thread_id FROM image_owners')).toEqual([OTHER]);
        expect(column(images, 'SELECT digest FROM images')).toEqual(['shared']);
        for (const name of ['agent_message_board_1.sqlite', 'message_board_guardian_1.sqlite']) {
            expect(column(codex(name), 'SELECT board FROM channels')).toEqual([OTHER]);
            expect(column(codex(name), 'SELECT board FROM posts')).toEqual([OTHER]);
        }
    });

    it('データベースが無くても、日付の選択でファイルをすべて消す', async () => {
        const report = await manager.deleteSelected(ENV, { dirs: ['sessions'], childSelections: {} });
        expect(report.skipped).toBeUndefined();
        for (const id of ALL) expect(threadFiles(id).filter(path => existsSync(path))).toEqual([]);
        expect(readFileSync(codex('history.jsonl'), 'utf8')).toBe('');
    });

    it('消せない子孫があれば、選んだセッションを消せなかったものとして返す', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const fork = '01a00000-0000-7000-8000-000000000006';
        put(
            codex('archived_sessions', `rollout-2026-12-02T00-00-00-${fork}.jsonl`),
            `${JSON.stringify({ type: 'session_meta', payload: { id: fork, cwd: '/w', history_base: { thread_id: AGENT } } })}\n`
        );
        createDatabases();
        const { candidates } = await manager.scan(ENV);
        const row = candidates
            .find(candidate => candidate.key === 'session-projects')
            ?.children?.find(child => /root$/.test(child.displayName ?? child.name));
        if (!row) throw new Error('No row');
        const report = await manager.deleteSelected(ENV, {
            dirs: [],
            childSelections: { 'session-projects': [row.name] },
        });
        expect(report.skipped).toEqual([row.name]);
        expect(report.failedPaths).toEqual([rolloutPath(AGENT)]);
        expectFilesOfOnly([AGENT, NESTED_AGENT, OTHER]);
    });
});

describe('セッションの無い付随ファイル', () => {
    const files = (id: string) => [
        codex('thread-writer-locks', `${id}.lock`),
        codex('tui-thread-reference-capabilities', id),
        codex('visualization-viewers', id, 'index.html'),
        join(temp, 'hook_outputs', id, 'output.txt'),
    ];
    const rollout = (id: string) => `rollout-2026-12-01T00-00-00-${id}.jsonl`;

    beforeEach(() => {
        put(codex('sessions', '2026', '12', '01', rollout(OTHER)));
        put(codex('archived_sessions', rollout(AGENT)));
        for (const id of [ROOT, AGENT, OTHER]) files(id).forEach(path => put(path));
        put(codex('thread-writer-locks', '.coordination.lock'));
        put(codex('visualizations', '2026', '12', '01', ROOT, 'chart.html'));
        put(codex('visualizations', '2026', '12', '01', OTHER, 'chart.html'));
        mkdirSync(codex('visualizations', '2026', '11', '30'), { recursive: true });
        put(codex('visualizations', '2025', '01', '01', ROOT, 'chart.html'));
    });

    it('セッションが残っているものと、セッションの形でないものを残す', async () => {
        expect(await childNames('thread-leftovers')).toEqual([
            `hook_outputs/${ROOT}`,
            `thread-writer-locks/${ROOT}.lock`,
            `tui-thread-reference-capabilities/${ROOT}`,
            `visualization-viewers/${ROOT}`,
            'visualizations/2025',
            'visualizations/2026/11',
            `visualizations/2026/12/01/${ROOT}`,
        ]);
        expect((await deleteAll('thread-leftovers')).skipped).toBeUndefined();
        expect(files(ROOT).filter(path => existsSync(path))).toEqual([]);
        for (const path of [...files(AGENT), ...files(OTHER)]) expect([path, existsSync(path)]).toEqual([path, true]);
        expect(existsSync(codex('thread-writer-locks', '.coordination.lock'))).toBe(true);
        expect(existsSync(codex('visualizations', '2026', '12', '01', OTHER, 'chart.html'))).toBe(true);
        expect(await childNames('thread-leftovers')).toEqual([]);
    });

    it('セッションのフォルダがリンクなら、何も対象にしない', async () => {
        const moved = join(base, 'moved');
        mkdirSync(moved);
        rmSync(codex('sessions'), { recursive: true });
        link(moved, codex('sessions'));
        expect(await childNames('thread-leftovers')).toEqual([]);
    });
});

describe('旧バージョン', () => {
    it.each([
        ['standalone-old-releases', 'standalone'],
        ['daemon-old-releases', 'app-server-daemon'],
    ])('%s は現在・切り替え予定・最新のものを残す', async (key, name) => {
        const local = `local-${'a'.repeat(64)}-x86_64-pc-windows-msvc`;
        const versions = ['0.170.0', '0.171.0', '0.172.0', '0.173.0'].map(
            version => `${version}-x86_64-pc-windows-msvc`
        );
        const root = codex('packages', name);
        for (const release of [...versions, local, 'notes']) putDir(join(root, 'releases', release));
        // 現在のものが分からなければ何も出さない
        expect(await childNames(key)).toEqual([]);
        link(join(root, 'releases', versions[1]), join(root, 'current'));
        put(join(root, 'auto-update-version'), `${versions[2]}\n`);
        expect(await childNames(key)).toEqual([versions[0], local]);
        const report = await deleteAll(key);
        expect(report.skipped).toBeUndefined();
        for (const release of [versions[0], local]) expect(existsSync(join(root, 'releases', release))).toBe(false);
        for (const release of [...versions.slice(1), 'notes']) {
            expect(existsSync(join(root, 'releases', release, 'file.txt'))).toBe(true);
        }
        expect(existsSync(join(root, 'current', 'file.txt'))).toBe(true);
    });

    it('付属ランタイムは現在のものを残す', async () => {
        const runtimes = join(home, '.cache', 'codex-runtimes');
        const current = putDir(join(runtimes, 'codex-primary-runtime'));
        const old = putDir(join(runtimes, `codex-primary-runtime.previous-${UUID}`));
        await deleteAll('runtime-old-releases');
        expect([existsSync(current), existsSync(old)]).toEqual([true, false]);
    });
});

describe('一時ファイルとログ', () => {
    /** 候補全体を選んで、gone だけが消えることを確かめる。 */
    async function expectRemoved(key: string, gone: string[], kept: string[]): Promise<void> {
        expect(await childNames(key)).toHaveLength(gone.length);
        const report = await deleteAll(key);
        expect(report.skipped).toBeUndefined();
        expect(gone.filter(path => existsSync(path))).toEqual([]);
        expect(kept.filter(path => !existsSync(path))).toEqual([]);
    }

    it('補助コマンドの一時フォルダは、OS ごとのフォルダのものも消す', async () => {
        const folders = ['arg0', 'arg0-linux', 'arg0-windows'].map(root =>
            dirname(put(codex('tmp', root, 'codex-arg0AAAAAA', '.lock')))
        );
        expect(await childNames('tmp-arg0')).toEqual([
            'tmp/arg0-linux/codex-arg0AAAAAA',
            'tmp/arg0-windows/codex-arg0AAAAAA',
            'tmp/arg0/codex-arg0AAAAAA',
        ]);
        await expectRemoved('tmp-arg0', folders, [putDir(codex('tmp', 'arg0', 'notes'))]);
    });

    it('Codex 本体の導入の途中で残ったもの', async () => {
        const packages = (...parts: string[]) => codex('packages', ...parts);
        await expectRemoved(
            'package-install-temp',
            [
                putDir(packages('standalone', 'releases', '.staging.0.180.0-x86_64-pc-windows-msvc.123')),
                putDir(packages('app-server-daemon', 'releases', '.staging.AbC123')),
                putDir(packages('app-server-daemon', 'releases', '.retired.AbCdEf12')),
                put(packages('app-server-daemon', 'selection-history.tmp.42')),
                putDir(join(temp, 'codex-install-0123456789abcdef0123456789abcdef')),
            ],
            [
                put(packages('app-server-daemon', 'selection-history')),
                put(packages('app-server-daemon', 'install.lock')),
                putDir(packages('app-server-daemon', 'releases', '0.180.0-x86_64-pc-windows-msvc')),
            ]
        );
    });

    it('プラグインの導入の途中で残ったもの', async () => {
        const staging = codex('.tmp', 'marketplaces', '.staging');
        await expectRemoved(
            'plugin-install-temp',
            [
                putDir(codex('plugins', 'cache', '.plugin-backup-AbC123')),
                putDir(codex('plugins', 'cache', 'market', '.plugin-install-AbC123')),
                putDir(codex('plugins', '.remote-plugin-install-staging', '.plugin-install-AbC123')),
                putDir(codex('plugins', '.marketplace-plugin-source-staging', 'marketplace-plugin-source-AbC123')),
                dirname(put(join(staging, 'marketplace-windows-AbC123', '.lock'))),
                putDir(join(staging, 'marketplace-add-AbC123')),
            ],
            [
                putDir(codex('plugins', 'cache', 'market', 'plugin')),
                putDir(codex('plugins', '.plugin-appserver')),
                putDir(codex('.tmp', 'marketplaces', 'market')),
            ]
        );
    });

    it('公式プラグインの一覧と、同期の途中で残ったものを分けて扱う', async () => {
        await expectRemoved(
            'plugins-sync-temp',
            [putDir(codex('.tmp', 'plugins-backup-AbC123')), putDir(codex('.tmp', 'plugins-clone-AbC123'))],
            [putDir(codex('.tmp', 'plugins')), put(codex('.tmp', 'plugins.sync.lock'))]
        );
        await expectRemoved(
            'curated-plugins',
            [putDir(codex('.tmp', 'plugins')), put(codex('.tmp', 'plugins.sha'))],
            [putDir(codex('.tmp', 'bundled-marketplaces')), put(codex('.tmp', 'plugins.sync.lock'))]
        );
    });

    it('音声入力の履歴、使った回数、起動した処理の記録', async () => {
        await expectRemoved(
            'voice-history',
            [putDir(codex('dictation-history')), put(codex('transcription-history.jsonl'))],
            [put(codex('history.jsonl'))]
        );
        await expectRemoved(
            'usage-counts',
            [put(codex('slash_command_usage.json')), put(codex('mention_usage.json'))],
            [put(codex('version.json'))]
        );
        await expectRemoved(
            'run-records',
            [putDir(codex('process_manager')), putDir(codex('node_repl', 'active_execs'))].map((path, i) =>
                i === 0 ? path : dirname(path)
            ),
            [putDir(codex('computer-use'))]
        );
    });

    it('スキルの一覧の控えを消し、取得済みのスキルを残す', async () => {
        const cache = put(codex('vendor_imports', 'skills-curated-cache.json'));
        const skills = putDir(codex('vendor_imports', 'skills'));
        expect((await deleteAll('skill-catalog-cache')).skipped).toBeUndefined();
        expect([existsSync(cache), existsSync(skills)]).toEqual([false, true]);
    });

    it('セッションの添付、貼り付けた画像、状態ファイルの書きかけ、データベースの退避', async () => {
        await expectRemoved(
            'attachments',
            [putDir(codex('attachments', UUID)), put(codex('attachments', 'pasted-text-attachments.json'))],
            [put(codex('attachments', 'notes.json'))]
        );
        await expectRemoved(
            'clipboard-temp',
            [put(join(temp, 'codex-clipboard-AbC123.png')), put(join(temp, 'codex-clipboard-AbC124'))],
            [put(join(temp, 'codex-other.png'))]
        );
        await expectRemoved(
            'global-state-temp',
            [put(codex(`..codex-global-state.json.tmp-1784252206718-${UUID}`))],
            [put(codex('.codex-global-state.json')), put(codex('.codex-global-state.json.bak'))]
        );
        await expectRemoved(
            'db-backups',
            [
                putDir(codex('db-backups', 'sqlite-1784252206-0')),
                putDir(codex('sqlite', 'db-backups', 'sqlite-1784252206-1')),
                putDir(codex('sqlite.db-backups', 'sqlite-1784252206-0')),
                putDir(join(home, '.codex.db-backups', 'sqlite-1784252206-0')),
            ],
            []
        );
    });

    it('常駐サーバーのログは、ロックや PID のファイルを残す', async () => {
        const daemon = (name: string) => put(codex('app-server-daemon', name));
        await expectRemoved(
            'daemon-logs',
            [
                'daemon.stderr.log',
                'daemon.stderr.log.previous',
                'daemon-updater.stderr.log',
                'app-server.stderr.log',
            ].map(daemon),
            ['daemon.lock', 'daemon-updater.pid.lock'].map(daemon)
        );
    });

    it('サンドボックスの作業リンクは、リンクだけを外す', async () => {
        const work = putDir(join(base, 'work'));
        const junction = codex('.sandbox', 'cwd', '1a2b3c');
        link(work, junction);
        const folder = putDir(codex('.sandbox', 'cwd', 'ffff'));
        expect(lstatSync(junction).isSymbolicLink()).toBe(true);
        await expectRemoved('sandbox-cwd', [junction], [join(work, 'file.txt'), folder]);
    });

    it.runIf(onWindows)('サンドボックスのログは、セットアップの状態を残す', async () => {
        const today = new Date().toISOString().slice(0, 10);
        await expectRemoved(
            'sandbox-logs',
            [
                put(codex('.sandbox', 'sandbox.2026-01-01.log')),
                put(codex('.sandbox', `sandbox.${today}.log`)),
                put(codex(`sandbox.${today}.log`)),
                put(codex('.sandbox', 'sandbox-0123456789abcdef.log')),
            ],
            [put(codex('.sandbox', 'setup_marker.json'))]
        );
    });

    it.runIf(onWindows)('サンドボックス用の実行ファイルは、最新の codex-command-runner を残す', async () => {
        const bin = (name: string) => put(codex('.sandbox-bin', name));
        await expectRemoved(
            'sandbox-bin-old',
            ['codex-command-runner-0.9.0.exe', 'codex-command-runner-0.170.0.exe', 'codex.exe'].map(bin),
            ['codex-command-runner-0.171.0.exe', 'other.exe'].map(bin)
        );
    });
});

describe('データベースの空き領域', () => {
    /** 行を消して空き領域のできた DB を作る。 */
    const createSparse = (path: string) =>
        createDatabase(
            path,
            'CREATE TABLE logs(id INTEGER PRIMARY KEY, thread_id TEXT, body TEXT)',
            `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100)
                INSERT INTO logs SELECT i, 't', printf('%.4000c', 'x') FROM n`,
            'DELETE FROM logs WHERE id > 1'
        );

    it('CLI の DB だけを並べ、詰め直しても行は残る', async () => {
        const root = createSparse(codex('logs_2.sqlite'));
        createSparse(codex('sqlite', 'logs_2.sqlite'));
        const desktop = [codex('.codex-global-state.sqlite'), codex('sqlite', 'codex.db')].map(createSparse);
        expect(await childNames('database-free-space')).toEqual(['logs_2.sqlite', 'sqlite/logs_2.sqlite']);
        const before = statSync(root).size;
        const desktopSizes = desktop.map(path => statSync(path).size);
        const report = await deleteAll('database-free-space');
        expect(report.skipped).toBeUndefined();
        expect(statSync(root).size).toBeLessThan(before / 5);
        expect(column(root, 'SELECT id FROM logs')).toEqual([1]);
        expect(desktop.map(path => statSync(path).size)).toEqual(desktopSizes);
        expect(await childNames('database-free-space')).toEqual([]);
    });
});
