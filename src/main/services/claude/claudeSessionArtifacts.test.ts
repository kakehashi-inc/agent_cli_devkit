import { describe, expect, it } from 'vitest';
import { knownSessionIn, removeHistoryLines, sessionOfTeamName, teamLeadSession } from './claudeSessionArtifacts';

const A = '11111111-aaaa-4aaa-8aaa-000000000001';
const B = '22222222-bbbb-4bbb-8bbb-000000000002';
const SAME_PREFIX = '11111111-cccc-4ccc-8ccc-000000000003';

describe('knownSessionIn', () => {
    it('名前に含まれる既知のセッション ID を小文字で返す', () => {
        const known = new Set([A]);
        expect(knownSessionIn(A.toUpperCase(), known)).toBe(A);
        expect(knownSessionIn(`${A}.txt`, known)).toBe(A);
        expect(knownSessionIn(`bridge-session-${A}.log`, known)).toBe(A);
    });

    it('既知でないものと、セッション ID の無い名前は undefined', () => {
        expect(knownSessionIn(B, new Set([A]))).toBeUndefined();
        expect(knownSessionIn('latest', new Set([A]))).toBeUndefined();
    });
});

describe('teamLeadSession', () => {
    it('リーダーのセッション ID を読み、読めなければ undefined', () => {
        expect(teamLeadSession(JSON.stringify({ leadSessionId: A.toUpperCase() }))).toBe(A);
        expect(teamLeadSession('{}')).toBeUndefined();
        expect(teamLeadSession('null')).toBeUndefined();
        expect(teamLeadSession('{')).toBeUndefined();
    });
});

describe('sessionOfTeamName', () => {
    it('先頭 8 桁が一致するセッションが 1 つだけのときに返す', () => {
        expect(sessionOfTeamName('session-11111111', new Set([A, B]))).toBe(A);
        expect(sessionOfTeamName('session-11111111', new Set([A, SAME_PREFIX]))).toBeUndefined();
        expect(sessionOfTeamName('my-team', new Set([A]))).toBeUndefined();
    });
});

describe('removeHistoryLines', () => {
    const line = (value: unknown) => `${JSON.stringify(value)}\n`;

    it('セッション ID の一致する行だけを取り除き、残りの内容を変えない', () => {
        const kept = [line({ display: 'b', sessionId: B }), line({ display: 'old', project: '/work' }), 'broken\r\n'];
        const text = [line({ display: 'a', sessionId: A }), ...kept, JSON.stringify({ sessionId: A })].join('');
        expect(removeHistoryLines(text, new Set([A]))).toEqual({ text: kept.join(''), removed: 2 });
    });

    it('一致する行が無ければ同じテキストを返す', () => {
        const text = line({ display: 'b', sessionId: B });
        expect(removeHistoryLines(text, new Set([A]))).toEqual({ text, removed: 0 });
    });
});
