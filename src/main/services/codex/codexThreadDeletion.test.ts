import { describe, expect, it } from 'vitest';
import { findRefusedThreads, planThreadDeletion, withDescendants, type ThreadRelations } from './codexThreadDeletion';

const relations = (value: Partial<ThreadRelations>): ThreadRelations => ({ references: [], links: [], ...value });

describe('withDescendants', () => {
    it('孫までたどり、循環しても終わる', () => {
        const links = [
            { parent: 'root', child: 'child' },
            { parent: 'child', child: 'grandchild' },
            { parent: 'grandchild', child: 'root' },
            { parent: 'other', child: 'otherChild' },
        ];
        expect([...withDescendants(['root'], links)].sort()).toEqual(['child', 'grandchild', 'root']);
    });
});

describe('findRefusedThreads', () => {
    it('集合の外から参照されているものと、それが参照するものを返す', () => {
        const references = [
            { from: 'outside', to: 'a' },
            { from: 'a', to: 'b' },
            { from: 'c', to: 'd' },
        ];
        expect([...findRefusedThreads(new Set(['a', 'b', 'c', 'd']), references)].sort()).toEqual(['a', 'b']);
    });
});

describe('planThreadDeletion', () => {
    it('サブエージェントとサイドチャットを含める', () => {
        const plan = planThreadDeletion(
            new Set(['root']),
            relations({
                references: [{ from: 'side', to: 'root' }],
                links: [
                    { parent: 'root', child: 'agent' },
                    { parent: 'root', child: 'side' },
                    { parent: 'side', child: 'sideAgent' },
                ],
            })
        );
        expect([...plan.targets].sort()).toEqual(['agent', 'root', 'side', 'sideAgent']);
        expect(plan.refused.size).toBe(0);
    });

    it('消さないセッションの子孫は、選ばれていなければ残す', () => {
        const plan = planThreadDeletion(
            new Set(['root', 'chosen']),
            relations({
                references: [{ from: 'fork', to: 'root' }],
                links: [
                    { parent: 'root', child: 'agent' },
                    { parent: 'root', child: 'chosen' },
                ],
            })
        );
        expect([...plan.targets]).toEqual(['chosen']);
        expect([...plan.refused]).toEqual(['root']);
    });

    it('子孫だけが参照されているときは、その子孫から先を残して親を消す', () => {
        const plan = planThreadDeletion(
            new Set(['root']),
            relations({
                references: [{ from: 'fork', to: 'agent' }],
                links: [
                    { parent: 'root', child: 'agent' },
                    { parent: 'agent', child: 'nested' },
                ],
            })
        );
        expect([...plan.targets]).toEqual(['root']);
        expect([...plan.refused]).toEqual(['agent']);
    });
});
