import { existsSync } from 'fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { createCleanupProbe } from '../common/cleanup/CleanupProbe';
import { createNextDatabaseCleanup, tempFilesResolver, tuiStateResolver } from './openCodeFileCleanup';
import { createTestHome, type TestHome } from './openCodeTestHome';

const ENV: AgentEnvironment = { kind: 'native' };
let home: TestHome;

beforeEach(() => {
    home = createTestHome();
});

afterEach(() => {
    vi.restoreAllMocks();
    home.dispose();
});

describe('tuiStateResolver', () => {
    it('チャンネルごとの画面の状態だけを並べる', async () => {
        home.write(home.path('.local/state/opencode/latest/tui/tabs.json'));
        home.write(home.path('.local/state/opencode/latest/locks/a.lock'));
        home.write(home.path('.local/state/opencode/locks/b.lock'));
        home.write(home.path('.local/state/opencode/model.json'));
        const children = await tuiStateResolver(createCleanupProbe(ENV, home.detector));
        expect(children.map(child => [child.name, child.path])).toEqual([
            ['latest', home.path('.local/state/opencode/latest/tui')],
        ]);
    });
});

describe('tempFilesResolver', () => {
    it('一時フォルダに残った OpenCode のものだけを並べる', async () => {
        home.write(home.temp('opencode-debug-1.json'));
        home.write(home.temp('opencode-untracked-1/file'));
        home.write(home.temp('opencode/images/ses_1/image.png'));
        home.write(home.temp('other.json'));
        const children = await tempFilesResolver(createCleanupProbe(ENV, home.detector));
        expect(children.map(child => child.name).sort()).toEqual([
            'opencode-debug-1.json',
            'opencode-untracked-1',
            'opencode/images',
        ]);
    });
});

describe('createNextDatabaseCleanup', () => {
    const dataPath = (name: string) => home.path(`.local/share/opencode/${name}`);
    const names = ['opencode-next.db', 'opencode-next.db-wal', 'opencode-next.db-shm'];

    it('本体と付随するファイルを 1 件にして消し、opencode.db を残す', async () => {
        for (const name of [...names, 'opencode.db']) home.write(dataPath(name));
        const cleanup = createNextDatabaseCleanup(home.detector);
        expect(await cleanup.listChildren(ENV)).toEqual([{ name: 'opencode-next.db', size: 21, fileCount: 3 }]);
        expect(await cleanup.remove(ENV, 'all', [])).toEqual([]);
        expect(names.some(name => existsSync(dataPath(name)))).toBe(false);
        expect(existsSync(dataPath('opencode.db'))).toBe(true);
        expect(await cleanup.listChildren(ENV)).toEqual([]);
    });

    it.runIf(process.platform === 'win32')('開かれていて消せないときは付随するファイルも残す', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        home.exec('PRAGMA journal_mode=WAL; CREATE TABLE item (id TEXT)', 'opencode-next.db');
        const db = new DatabaseSync(dataPath('opencode-next.db'));
        db.exec("INSERT INTO item VALUES ('x')");
        const failedPaths: string[] = [];
        const failed = await createNextDatabaseCleanup(home.detector).remove(ENV, 'all', [], failedPaths);
        const walLeft = existsSync(dataPath('opencode-next.db-wal'));
        db.close();
        expect(failed).toEqual(['opencode-next.db']);
        expect(failedPaths).toEqual([dataPath('opencode-next.db')]);
        expect(walLeft).toBe(true);
    });
});
