import { net } from 'electron';

const TIMEOUT_MS = 15_000;

/** URL の本文を返す（OS のプロキシ設定に従う）。HTTP のエラー・通信の失敗・時間切れは例外にする。 */
export async function fetchText(url: string): Promise<string> {
    const response = await net.fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${new URL(url).host}`);
    return response.text();
}
