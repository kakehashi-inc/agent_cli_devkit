import { describe, expect, it } from 'vitest';
import type { CleanupProbe, ProbeEntry } from './CleanupProbe';
import { entriesResolver, inHomeDirs, inTempDirs } from './resolvedCleanup';

/** フォルダーごとのエントリを返す操作。 */
function probeOf(folders: Record<string, Partial<ProbeEntry>[]>): CleanupProbe {
    return {
        homeDir: async () => '/home/me',
        join: (...parts: string[]) => parts.join('/'),
        tempDirs: async () => ['/tmp', '/var/tmp'],
        list: async (dir: string, match: (name: string) => boolean) =>
            (folders[dir] ?? [])
                .map(entry => ({
                    name: '',
                    type: 'file' as const,
                    size: 1,
                    fileCount: 1,
                    mtimeMs: 0,
                    ownedBySelf: true,
                    ...entry,
                    path: `${dir}/${entry.name}`,
                }))
                .filter(entry => match(entry.name)),
    } as unknown as CleanupProbe;
}

describe('entriesResolver', () => {
    it('名前が一致する自分のものだけを子要素にし、リンクはリンクとして扱う', async () => {
        const probe = probeOf({
            '/tmp': [
                { name: 'agent-1' },
                { name: 'other' },
                { name: 'agent-2', ownedBySelf: false },
                { name: 'agent-3', type: 'other' },
            ],
        });
        const children = await entriesResolver(inTempDirs, name => name.startsWith('agent-'))(probe);
        expect(children.map(({ name, type }) => [name, type])).toEqual([
            ['agent-1', 'file'],
            ['agent-3', 'link'],
        ]);
    });

    it('同じ名前は 2 つ目からパスで区別する', async () => {
        const probe = probeOf({ '/tmp': [{ name: 'a' }], '/var/tmp': [{ name: 'a' }] });
        const children = await entriesResolver(inTempDirs, () => true)(probe);
        expect(children.map(child => child.name)).toEqual(['a', '/var/tmp/a']);
    });

    it('ホーム相対のフォルダーを一覧する', async () => {
        const probe = probeOf({ '/home/me/.agent/log': [{ name: 'a.log' }] });
        const children = await entriesResolver(inHomeDirs('.agent/log'), () => true)(probe);
        expect(children.map(child => child.path)).toEqual(['/home/me/.agent/log/a.log']);
    });
});
