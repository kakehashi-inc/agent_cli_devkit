// 開発ツール「Git支援」の renderer 向けブリッジ
import { ipcRenderer } from 'electron';
import { GIT_TOOLS_CHANNELS as C } from '../../shared/tools/git/constants';
import type { GitToolsIpcApi } from '../../shared/tools/git/ipc';
import type { GitProgress } from '../../shared/tools/git/types';

export const gitToolsApi: GitToolsIpcApi = {
    getEnvironments: refresh => ipcRenderer.invoke(C.GET_ENVIRONMENTS, refresh),
    readTargetDirs: () => ipcRenderer.invoke(C.READ_TARGET_DIRS),
    writeTargetDirs: dirs => ipcRenderer.invoke(C.WRITE_TARGET_DIRS, dirs),
    checkDirs: (env, paths) => ipcRenderer.invoke(C.CHECK_DIRS, env, paths),
    pickDirectory: () => ipcRenderer.invoke(C.PICK_DIRECTORY),
    saveCsv: (defaultName, content) => ipcRenderer.invoke(C.SAVE_CSV, defaultName, content),
    status: {
        scan: request => ipcRenderer.invoke(C.STATUS_SCAN, request),
    },
    pull: {
        scan: request => ipcRenderer.invoke(C.PULL_SCAN, request),
        apply: request => ipcRenderer.invoke(C.PULL_APPLY, request),
    },
    reset: {
        scan: request => ipcRenderer.invoke(C.RESET_SCAN, request),
        apply: request => ipcRenderer.invoke(C.RESET_APPLY, request),
    },
    branch: {
        scan: request => ipcRenderer.invoke(C.BRANCH_SCAN, request),
        apply: request => ipcRenderer.invoke(C.BRANCH_APPLY, request),
    },
    history: {
        scan: request => ipcRenderer.invoke(C.HISTORY_SCAN, request),
    },
    commit: {
        scan: request => ipcRenderer.invoke(C.COMMIT_SCAN, request),
        apply: request => ipcRenderer.invoke(C.COMMIT_APPLY, request),
    },
    push: {
        scan: request => ipcRenderer.invoke(C.PUSH_SCAN, request),
        apply: request => ipcRenderer.invoke(C.PUSH_APPLY, request),
    },
    remote: {
        scan: request => ipcRenderer.invoke(C.REMOTE_SCAN, request),
        apply: request => ipcRenderer.invoke(C.REMOTE_APPLY, request),
    },
    mirror: {
        checkGh: () => ipcRenderer.invoke(C.MIRROR_CHECK_GH),
        getTempRoot: () => ipcRenderer.invoke(C.MIRROR_TEMP_ROOT),
        run: request => ipcRenderer.invoke(C.MIRROR_RUN, request),
    },
    cancel: runId => ipcRenderer.invoke(C.CANCEL, runId),
    onProgress: listener => {
        const handler = (_event: Electron.IpcRendererEvent, progress: GitProgress) => listener(progress);
        ipcRenderer.on(C.PROGRESS, handler);
        return () => {
            ipcRenderer.removeListener(C.PROGRESS, handler);
        };
    },
};
