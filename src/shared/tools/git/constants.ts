// 開発ツール「Git支援」の定数と IPC チャンネル

// 探索対象ディレクトリなどを保存するファイル（~/.agent_cli_devkit/tools/<group>.json）のグループ ID
export const GIT_TOOLS_GROUP_ID = 'git';

// 環境の鍵（GitToolEnvironment.key）
export const NATIVE_ENV_KEY = 'native';
export function wslEnvKey(distro: string): string {
    return `wsl:${distro}`;
}

export const GIT_TOOLS_CHANNELS = {
    GET_ENVIRONMENTS: 'git-tools:get-environments',
    READ_TARGET_DIRS: 'git-tools:read-target-dirs',
    WRITE_TARGET_DIRS: 'git-tools:write-target-dirs',
    CHECK_DIRS: 'git-tools:check-dirs',
    PICK_DIRECTORY: 'git-tools:pick-directory',
    SAVE_CSV: 'git-tools:save-csv',
    STATUS_SCAN: 'git-tools:status-scan',
    PULL_SCAN: 'git-tools:pull-scan',
    PULL_APPLY: 'git-tools:pull-apply',
    RESET_SCAN: 'git-tools:reset-scan',
    RESET_APPLY: 'git-tools:reset-apply',
    BRANCH_SCAN: 'git-tools:branch-scan',
    BRANCH_APPLY: 'git-tools:branch-apply',
    HISTORY_SCAN: 'git-tools:history-scan',
    COMMIT_SCAN: 'git-tools:commit-scan',
    COMMIT_APPLY: 'git-tools:commit-apply',
    PUSH_SCAN: 'git-tools:push-scan',
    PUSH_APPLY: 'git-tools:push-apply',
    REMOTE_SCAN: 'git-tools:remote-scan',
    REMOTE_APPLY: 'git-tools:remote-apply',
    MIRROR_CHECK_GH: 'git-tools:mirror-check-gh',
    MIRROR_TEMP_ROOT: 'git-tools:mirror-temp-root',
    MIRROR_RUN: 'git-tools:mirror-run',
    CANCEL: 'git-tools:cancel',
    PROGRESS: 'git-tools:progress',
} as const;
