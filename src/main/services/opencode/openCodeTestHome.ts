import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { WslDetector } from '../common/wsl/WslDetector';

const ENV_NAMES = ['HOME', 'USERPROFILE', 'TEMP', 'TMP', 'TMPDIR'];

// セッションとその付随データの表（テストで使う列だけ）。
const CURRENT_SCHEMA = `
CREATE TABLE project (id TEXT PRIMARY KEY, worktree TEXT NOT NULL);
CREATE TABLE session_v2 (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    parent_id TEXT, directory TEXT NOT NULL, path TEXT);
CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE event_sequence (aggregate_id TEXT PRIMARY KEY, seq INTEGER);
CREATE TABLE artifact (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, session_id TEXT, directory TEXT NOT NULL);
CREATE TABLE automation (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, session_id TEXT, directory TEXT NOT NULL);
CREATE TABLE blob (hash TEXT PRIMARY KEY, data BLOB);
CREATE TABLE blob_ref (session_id TEXT NOT NULL REFERENCES session_v2(id) ON DELETE CASCADE, hash TEXT NOT NULL);
CREATE TABLE blob_v2 (id TEXT PRIMARY KEY, session_id TEXT, hash TEXT NOT NULL);
CREATE TABLE blob_ref_v2 (session_id TEXT NOT NULL REFERENCES session_v2(id) ON DELETE CASCADE,
    blob_id TEXT NOT NULL REFERENCES blob_v2(id) ON DELETE CASCADE);
CREATE TABLE session_asset (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES session_v2(id) ON DELETE CASCADE,
    blob_id TEXT REFERENCES blob_v2(id) ON DELETE SET NULL);
CREATE TABLE instruction_blob (hash TEXT PRIMARY KEY, value TEXT);
CREATE TABLE instruction_state (session_id TEXT PRIMARY KEY REFERENCES session_v2(id) ON DELETE CASCADE,
    initial_values TEXT NOT NULL, current_values TEXT NOT NULL);
CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES session_v2(id) ON DELETE CASCADE,
    type TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE event (id TEXT PRIMARY KEY, aggregate_id TEXT NOT NULL REFERENCES event_sequence(aggregate_id) ON DELETE CASCADE,
    type TEXT NOT NULL, data TEXT NOT NULL);
CREATE TABLE codemode_repl_blob (hash TEXT PRIMARY KEY, data BLOB);
CREATE TABLE codemode_repl_blob_ref (session_id TEXT NOT NULL REFERENCES session_v2(id) ON DELETE CASCADE, hash TEXT NOT NULL);
`;

/** テストの間だけ使う、偽のホームと一時フォルダ。 */
export interface TestHome {
    detector: WslDetector;
    /** ホーム相対パス（区切りは '/'）を絶対パスにする。 */
    path(rel: string): string;
    /** 一時フォルダの中のパス。 */
    temp(rel: string): string;
    /** ファイルを作る。readOnly なら読み取り専用にする。 */
    write(path: string, options?: { readOnly?: boolean }): void;
    /** データのフォルダーのデータベースで文を実行する。無ければ作る。 */
    exec(sql: string, name?: string): void;
    /** 1 列目の値を並べて返す。 */
    values(sql: string, name?: string): unknown[];
    dispose(): void;
}

/** 偽のホームを作り、ホームと一時フォルダの環境変数をそこへ向ける。 */
export function createTestHome(): TestHome {
    const saved = new Map(ENV_NAMES.map(name => [name, process.env[name]]));
    const root = mkdtempSync(join(tmpdir(), 'adk-opencode-test-'));
    const home = join(root, 'home');
    const temp = join(root, 'temp');
    mkdirSync(home);
    mkdirSync(temp);
    for (const name of ENV_NAMES) process.env[name] = name === 'HOME' || name === 'USERPROFILE' ? home : temp;
    const path = (rel: string) => join(home, ...rel.split('/'));
    const open = (name = 'opencode.db') => {
        const file = path(`.local/share/opencode/${name}`);
        mkdirSync(dirname(file), { recursive: true });
        const db = new DatabaseSync(file);
        db.exec('PRAGMA foreign_keys=ON');
        return db;
    };
    return {
        detector: new WslDetector(),
        path,
        temp: rel => join(temp, ...rel.split('/')),
        write(file, options = {}) {
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, 'content');
            if (options.readOnly) chmodSync(file, 0o400);
        },
        exec(sql, name) {
            const db = open(name);
            db.exec(sql);
            db.close();
        },
        values(sql, name) {
            const db = open(name);
            const rows = db.prepare(sql).all();
            db.close();
            return rows.map(row => Object.values(row)[0]);
        },
        dispose() {
            for (const [name, value] of saved) {
                if (value === undefined) delete process.env[name];
                else process.env[name] = value;
            }
            rmSync(root, { recursive: true, force: true });
        },
    };
}

/** セッションとその付随データの表を持つデータベースを作る。 */
export function createCurrentDatabase(home: TestHome, name?: string): void {
    home.exec(CURRENT_SCHEMA, name);
}
