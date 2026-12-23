import { describe, expect, it } from 'vitest';
import {
    indexProjectPaths,
    planPathRemoval,
    scratchFolderOf,
    withDescendants,
    childrenByParent,
    type OwnedRow,
    type ProjectDbRows,
} from './openCodeProjectPaths';

function rowsOf(overrides: Partial<ProjectDbRows>): ProjectDbRows {
    return {
        projects: [],
        sessions: [],
        worktrees: [],
        projectDirectories: [],
        artifacts: [],
        automations: [],
        approvalCounts: new Map(),
        ...overrides,
    };
}

function owned(id: string, projectId: string, directory: string, sessionId: string | null = null): OwnedRow {
    return { id, projectId, directory, sessionId };
}

const session = (id: string, projectId: string, directory: string, parentId: string | null = null) => ({
    id,
    projectId,
    parentId,
    directory,
    path: '',
});

describe('planPathRemoval', () => {
    it('最後のパスでは、プロジェクトのすべての成果物と自動実行を含める', () => {
        const rows = rowsOf({
            projects: [{ id: 'p1', worktree: '/w/a' }],
            artifacts: [owned('art_1', 'p1', '/w/a/sub'), owned('art_2', 'p2', '/w/a')],
            automations: [owned('aut_1', 'p1', '/w/a')],
        });
        const plan = planPathRemoval(indexProjectPaths(rows, 'linux'), '/w/a');
        expect(plan?.projects).toContainEqual({ id: 'p1', kind: 'remove' });
        expect(plan?.artifacts.map(row => row.id)).toEqual(['art_1', 'art_2']);
        expect(plan?.automations.map(row => row.id)).toEqual(['aut_1']);
    });

    it('ほかのパスが残るときは、そのパスのものと、消すセッションが作ったものだけを含める', () => {
        const rows = rowsOf({
            projects: [{ id: 'p1', worktree: '/w/a' }],
            sessions: [session('ses_1', 'p1', '/w/b'), session('ses_2', 'p1', '/w/b', 'ses_1')],
            artifacts: [
                owned('art_b', 'p1', '/w/b/x'),
                owned('art_child', 'p1', '/w/a', 'ses_2'),
                owned('art_a', 'p1', '/w/a'),
            ],
        });
        const plan = planPathRemoval(indexProjectPaths(rows, 'linux'), '/w/b');
        expect(plan?.projects).toEqual([{ id: 'p1', kind: 'keep' }]);
        expect(plan?.artifacts.map(row => row.id)).toEqual(['art_b', 'art_child']);
    });

    it('既知のパスに入らない成果物は、directory を行にする', () => {
        const rows = rowsOf({
            artifacts: [owned('art_deep', 'gone', 'D:\\w\\x\\deep'), owned('art_top', 'gone', 'd:/w/x/')],
        });
        const index = indexProjectPaths(rows, 'win32');
        expect([...index.entries.keys()]).toEqual(['d:/w/x']);
        expect(planPathRemoval(index, 'd:/w/x')?.artifacts).toHaveLength(2);
    });
});

describe('withDescendants', () => {
    it('子孫をたどり、循環していても終わる', () => {
        const children = childrenByParent([
            { id: 'b', parentId: 'a' },
            { id: 'c', parentId: 'b' },
            { id: 'a', parentId: 'c' },
            { id: 'z', parentId: null },
        ]);
        expect(withDescendants(children, ['a']).sort()).toEqual(['a', 'b', 'c']);
    });
});

describe('scratchFolderOf', () => {
    it('scratch- に UUID が続く ID だけからフォルダー名を取り出す', () => {
        const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';
        expect(scratchFolderOf(`scratch-${uuid}`)).toBe(uuid);
        expect(scratchFolderOf('scratch-..')).toBeNull();
        expect(scratchFolderOf(`x-scratch-${uuid}`)).toBeNull();
    });
});
