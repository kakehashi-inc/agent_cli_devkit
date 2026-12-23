import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { dirname, join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLEANUP_CANDIDATES } from '../../../shared/agents/claude/constants';
import type { CleanupEnvReport } from '../../../shared/agents/claude/types';
import type { WslDetector } from '../common/wsl/WslDetector';
import { ClaudeCleanupManager } from './ClaudeCleanupManager';
import { encodeProjectName, projectNameHashes } from './claudeProjectPaths';

const NATIVE = { kind: 'native' } as const;
const GONE = '11111111-aaaa-4aaa-8aaa-000000000001';
const KEPT = '22222222-bbbb-4bbb-8bbb-000000000002';
const UNKNOWN = '33333333-cccc-4ccc-8ccc-000000000003';
const OLD = new Date(Date.now() - 24 * 60 * 60 * 1000);

describe('ClaudeCleanupManager', () => {
    const manager = new ClaudeCleanupManager({} as WslDetector);
    let base: string;
    let home: string;
    let tempRoot: string;
    let gonePath: string;
    let keptPath: string;

    const claude = (...parts: string[]) => join(home, '.claude', ...parts);
    const put = (path: string, text = 'x') => {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
        utimesSync(path, OLD, OLD);
        return path;
    };
    const transcript = (cwd: string, id: string) =>
        put(claude('projects', encodeProjectName(cwd), `${id}.jsonl`), `${JSON.stringify({ type: 'user', cwd })}\n`);
    const candidate = (report: CleanupEnvReport, key: string) => {
        const found = report.candidates.find(item => item.key === key);
        if (!found) throw new Error(`No candidate: ${key}`);
        return found;
    };
    const childNames = (report: CleanupEnvReport, key: string) =>
        (candidate(report, key).children ?? []).map(child => child.name).sort();
    const rowName = (report: CleanupEnvReport, path: string) => {
        const row = candidate(report, 'projects').children?.find(
            child => child.displayName?.toLowerCase() === path.toLowerCase()
        );
        if (!row) throw new Error(`No row: ${path}`);
        return row.name;
    };

    beforeEach(() => {
        base = realpathSync.native(mkdtempSync(join(tmpdir(), 'adk-claude-')));
        home = join(base, 'home');
        const temp = join(base, 'temp');
        mkdirSync(home);
        mkdirSync(temp);
        for (const name of ['HOME', 'USERPROFILE']) vi.stubEnv(name, home);
        for (const name of ['TEMP', 'TMP', 'TMPDIR']) vi.stubEnv(name, temp);
        vi.stubEnv('LOCALAPPDATA', join(home, 'AppData', 'Local'));
        for (const name of ['XDG_CACHE_HOME', 'XDG_DATA_HOME', 'CLAUDE_CODE_TMPDIR']) vi.stubEnv(name, '');
        // 実際のホームと一時フォルダを対象にしない
        if (homedir() !== home || tmpdir() !== temp) throw new Error('The home and temp folders are not replaced');
        tempRoot = join(temp, process.platform === 'win32' ? 'claude' : `claude-${process.getuid?.() ?? 0}`);
        gonePath = join(home, 'work', 'gone');
        keptPath = join(home, 'work', 'kept');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        rmSync(base, { recursive: true, force: true });
    });

    it('会話と、同じセッションの付随物・入力履歴の行を一緒に削除し、ほかのセッションのものを残す', async () => {
        transcript(gonePath, GONE);
        transcript(keptPath, KEPT);
        const ownedBy = (id: string, cwd: string) => {
            const [hash] = projectNameHashes(encodeProjectName(cwd));
            return [
                claude('file-history', id, 'a@v1'),
                claude('session-env', id, 'env.sh'),
                claude('tasks', id, '1.json'),
                claude('debug', `${id}.txt`),
                claude('uploads', id, 'photo.png'),
                claude('image-cache', id, '1.png'),
                claude('dev-mods', id, 'mod', 'index.js'),
                claude('child-logs', `bridge-session-${id}.log`),
                claude('projects', `${encodeProjectName(cwd)}.ab12`, 'connector-downloads', id, 'file.csv'),
                join(tempRoot, hash, id, 'scratchpad', 'note.md'),
                join(tempRoot, encodeProjectName(cwd), id, 'scratchpad', 'note.md'),
            ].map(path => put(path));
        };
        const gone = [
            ...ownedBy(GONE, gonePath),
            put(claude('teams', `session-${GONE.slice(0, 8)}`, 'config.json'), JSON.stringify({ leadSessionId: GONE })),
            put(claude('tasks', `session-${GONE.slice(0, 8)}`, '1.json')),
            put(join(tempRoot, encodeProjectName(gonePath), 'tasks', 'b1.output')),
        ];
        const kept = ownedBy(KEPT, keptPath);
        const lines = [GONE, KEPT].map(sessionId => `${JSON.stringify({ display: 'hi', sessionId })}\n`);
        const history = put(claude('history.jsonl'), lines.join(''));

        const before = await manager.scan(NATIVE);
        expect(candidate(before, 'projects').children).toHaveLength(2);
        const report = await manager.deleteSelected(NATIVE, {
            dirs: [],
            childSelections: { projects: [rowName(before, gonePath)] },
        });

        expect(report.skipped).toBeUndefined();
        expect(gone.filter(existsSync)).toEqual([]);
        expect(kept.filter(path => !existsSync(path))).toEqual([]);
        expect(readFileSync(history, 'utf8')).toBe(lines[1]);
        // 空になったプロジェクトのディレクトリも残さない
        const name = encodeProjectName(gonePath);
        const [hash] = projectNameHashes(name);
        const dirs = [
            claude('projects', name),
            claude('projects', `${name}.ab12`),
            join(tempRoot, name),
            join(tempRoot, hash),
        ];
        expect(dirs.filter(existsSync)).toEqual([]);
    });

    it('直近に更新された会話のある行は、承認されるまで付随物と入力履歴を残す', async () => {
        const file = transcript(gonePath, GONE);
        const now = new Date();
        utimesSync(file, now, now);
        const env = put(claude('session-env', GONE, 'env.sh'));
        const text = `${JSON.stringify({ display: 'hi', sessionId: GONE })}\n`;
        const history = put(claude('history.jsonl'), text);
        const projects = [rowName(await manager.scan(NATIVE), gonePath)];

        const refused = await manager.deleteSelected(NATIVE, { dirs: [], childSelections: { projects } });
        expect(refused.skipped).toHaveLength(1);
        expect([file, env].every(existsSync)).toBe(true);
        expect(readFileSync(history, 'utf8')).toBe(text);

        await manager.deleteSelected(NATIVE, {
            dirs: [],
            childSelections: { projects },
            approvedChildren: { projects },
        });
        expect([file, env].some(existsSync)).toBe(false);
        expect(readFileSync(history, 'utf8')).toBe('');
    });

    it('どの会話にも対応しない作業フォルダを独立した候補にし、会話のあるセッションの分は会話の行に入れる', async () => {
        transcript(gonePath, GONE);
        const mixed = 'a'.repeat(16);
        const unmatched = 'b'.repeat(16);
        const own = put(join(tempRoot, mixed, GONE, 'note.md'));
        put(join(tempRoot, mixed, UNKNOWN, 'note.md'));
        put(join(tempRoot, unmatched, UNKNOWN, 'note.md'));
        mkdirSync(join(tempRoot, 's', '123456789012', 'scratchpad'), { recursive: true });
        const other = put(join(tempRoot, 'other', 'note.md'));

        const before = await manager.scan(NATIVE);
        expect(childNames(before, 'temp-workspaces')).toEqual([`${mixed}/${UNKNOWN}`, unmatched, 's/123456789012']);
        await manager.deleteSelected(NATIVE, { dirs: ['temp-workspaces'], childSelections: {} });
        expect(existsSync(join(tempRoot, unmatched))).toBe(false);
        expect(existsSync(join(tempRoot, 's', '123456789012'))).toBe(false);
        expect([own, other].every(existsSync)).toBe(true);

        await manager.deleteSelected(NATIVE, { dirs: ['projects'], childSelections: {} });
        expect(existsSync(join(tempRoot, mixed))).toBe(false);
    });

    it('以前の版だけを削除し、最も新しい版・実行ファイルの元の版・ほかのプログラムを残す', async () => {
        const versions = join(home, '.local', 'share', 'claude', 'versions');
        const bin = join(home, '.local', 'bin');
        const removed = [
            put(join(versions, '2.1.9'), 'a'),
            put(join(bin, 'claude.exe.old.1700000000000.42')),
            put(join(home, '.cache', 'claude', 'staging', '2.1.13', 'claude')),
        ];
        const kept = [
            put(join(versions, '2.1.10'), 'current'),
            put(join(versions, '2.1.12'), 'newest version'),
            put(join(bin, 'claude.exe'), 'CURRENT'),
            put(join(bin, 'claude-swap.exe')),
        ];
        expect(childNames(await manager.scan(NATIVE), 'old-versions')).toEqual([
            '2.1.13',
            '2.1.9',
            'claude.exe.old.1700000000000.42',
        ]);
        await manager.deleteSelected(NATIVE, { dirs: ['old-versions'], childSelections: {} });
        expect(removed.filter(existsSync)).toEqual([]);
        expect(kept.filter(path => !existsSync(path))).toEqual([]);
    });

    it('npm で導入された本体は、起動に使う実行ファイルがほかにあるときだけ削除する', async () => {
        const local = put(claude('local', 'node_modules', 'cli.js'));
        expect(childNames(await manager.scan(NATIVE), 'old-versions')).toEqual([]);
        const version = put(join(home, '.local', 'share', 'claude', 'versions', '2.1.10'), 'current');
        expect(childNames(await manager.scan(NATIVE), 'old-versions')).toEqual([]);
        const launcher = put(join(home, '.local', 'bin', 'claude'), 'current');
        expect(childNames(await manager.scan(NATIVE), 'old-versions')).toEqual(['local']);
        await manager.deleteSelected(NATIVE, { dirs: ['old-versions'], childSelections: {} });
        expect([local, version, launcher].map(existsSync)).toEqual([false, true, true]);
    });

    it('すべての候補を選んでも、設定・認証情報・導入したもの・バックグラウンドの状態を残す', async () => {
        const removed = [
            transcript(gonePath, GONE),
            put(claude('daemon.log')),
            put(claude('daemon.log.1')),
            put(claude('stats-cache.json')),
            put(claude('telemetry', '1p_failed_events.a.json')),
            put(claude('settings.json.doctor-backup-20260722')),
            put(claude('gh-pr-status-cache.json')),
            put(claude('remote-settings.json')),
            put(claude('policy-limits.json.stamp.json')),
            put(claude('feedback', 'drafts', 'a.json')),
            put(claude('seed-admin', 'x', 'HEAD')),
            put(claude('plugins', 'mcpb', 'x', 'manifest.json')),
            put(claude('plugins', 'plugin-directory-cache-v2.json')),
            put(claude('plugins', 'installed_plugins.set-aside.2026-12-01.ab12.json')),
            put(claude('plugins', 'data', '.set-aside', 'x', 'a.json')),
            put(claude('teams', 'session-33333333', 'config.json'), '{}'),
            put(join(home, 'Desktop', `${GONE}.heapsnapshot`)),
            put(join(home, 'Desktop', `${GONE}-diagnostics.json`)),
            put(join(base, 'temp', 'claude-pdf-aB3dE6', 'page.png')),
            put(join(tempRoot, 'claude-1a2b-cwd')),
            put(join(tempRoot, 'srt-1a2b', 'a.txt')),
        ];
        const kept = [
            put(join(home, '.claude.json'), '{}'),
            put(claude('settings.json'), '{}'),
            put(claude('settings.json.bak'), '{}'),
            put(claude('agent-dashboard', 'dashboard.db')),
            put(claude('.credentials.json')),
            put(claude('remote-settings-consent.json')),
            put(claude('CLAUDE.md')),
            put(claude('agents', 'a.md')),
            put(claude('agent-memory', 'a', 'MEMORY.md')),
            put(claude('skills', 'a', 'SKILL.md')),
            put(claude('jobs', 'a.json')),
            put(claude('daemon', 'state.json')),
            put(claude('plugins', 'installed_plugins.json')),
            put(claude('plugins', 'cache', 'a', 'plugin.json')),
            put(claude('plugins', 'data', 'a', 'a.json')),
            put(join(home, 'Desktop', 'notes.json')),
            put(join(base, 'temp', 'unrelated.txt')),
            put(join(base, 'temp', 'srt-subtitles', 'a.txt')),
        ];
        const report = await manager.deleteSelected(NATIVE, {
            dirs: CLEANUP_CANDIDATES.map(spec => spec.key),
            childSelections: {},
        });
        expect(report.skipped).toBeUndefined();
        expect(removed.filter(existsSync)).toEqual([]);
        expect(kept.filter(path => !existsSync(path))).toEqual([]);
        expect(report.candidates.filter(item => item.exists).map(item => item.key)).toEqual([]);
    });
});
