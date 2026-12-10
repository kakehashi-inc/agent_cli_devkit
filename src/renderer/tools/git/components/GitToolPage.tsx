import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, Divider, Paper, Typography } from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import type { GitTargetDirs, GitToolEnvironment } from '@shared/tools/git/types';
import { useAgentEnvironments } from '../../../components/agent/useAgentEnvironments';
import { getEnvDirs } from '../targetDirs';

// 環境の一覧の取得（useAgentEnvironments へ渡すため、参照が変わらないように一度だけ作る）
const environmentsApi = {
    getEnvironments: (refresh?: boolean) => window.agentCliDevkit.gitTools.getEnvironments(refresh),
};

export interface GitSectionProps {
    environment: GitToolEnvironment;
    // その環境に登録された探索対象ディレクトリ
    registeredRoots: string[];
}

export interface GitPageContext {
    environments: GitToolEnvironment[];
    // 環境ごとのセクションを、native → WSL の順に縦に並べる
    renderSections: (render: (props: GitSectionProps) => React.ReactNode) => React.ReactNode;
}

/** 環境の表示名（WSL は「WSL: <distro>」）。 */
export function useEnvLabel() {
    const { t } = useTranslation();
    return useCallback(
        (environment: GitToolEnvironment) =>
            environment.env.kind === 'wsl' ? t('gitTools.env.wsl', { distro: environment.label }) : environment.label,
        [t]
    );
}

/**
 * Git支援の各機能の画面の枠。タイトルと説明、右端に環境の再取得を置き、
 * 環境ごとのセクションを並べる手段を children に渡す。
 */
export const GitToolPage: React.FC<{
    titleKey: string;
    descKey: string;
    children: (context: GitPageContext) => React.ReactNode;
}> = ({ titleKey, descKey, children }) => {
    const { t } = useTranslation();
    const envLabel = useEnvLabel();
    const { environments, loading, refreshing, loadFailed, load } = useAgentEnvironments(
        'git-tools',
        environmentsApi,
        'Failed to load git tool environments:'
    );
    const [dirs, setDirs] = useState<GitTargetDirs | null>(null);

    useEffect(() => {
        let active = true;
        void window.agentCliDevkit.gitTools
            .readTargetDirs()
            .then(value => active && setDirs(value))
            .catch(error => {
                console.error('Failed to read target directories:', error);
                if (active) setDirs({ native: [], wsl: {} });
            });
        return () => {
            active = false;
        };
    }, []);

    const renderSections = (render: (props: GitSectionProps) => React.ReactNode) => {
        const section = (environment: GitToolEnvironment) => (
            <Paper key={environment.key} variant='outlined' sx={{ p: 2, mb: 3 }}>
                <Typography variant='h6' component='h2' sx={{ mb: 1.5 }}>
                    {envLabel(environment)}
                </Typography>
                {environment.gitAvailable ? (
                    render({ environment, registeredRoots: dirs ? getEnvDirs(dirs, environment) : [] })
                ) : (
                    <Alert severity='warning'>{t('gitTools.env.gitMissing')}</Alert>
                )}
            </Paper>
        );
        const native = environments.filter(item => item.env.kind === 'native');
        const wsl = environments.filter(item => item.env.kind === 'wsl');
        return (
            <>
                {native.map(section)}
                {wsl.length > 0 && (
                    <>
                        {native.length > 0 && <Divider sx={{ mb: 3 }} />}
                        {wsl.map(section)}
                    </>
                )}
            </>
        );
    };

    return (
        <Box sx={{ p: 3 }}>
            <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 }}>
                <Box>
                    <Typography variant='h4' component='h1' sx={{ mb: 1 }}>
                        {t(titleKey)}
                    </Typography>
                    <Typography variant='body2' color='text.secondary'>
                        {t(descKey)}
                    </Typography>
                </Box>
                <Button
                    variant='outlined'
                    startIcon={<RefreshIcon />}
                    disabled={refreshing}
                    onClick={() => void load(true)}
                    sx={{ flexShrink: 0 }}
                >
                    {t('common.refresh')}
                </Button>
            </Box>

            {loading || dirs === null ? (
                <Typography>{t('common.loading')}</Typography>
            ) : loadFailed ? (
                <Alert severity='error'>{t('common.environmentsError')}</Alert>
            ) : (
                children({ environments, renderSections })
            )}
        </Box>
    );
};
