import { existsSync } from 'fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentEnvironment } from '../../../shared/agents/types';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import { OpenCodeSessionCleanup } from './OpenCodeSessionCleanup';
import { createCurrentDatabase, createTestHome, type TestHome } from './openCodeTestHome';

const ENV: AgentEnvironment = { kind: 'native' };
let home: TestHome;

/** データベースのセッションを一覧し、親と子を消す、CLI の代わり。failing のセッションは消せない。 */
function fakeRunner(failing: readonly string[] = []): AgentCliRunner {
    const ok = (stdout = '') => ({ ok: true, exitCode: 0, stdout, stderr: '' });
    const runner = {
        checkCli: async () => ({ available: true, version: '2.6.7' }),
        run: async (_env: AgentEnvironment, _cli: string, args: string[]) => {
            if (args[0] === 'api') {
                const roots = home.values('SELECT id FROM session_v2 WHERE parent_id IS NULL ORDER BY id');
                return ok(JSON.stringify({ data: roots.map(id => ({ id, title: id, time: { updated: 1 } })) }));
            }
            if (failing.includes(args[2])) return { ok: false, exitCode: 1, stdout: '', stderr: 'locked' };
            home.exec(`DELETE FROM session_v2 WHERE id='${args[2]}' OR parent_id='${args[2]}'`);
            return ok();
        },
    };
    return runner as unknown as AgentCliRunner;
}

const artifactPath = (id: string) => home.path(`.local/share/opencode/artifacts/${id}`);

beforeEach(() => {
    home = createTestHome();
    createCurrentDatabase(home);
    home.exec(`
INSERT INTO project VALUES ('p1', '/w/a');
INSERT INTO session_v2 VALUES ('ses_1', 'p1', NULL, '/w/a', ''), ('ses_child', 'p1', 'ses_1', '/w/a', ''),
    ('ses_2', 'p1', NULL, '/w/a', '');
INSERT INTO artifact VALUES ('art_1', 'p1', 'ses_child', '/w/a'), ('art_2', 'p1', 'ses_2', '/w/a'), ('art_3', 'p1', NULL, '/w/a');
INSERT INTO automation VALUES ('aut_1', 'p1', 'ses_1', '/w/a'), ('aut_2', 'p1', 'ses_2', '/w/a');
INSERT INTO blob_v2 VALUES ('blob_1', 'ses_1', 'hash1'), ('blob_2', 'ses_2', 'hash2');
INSERT INTO kv VALUES ('push:session:ses_1', '{}'), ('push:session:ses_2', '{}');
`);
    for (const id of ['art_1', 'art_2', 'art_3']) home.write(`${artifactPath(id)}/index.html`);
    home.write(home.path('.local/share/opencode/blobs/hash1'), { readOnly: true });
    home.write(home.temp('opencode/images/ses_child/image.png'));
});

afterEach(() => {
    vi.restoreAllMocks();
    home.dispose();
});

describe('OpenCodeSessionCleanup', () => {
    it('消したセッションと、一覧に無い子孫に付随するものを片付け、ほかのセッションのものを残す', async () => {
        const cleanup = new OpenCodeSessionCleanup(fakeRunner(), home.detector);
        const failedPaths: string[] = [];
        expect(await cleanup.remove(ENV, ['ses_1 [ses_1]'], [], failedPaths)).toEqual([]);
        expect(failedPaths).toEqual([]);
        expect(home.values('SELECT id FROM artifact ORDER BY id')).toEqual(['art_2', 'art_3']);
        expect(home.values('SELECT id FROM automation')).toEqual(['aut_2']);
        expect(home.values('SELECT id FROM blob_v2')).toEqual(['blob_2']);
        expect(home.values('SELECT key FROM kv')).toEqual(['push:session:ses_2']);
        expect(existsSync(artifactPath('art_1'))).toBe(false);
        expect(existsSync(artifactPath('art_2'))).toBe(true);
        expect(existsSync(home.path('.local/share/opencode/blobs/hash1'))).toBe(false);
        expect(existsSync(home.temp('opencode/images/ses_child'))).toBe(false);
    });

    it('残るセッションの状態・通知・記録のどれも使わない指示の内容だけを消す', async () => {
        const hash = (digit: string) => digit.repeat(64);
        const contents = ['1', '2', '3', '4', '5', '6'].map(digit => `('${hash(digit)}', '"text"')`);
        home.exec(`
INSERT INTO instruction_blob VALUES ${contents.join(', ')};
INSERT INTO instruction_state VALUES
    ('ses_1', '{"a":"${hash('1')}"}', '{"a":"${hash('1')}","b":"${hash('2')}"}'),
    ('ses_2', '{"a":"${hash('2')}"}', '{"a":"${hash('3')}"}');
INSERT INTO session_message VALUES
    ('msg_1', 'ses_2', 'system', '{"metadata":{"instructionDelta":{"a":"${hash('4')}"}}}');
INSERT INTO event_sequence VALUES ('ses_2', 1);
INSERT INTO event VALUES ('evt_1', 'ses_2', 'session.forked.2', '{"instructions":{"a":"${hash('5')}"}}');
`);
        const cleanup = new OpenCodeSessionCleanup(fakeRunner(), home.detector);
        expect(await cleanup.remove(ENV, ['ses_1 [ses_1]'], [])).toEqual([]);
        expect(home.values('SELECT hash FROM instruction_blob ORDER BY hash')).toEqual(['2', '3', '4', '5'].map(hash));
    });

    it('CLI が消せなかったセッションに付随するものには触れない', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const cleanup = new OpenCodeSessionCleanup(fakeRunner(['ses_1']), home.detector);
        expect(await cleanup.remove(ENV, 'all', [])).toEqual(['ses_1 [ses_1]']);
        expect(home.values('SELECT id FROM artifact ORDER BY id')).toEqual(['art_1', 'art_3']);
        expect(existsSync(artifactPath('art_1'))).toBe(true);
        expect(existsSync(home.temp('opencode/images/ses_child'))).toBe(true);
    });

    it('一覧に無い名前は消せなかったものとして返す', async () => {
        const cleanup = new OpenCodeSessionCleanup(fakeRunner(), home.detector);
        expect(await cleanup.remove(ENV, ['gone [ses_9]', 'no id'], [])).toEqual(['gone [ses_9]', 'no id']);
    });
});
