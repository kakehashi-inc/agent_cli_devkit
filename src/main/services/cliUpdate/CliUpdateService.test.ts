import { describe, expect, it, vi } from 'vitest';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { CODEX_CLI_UPDATE } from '../codex/codexCliUpdate';
import type { AgentCliRunner, CliRunResult } from '../common/cli/AgentCliRunner';
import type { WslDetector } from '../common/wsl/WslDetector';
import { GROK_CLI_UPDATE } from '../grok/grokCliUpdate';
import { OPENCODE_CLI_UPDATE } from '../opencode/openCodeCliUpdate';
import { cleanOutput, CliUpdateService } from './CliUpdateService';
import type { CliUpdateSpec } from './CliUpdateSpec';

const NATIVE: AgentEnvironment = { kind: 'native' };
const ok = (stdout: string): CliRunResult => ({ ok: true, exitCode: 0, stdout, stderr: '' });
const failed = (stderr: string): CliRunResult => ({ ok: false, exitCode: 1, stdout: '', stderr });

const FAKE_SPEC: CliUpdateSpec = { id: 'fake', command: 'fake', updateArgs: ['update'], latest: async () => '1.1.0\n' };

/** `<cli> <args>` ごとに、呼ばれた順の結果を返す実行基盤（最後の結果は繰り返す）。 */
function runnerOf(results: Record<string, CliRunResult[]>): AgentCliRunner {
    const queues = new Map(Object.entries(results).map(([key, list]) => [key, [...list]]));
    return {
        resolveCli: async (_env: AgentEnvironment, cli: string) =>
            [...queues.keys()].some(key => key.startsWith(`${cli} `)),
        run: async (_env: AgentEnvironment, cli: string, args: string[]) => {
            const queue = queues.get([cli, ...args].join(' '));
            if (!queue) throw new Error(`unexpected command: ${cli} ${args.join(' ')}`);
            return queue.length > 1 ? (queue.shift() as CliRunResult) : queue[0];
        },
        invalidate: vi.fn(),
    } as unknown as AgentCliRunner;
}

const serviceOf = (
    specs: CliUpdateSpec[],
    results: Record<string, CliRunResult[]>,
    fetchText: (url: string) => Promise<string> = async () => ''
) => new CliUpdateService({} as WslDetector, runnerOf(results), specs, fetchText);

describe('CliUpdateService.check', () => {
    it('入っている版と最新版を返し、入っていない CLI は除く', async () => {
        const missing: CliUpdateSpec = { ...FAKE_SPEC, id: 'missing', command: 'missing' };
        const service = serviceOf([missing, FAKE_SPEC], { 'fake --version': [ok('fake 1.0.0\n')] });
        expect(await service.check(NATIVE)).toEqual([
            { agentId: 'fake', commandLine: 'fake update', current: '1.0.0', latest: '1.1.0', detail: '' },
        ]);
    });

    it('最新版を取得できなければ理由を付ける', async () => {
        const spec: CliUpdateSpec = { ...FAKE_SPEC, latest: () => Promise.reject(new Error('HTTP 503')) };
        const [item] = await serviceOf([spec], { 'fake --version': [ok('1.0.0')] }).check(NATIVE);
        expect(item).toMatchObject({ current: '1.0.0', latest: null, detail: 'HTTP 503' });
    });

    it('入っている版を取得できなければ CLI の出力を付ける', async () => {
        const [item] = await serviceOf([FAKE_SPEC], { 'fake --version': [failed('broken')] }).check(NATIVE);
        expect(item).toMatchObject({ current: null, latest: null, detail: 'broken' });
    });

    it('Codex は 1 つ目の配信元で取得できなければ 2 つ目を使う', async () => {
        const fetchText = vi.fn(async (url: string) => {
            if (url.includes('releases.openai.com')) throw new Error('HTTP 500');
            return JSON.stringify({ tag_name: 'rust-v0.180.0' });
        });
        const service = serviceOf([CODEX_CLI_UPDATE], { 'codex --version': [ok('codex-cli 0.179.0')] }, fetchText);
        expect((await service.check(NATIVE))[0]).toMatchObject({ current: '0.179.0', latest: '0.180.0' });
        expect(fetchText).toHaveBeenCalledTimes(2);
    });

    it('Grok は CLI 自身の確認結果を使う', async () => {
        const service = serviceOf([GROK_CLI_UPDATE], {
            'grok --version': [ok('grok 1.0.112 (87734434fd21)')],
            'grok update --check --json': [
                ok('{"currentVersion":"1.0.112","latestVersion":"1.0.116","updateAvailable":true,"error":null}'),
            ],
        });
        expect((await service.check(NATIVE))[0]).toMatchObject({ current: '1.0.112', latest: '1.0.116' });
    });

    it('OpenCode 2 以外の opencode は対象にしない', async () => {
        const service = serviceOf([OPENCODE_CLI_UPDATE], { 'opencode --version': [ok('1.0.142')] });
        expect(await service.check(NATIVE)).toEqual([]);
    });
});

describe('CliUpdateService.update', () => {
    it('版が変われば updated', async () => {
        const service = serviceOf([FAKE_SPEC], {
            'fake --version': [ok('1.0.0'), ok('1.1.0')],
            'fake update': [ok('done')],
        });
        expect(await service.update(NATIVE, 'fake')).toEqual({
            status: 'updated',
            from: '1.0.0',
            to: '1.1.0',
            output: 'done',
        });
    });

    it('成功しても版が変わらなければ unchanged', async () => {
        const service = serviceOf([FAKE_SPEC], {
            'fake --version': [ok('1.0.0')],
            'fake update': [ok('managed by Homebrew')],
        });
        expect(await service.update(NATIVE, 'fake')).toMatchObject({
            status: 'unchanged',
            output: 'managed by Homebrew',
        });
    });

    it('直前の版を取得できなくても更新し、直後の版を取得できれば updated', async () => {
        const service = serviceOf([FAKE_SPEC], {
            'fake --version': [failed('broken'), ok('1.1.0')],
            'fake update': [ok('done')],
        });
        expect(await service.update(NATIVE, 'fake')).toEqual({
            status: 'updated',
            from: null,
            to: '1.1.0',
            output: 'done',
        });
    });

    it('コマンドの失敗と、更新後に起動できない場合は failed', async () => {
        const commandFailed = serviceOf([FAKE_SPEC], {
            'fake --version': [ok('1.0.0')],
            'fake update': [failed('network error')],
        });
        expect(await commandFailed.update(NATIVE, 'fake')).toMatchObject({ status: 'failed', output: 'network error' });
        const broken = serviceOf([FAKE_SPEC], {
            'fake --version': [ok('1.0.0'), failed('cannot start')],
            'fake update': [ok('done')],
        });
        expect(await broken.update(NATIVE, 'fake')).toMatchObject({
            status: 'failed',
            to: null,
            output: 'done\ncannot start',
        });
    });

    it('同じ CLI の更新中は 2 つ目を始めない', async () => {
        const service = serviceOf([FAKE_SPEC], { 'fake --version': [ok('1.0.0')], 'fake update': [ok('')] });
        const first = service.update(NATIVE, 'fake');
        await expect(service.update(NATIVE, 'fake')).rejects.toThrow('already being updated');
        await first;
        await expect(service.update(NATIVE, 'fake')).resolves.toBeDefined();
    });
});

describe('cleanOutput', () => {
    it('色と、上書きされた途中経過を除く', () => {
        expect(cleanOutput('\u001b[32mUpdating\u001b[0m\r\n10%\r50%\r100%\n\n\n\nDone  \n')).toBe(
            'Updating\n100%\n\nDone'
        );
    });

    it('カーソルを行頭へ戻して上書きされた途中経過を除く', () => {
        expect(
            cleanOutput('Start\n| Upgrading\u001b[999D\u001b[J/ Upgrading.\u001b[1G\u001b[JUpgrade complete\n')
        ).toBe('Start\nUpgrade complete');
    });
});
