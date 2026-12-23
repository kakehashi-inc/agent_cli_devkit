import {
    AccountTree as BranchCleanupIcon,
    CloudDownload as PullIcon,
    CloudUpload as PushIcon,
    Commit as CommitIcon,
    ContentCopy as MirrorIcon,
    FactCheck as StatusIcon,
    History as HistoryIcon,
    RestartAlt as ResetIcon,
    SwapHoriz as RemoteIcon,
} from '@mui/icons-material';
import type { ToolGroup } from '../types';
import { TargetDirsButton } from './components/TargetDirsButton';
import { GitBranchCleanupView } from './views/GitBranchCleanupView';
import { GitCommitView } from './views/GitCommitView';
import { GitHistoryView } from './views/GitHistoryView';
import { GitMirrorView } from './views/GitMirrorView';
import { GitPullView } from './views/GitPullView';
import { GitPushView } from './views/GitPushView';
import { GitRemoteView } from './views/GitRemoteView';
import { GitResetView } from './views/GitResetView';
import { GitStatusView } from './views/GitStatusView';

// 開発ツール「Git支援」の機能グループ
export const gitToolGroup: ToolGroup = {
    id: 'git',
    labelKey: 'gitTools.group',
    HeaderAction: TargetDirsButton,
    features: [
        {
            path: '/tools/git/status',
            titleKey: 'gitTools.status.title',
            navKey: 'gitTools.nav.status',
            descKey: 'gitTools.nav.statusDesc',
            Icon: StatusIcon,
            color: '#5b8def',
            element: <GitStatusView />,
        },
        {
            path: '/tools/git/pull',
            titleKey: 'gitTools.pull.title',
            navKey: 'gitTools.nav.pull',
            descKey: 'gitTools.nav.pullDesc',
            Icon: PullIcon,
            color: '#3aa675',
            element: <GitPullView />,
        },
        {
            path: '/tools/git/reset',
            titleKey: 'gitTools.reset.title',
            navKey: 'gitTools.nav.reset',
            descKey: 'gitTools.nav.resetDesc',
            Icon: ResetIcon,
            color: '#d9534f',
            element: <GitResetView />,
        },
        {
            path: '/tools/git/branch-cleanup',
            titleKey: 'gitTools.branch.title',
            navKey: 'gitTools.nav.branch',
            descKey: 'gitTools.nav.branchDesc',
            Icon: BranchCleanupIcon,
            color: '#d98a3a',
            element: <GitBranchCleanupView />,
        },
        {
            path: '/tools/git/history',
            titleKey: 'gitTools.history.title',
            navKey: 'gitTools.nav.history',
            descKey: 'gitTools.nav.historyDesc',
            Icon: HistoryIcon,
            color: '#8a6df0',
            element: <GitHistoryView />,
        },
        {
            path: '/tools/git/commit',
            titleKey: 'gitTools.commit.title',
            navKey: 'gitTools.nav.commit',
            descKey: 'gitTools.nav.commitDesc',
            Icon: CommitIcon,
            color: '#2a9d9d',
            element: <GitCommitView />,
        },
        {
            path: '/tools/git/push',
            titleKey: 'gitTools.push.title',
            navKey: 'gitTools.nav.push',
            descKey: 'gitTools.nav.pushDesc',
            Icon: PushIcon,
            color: '#6b8e23',
            element: <GitPushView />,
        },
        {
            path: '/tools/git/remote',
            titleKey: 'gitTools.remote.title',
            navKey: 'gitTools.nav.remote',
            descKey: 'gitTools.nav.remoteDesc',
            Icon: RemoteIcon,
            color: '#c85f8d',
            element: <GitRemoteView />,
        },
        {
            path: '/tools/git/mirror',
            titleKey: 'gitTools.mirror.title',
            navKey: 'gitTools.nav.mirror',
            descKey: 'gitTools.nav.mirrorDesc',
            Icon: MirrorIcon,
            color: '#8d6e63',
            element: <GitMirrorView />,
        },
    ],
};
