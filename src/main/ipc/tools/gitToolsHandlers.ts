import { writeFile } from 'fs/promises';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import type { AgentEnvironment } from '../../../shared/agents/types';
import { GIT_TOOLS_CHANNELS, GIT_TOOLS_GROUP_ID } from '../../../shared/tools/git/constants';
import type {
    GitApplyRequest,
    GitBranchDeletion,
    GitCommitOptions,
    GitCommitSelection,
    GitHistoryOptions,
    GitMirrorRequest,
    GitPushSelection,
    GitRemoteChange,
    GitRepoRef,
    GitResetOptions,
    GitResetSelection,
    GitScanRequest,
    GitStatusOptions,
    GitTargetDirs,
} from '../../../shared/tools/git/types';
import type { WslDetector } from '../../services/common/wsl/WslDetector';
import { GitToolsService } from '../../services/tools/git/GitToolsService';
import { ToolTargetDirsStore } from '../../services/tools/ToolTargetDirsStore';

type NoOptions = Record<string, never>;

/** 開発ツール「Git支援」の IPC ハンドラを登録する。 */
export function registerGitToolsHandlers(detector: WslDetector, getMainWindow: () => BrowserWindow | null): void {
    const service = new GitToolsService(detector, getMainWindow);
    const store = new ToolTargetDirsStore(GIT_TOOLS_GROUP_ID);
    const C = GIT_TOOLS_CHANNELS;

    ipcMain.handle(C.GET_ENVIRONMENTS, (_, refresh?: boolean) => service.getEnvironments(refresh === true));
    ipcMain.handle(C.READ_TARGET_DIRS, () => store.read());
    ipcMain.handle(C.WRITE_TARGET_DIRS, (_, dirs: GitTargetDirs) => store.write(dirs));
    ipcMain.handle(C.CHECK_DIRS, (_, env: AgentEnvironment, paths: string[]) => service.checkDirs(env, paths));
    ipcMain.handle(C.PICK_DIRECTORY, async () => {
        const window = getMainWindow();
        const options: Electron.OpenDialogOptions = { properties: ['openDirectory'] };
        const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
        return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
    });
    ipcMain.handle(C.SAVE_CSV, async (_, defaultName: string, content: string) => {
        const window = getMainWindow();
        const options: Electron.SaveDialogOptions = {
            defaultPath: defaultName,
            filters: [{ name: 'CSV', extensions: ['csv'] }],
        };
        const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
        if (result.canceled || !result.filePath) return null;
        await writeFile(result.filePath, content, 'utf8');
        return result.filePath;
    });

    ipcMain.handle(C.STATUS_SCAN, (_, request: GitScanRequest<GitStatusOptions>) => service.scanStatus(request));
    ipcMain.handle(C.PULL_SCAN, (_, request: GitScanRequest<NoOptions>) => service.scanPull(request));
    ipcMain.handle(C.PULL_APPLY, (_, request: GitApplyRequest<GitRepoRef[]>) => service.applyPull(request));
    ipcMain.handle(C.RESET_SCAN, (_, request: GitScanRequest<GitResetOptions>) => service.scanReset(request));
    ipcMain.handle(C.RESET_APPLY, (_, request: GitApplyRequest<GitResetSelection>) => service.applyReset(request));
    ipcMain.handle(C.BRANCH_SCAN, (_, request: GitScanRequest<NoOptions>) => service.scanBranches(request));
    ipcMain.handle(C.BRANCH_APPLY, (_, request: GitApplyRequest<GitBranchDeletion[]>) =>
        service.applyBranches(request)
    );
    ipcMain.handle(C.HISTORY_SCAN, (_, request: GitScanRequest<GitHistoryOptions>) => service.scanHistory(request));
    ipcMain.handle(C.COMMIT_SCAN, (_, request: GitScanRequest<GitCommitOptions>) => service.scanCommit(request));
    ipcMain.handle(C.COMMIT_APPLY, (_, request: GitApplyRequest<GitCommitSelection>) => service.applyCommit(request));
    ipcMain.handle(C.PUSH_SCAN, (_, request: GitScanRequest<NoOptions>) => service.scanPush(request));
    ipcMain.handle(C.PUSH_APPLY, (_, request: GitApplyRequest<GitPushSelection>) => service.applyPush(request));
    ipcMain.handle(C.REMOTE_SCAN, (_, request: GitScanRequest<NoOptions>) => service.scanRemote(request));
    ipcMain.handle(C.REMOTE_APPLY, (_, request: GitApplyRequest<GitRemoteChange[]>) => service.applyRemote(request));
    ipcMain.handle(C.MIRROR_CHECK_GH, () => service.checkGh());
    ipcMain.handle(C.MIRROR_TEMP_ROOT, () => service.getMirrorTempRoot());
    ipcMain.handle(C.MIRROR_RUN, (_, request: GitMirrorRequest) => service.runMirror(request));
    ipcMain.handle(C.CANCEL, (_, runId: string) => service.cancel(runId));
}
