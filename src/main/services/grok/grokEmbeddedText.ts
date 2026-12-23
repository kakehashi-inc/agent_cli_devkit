import { createReadStream } from 'fs';
import type { AgentEnvironment } from '../../../shared/agents/types';
import type { WslDetector } from '../common/wsl/WslDetector';
import { shellQuote } from '../common/wsl/wslFileScripts';

// native でファイルを読む 1 回の大きさ。
const READ_CHUNK_BYTES = 4 * 1024 * 1024;
// distro のスクリプトの出力で、ファイルを最後まで調べたことを表す行。
const SCANNED_LINE = 'SCANNED';

/** ファイルを読み、texts のうち含まれるものを返す。 */
async function findInFile(path: string, texts: readonly string[]): Promise<Set<string>> {
    const found = new Set<string>();
    const overlap = Math.max(...texts.map(text => text.length)) - 1;
    let tail = Buffer.alloc(0);
    for await (const chunk of createReadStream(path, { highWaterMark: READ_CHUNK_BYTES })) {
        const data = Buffer.concat([tail, chunk as Buffer]);
        for (const text of texts) {
            if (!found.has(text) && data.includes(text, 0, 'latin1')) found.add(text);
        }
        if (found.size === texts.length) break;
        tail = data.subarray(Math.max(0, data.length - overlap));
    }
    return found;
}

/**
 * 実行ファイルに埋め込まれた英数字の文字列のうち、texts に含まれるものを返す。
 * 調べられなかったファイルが 1 つでもあれば null（含まれないことと区別する）。
 */
export async function findEmbeddedTexts(
    env: AgentEnvironment,
    detector: WslDetector,
    paths: readonly string[],
    texts: readonly string[]
): Promise<Set<string> | null> {
    if (texts.length === 0) return new Set();
    try {
        if (env.kind !== 'wsl') {
            const found = new Set<string>();
            for (const path of paths) for (const text of await findInFile(path, texts)) found.add(text);
            return found;
        }
        if (!env.distro) return null;
        const patterns = texts.map(text => `-e ${shellQuote(text)}`).join(' ');
        // grep は、見つからないときに 1、読めないときに 2 以上で終わる
        const script = paths
            .map(
                path =>
                    `if out=$(grep -a -o -F ${patterns} -- ${shellQuote(path)}) || [ $? -eq 1 ]; then ` +
                    `printf '%s\\n' "$out" | sort -u; echo ${SCANNED_LINE}; fi`
            )
            .join('\n');
        const lines = (await detector.runInDistro(env.distro, script)).toString('utf8').split(/\r?\n/);
        if (lines.filter(line => line === SCANNED_LINE).length !== paths.length) return null;
        return new Set(texts.filter(text => lines.includes(text)));
    } catch (error) {
        console.error(`Failed to scan the Grok executables (${JSON.stringify(env)}):`, error);
        return null;
    }
}
