import { entriesResolver, inTempDirs, type CleanupResolver } from '../common/cleanup/resolvedCleanup';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

// pi が OS の一時フォルダの直下に作るファイルとフォルダーの名前。
const TEMP_ENTRIES: readonly RegExp[] = [
    // モデルに全文を見せなかった出力（コマンド、codemode のスクリプト、MCP）と、codemode が表示した画像
    /^pi-(?:bash|powershell|output)-[0-9a-f]{16}\.log$/,
    /^pi-codemode-[0-9a-f]{16}\.(?:txt|png|jpg|gif|webp)$/,
    /^pi-mcp-[0-9a-f]{16}\.[0-9A-Za-z]{1,8}$/,
    // 貼り付けた画像と、WSL でクリップボードを読み書きするときの受け渡し
    new RegExp(`^pi-clipboard-${UUID}\\.(?:png|jpg|webp|gif)$`),
    new RegExp(`^pi-wsl-clip-${UUID}\\.(?:png|txt)$`),
    // 外部のエディターで編集する入力と、/share で送るセッションを置くフォルダー
    /^pi-(?:editor|share)-[0-9A-Za-z]{6}$/,
    // 描画の幅を超えた行があったときの記録
    /^pi-tui-crash\.log$/,
    // -e で指定した一時パッケージを ~/.pi/agent/tmp/extensions に置かない版の、一時パッケージの置き場所
    /^pi-extensions$/,
];

/** OS の一時フォルダの直下の名前が、pi の作った一時ファイルかフォルダーのものか。 */
export function isPiTempName(name: string): boolean {
    return TEMP_ENTRIES.some(pattern => pattern.test(name));
}

/** OS の一時フォルダの直下にある、pi の一時ファイルとフォルダー。 */
export const resolvePiTempFiles: CleanupResolver = entriesResolver(inTempDirs, isPiTempName);
