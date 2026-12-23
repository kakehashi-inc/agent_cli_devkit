import { entriesResolver, inTempDirs, type CleanupResolver } from '../common/cleanup/resolvedCleanup';

// agy 1.6.2 が OS の一時フォルダに作るファイルとフォルダーのうち、名前から agy のものと分かるもの。
// 末尾の数字は、作るときに付ける 32 ビットの乱数の 10 進表記。
const TEMP_ENTRIES: readonly RegExp[] = [
    // 書き込みを禁じたコマンドの作業場所
    /^antigravity-cli-ro-\d{1,10}$/,
    /^antigravity-ro-sandbox-\d{1,10}$/,
    // コマンドを隔離する仕組みの作業場所
    /^exebox-(?:curl|escape)-\d{1,10}$/,
    // 通信を中継するときの証明書
    /^proxy_cert_\d{1,10}\.pem$/,
    /^agy-plugin-cli-ca-\d{1,10}\.pem$/,
    // 外部のエディターで編集する入力
    /^antigravity-prompt-\d{1,10}\.txt$/,
    // プロジェクトの取り込み
    /^antigravity_download_\d{1,10}\.zip$/,
    /^jetski_import_\d{1,10}$/,
    // ブラウザの録画の作業場所
    /^agy_browser_recordings_.+_\d{1,10}$/,
    // 言語サーバーのキャッシュ
    /^jetski-tsserver-cache-\d{1,10}$/,
];

/** OS の一時フォルダの直下の名前が、agy の作った一時ファイルかフォルダーのものか。 */
export function isAgyTempName(name: string): boolean {
    return TEMP_ENTRIES.some(pattern => pattern.test(name));
}

/** OS の一時フォルダの直下にある、agy の一時ファイルとフォルダー。 */
export const resolveAgyTempFiles: CleanupResolver = entriesResolver(inTempDirs, isAgyTempName);
