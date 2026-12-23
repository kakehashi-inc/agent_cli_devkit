import { stripVTControlCharacters } from 'util';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { wslCliTest } from '../../../shared/agents/wsl';
import type { CliUpdateEnvironment, CliUpdateItem, CliUpdateOutcome } from '../../../shared/cliUpdate/types';
import { parseVersion } from '../../../shared/cliUpdate/version';
import type { AgentCliRunner, CliRunResult } from '../common/cli/AgentCliRunner';
import type { WslDetector } from '../common/wsl/WslDetector';
import type { CliUpdateSpec } from './CliUpdateSpec';

const VERSION_TIMEOUT_MS = 30_000;
// ダウンロードとインストールを含む更新の上限
const UPDATE_TIMEOUT_MS = 15 * 60_000;
// 1 つの環境で同時に確認する CLI の数（wsl.exe を同時に多く起動しない）
const CHECK_CONCURRENCY = 3;
// 画面へ渡す CLI の出力の上限（末尾を残す）
const MAX_OUTPUT_CHARS = 4000;
// カーソルを行頭へ戻す制御文字（途中経過を同じ行に上書きするときに使われる）
const CURSOR_TO_LINE_START = new RegExp(`${String.fromCharCode(27)}\\[(?:\\d*G|\\d{3,}D)`, 'g');

/** ホスト OS の表示名。 */
function nativeLabel(): string {
    if (process.platform === 'win32') return 'Windows';
    if (process.platform === 'darwin') return 'macOS';
    return 'Linux';
}

/** CLI の出力から、装飾の制御文字と、同じ行に上書きされた途中経過を除く。 */
export function cleanOutput(text: string): string {
    return stripVTControlCharacters(text.replace(CURSOR_TO_LINE_START, '\r'))
        .split(/\r?\n/)
        .map(line => line.trimEnd())
        .map(line => line.slice(line.lastIndexOf('\r') + 1))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(-MAX_OUTPUT_CHARS);
}

/** 標準出力と標準エラー出力をまとめて整える。 */
function outputOf(result: CliRunResult): string {
    return cleanOutput([result.stdout, result.stderr].filter(text => text.trim().length > 0).join('\n'));
}

function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// `--version` の結果。version は読み取れなければ null
interface InstalledVersion {
    line: string;
    version: string | null;
    result: CliRunResult;
}

/**
 * agent CLI の版の確認と更新を、ホスト OS と WSL distro で行う。
 * 更新は CLI 自身の更新コマンドで行い、その前後の `--version` で版が変わったかを確かめる
 * （導入方法によっては、更新コマンドが何もせずに成功を返すため）。
 */
export class CliUpdateService {
    // 更新中の CLI（環境と agent の組）
    private readonly updating = new Set<string>();

    constructor(
        private readonly detector: WslDetector,
        private readonly runner: AgentCliRunner,
        private readonly specs: readonly CliUpdateSpec[],
        private readonly fetchText: (url: string) => Promise<string>
    ) {}

    /** ホスト OS と、対象の CLI が 1 つでも入っている WSL distro を返す。refresh なら検出し直す。 */
    async getEnvironments(refresh = false): Promise<CliUpdateEnvironment[]> {
        if (refresh) {
            this.detector.invalidate();
            this.runner.invalidate();
        }
        const anyCli = this.specs.map(spec => `( ${wslCliTest(spec.command)} )`).join(' || ');
        const distros = await this.detector.getDistrosWithTest(anyCli);
        return [
            { env: { kind: 'native' }, label: nativeLabel() },
            ...distros.map(({ distro }): CliUpdateEnvironment => ({ env: { kind: 'wsl', distro }, label: distro })),
        ];
    }

    private async installedVersion(env: AgentEnvironment, spec: CliUpdateSpec): Promise<InstalledVersion> {
        const result = await this.runner.run(env, spec.command, ['--version'], VERSION_TIMEOUT_MS);
        const line = result.stdout.trim().split(/\r?\n/)[0] ?? '';
        return { line, version: result.ok ? parseVersion(line) : null, result };
    }

    /** CLI 1 つを確認する。環境に入っていないか、対象の CLI でなければ null。 */
    private async checkOne(env: AgentEnvironment, spec: CliUpdateSpec): Promise<CliUpdateItem | null> {
        if (!(await this.runner.resolveCli(env, spec.command))) return null;
        const { line, version: current, result } = await this.installedVersion(env, spec);
        const item = { agentId: spec.id, commandLine: [spec.command, ...spec.updateArgs].join(' ') };
        if (current === null) return { ...item, current: null, latest: null, detail: outputOf(result) };
        if (spec.accepts && !spec.accepts(line)) return null;
        try {
            const { detector, runner, fetchText } = this;
            const text = await spec.latest({ env, current, runner, detector, fetchText });
            const latest = parseVersion(text);
            if (latest === null) throw new Error('No version was found in the response');
            return { ...item, current, latest, detail: '' };
        } catch (error) {
            return { ...item, current, latest: null, detail: messageOf(error) };
        }
    }

    /** 環境に入っている CLI を、対象の一覧の順に確認する。 */
    async check(env: AgentEnvironment): Promise<CliUpdateItem[]> {
        const items: (CliUpdateItem | null)[] = this.specs.map(() => null);
        let next = 0;
        const worker = async () => {
            while (next < this.specs.length) {
                const index = next;
                next += 1;
                items[index] = await this.checkOne(env, this.specs[index]);
            }
        };
        await Promise.all(Array.from({ length: CHECK_CONCURRENCY }, worker));
        return items.filter((item): item is CliUpdateItem => item !== null);
    }

    /** CLI 自身の更新コマンドを実行し、前後の版から結果を判定する。同じ CLI の更新中は例外を投げる。 */
    async update(env: AgentEnvironment, agentId: string): Promise<CliUpdateOutcome> {
        const spec = this.specs.find(candidate => candidate.id === agentId);
        if (!spec) throw new Error(`Unknown agent: ${agentId}`);
        const key = JSON.stringify([env.kind, env.distro ?? '', agentId]);
        if (this.updating.has(key)) throw new Error(`${spec.command} is already being updated`);
        this.updating.add(key);
        try {
            const { version: from } = await this.installedVersion(env, spec);
            const result = await this.runner.run(env, spec.command, [...spec.updateArgs], UPDATE_TIMEOUT_MS);
            // 更新で実行ファイルの場所が変わることがあるため、解決し直してから版を読む
            this.runner.invalidate();
            const after = await this.installedVersion(env, spec);
            const to = after.version;
            const output = outputOf(result);
            if (!result.ok) return { status: 'failed', from, to, output };
            if (to === null) {
                return { status: 'failed', from, to, output: cleanOutput(`${output}\n${outputOf(after.result)}`) };
            }
            return { status: to === from ? 'unchanged' : 'updated', from, to, output };
        } finally {
            this.updating.delete(key);
        }
    }
}
