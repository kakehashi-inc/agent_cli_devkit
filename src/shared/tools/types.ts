// ============================================================
// 開発ツール（agent 非依存の機能グループ）で共有する型
// ============================================================

// 環境ごとに登録した探索対象ディレクトリ（~/.agent_cli_devkit/tools/<group>.json の targetDirs）
export interface ToolTargetDirs {
    native: string[];
    // distro 名 → パスの一覧
    wsl: Record<string, string[]>;
}
