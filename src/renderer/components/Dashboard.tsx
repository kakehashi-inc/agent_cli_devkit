import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Button, Chip, Typography, Accordion, AccordionSummary, AccordionDetails } from '@mui/material';
import {
    ExpandMore as ExpandMoreIcon,
    Handyman as ToolsIcon,
    SystemUpdateAlt as CliUpdateIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { AGENT_MODULES } from '../agents/index';
import { modulesByInstall } from '../agents/installOrder';
import { useAgentInstallStore } from '../store/useAgentInstallStore';
import { TOOLS_HOME_PATH } from '../tools/index';
import { CLI_UPDATE_PATH } from '../utils/paths';
import { FeatureCardGrid } from './FeatureCardGrid';

// 最後に展開していた agent をアプリ再起動後に復元するための保存キー。
// アプリ設定（settings.json）ではなく Electron 側の保存（localStorage）を使う。
// '' は「すべて閉じた状態で終了した」ことを表す。
const EXPANDED_AGENT_STORAGE_KEY = 'dashboard.expandedAgent';

const loadInitialExpandedId = (): string | null => {
    const stored = window.localStorage.getItem(EXPANDED_AGENT_STORAGE_KEY);
    if (stored === '') {
        return null;
    }
    if (stored && AGENT_MODULES.some(module => module.id === stored)) {
        return stored;
    }
    // 初回起動や保存値が無効な場合は先頭の agent を展開する
    return AGENT_MODULES[0]?.id ?? null;
};

/**
 * 起動時に表示されるダッシュボード。
 * agent（Claude / Codex / ...）ごとにアコーディオンでグループ化し、各機能をカードで選択する。
 * アコーディオンは排他展開（1 つ開くと他が閉じる）で、最後の展開状態を次回起動時に復元する。
 * タイトルのすぐ横に、開発ツールと CLIアップデートへのボタンを置く。
 * 入っていない agent のグループも表示し、入っているグループの後ろに並べて、グループ名の横に未インストールであることを示す。
 */
export const Dashboard: React.FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [expandedId, setExpandedId] = useState<string | null>(loadInitialExpandedId);
    const installed = useAgentInstallStore(state => state.installed);
    const modules = modulesByInstall(installed);

    const handleAccordionChange = (id: string) => (_event: React.SyntheticEvent, isExpanded: boolean) => {
        const next = isExpanded ? id : null;
        setExpandedId(next);
        window.localStorage.setItem(EXPANDED_AGENT_STORAGE_KEY, next ?? '');
    };

    return (
        <Box sx={{ p: 3 }}>
            <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                <Typography variant='h4' component='h1' sx={{ mr: 0.5 }}>
                    {t('dashboard.title')}
                </Typography>
                <Button variant='outlined' startIcon={<ToolsIcon />} onClick={() => navigate(TOOLS_HOME_PATH)}>
                    {t('tools.open')}
                </Button>
                <Button variant='outlined' startIcon={<CliUpdateIcon />} onClick={() => navigate(CLI_UPDATE_PATH)}>
                    {t('nav.cliUpdate')}
                </Button>
            </Box>

            {modules.map(module => (
                <Accordion
                    key={module.id}
                    variant='outlined'
                    disableGutters
                    expanded={expandedId === module.id}
                    onChange={handleAccordionChange(module.id)}
                    sx={{ '&:before': { display: 'none' }, '& + &': { borderTop: 0 } }}
                >
                    <AccordionSummary
                        expandIcon={<ExpandMoreIcon />}
                        sx={{ '& .MuiAccordionSummary-content': { alignItems: 'center', gap: 1.5 } }}
                    >
                        <Typography variant='h6' component='h2'>
                            {t(module.dashboardLabelKey ?? module.labelKey)}
                        </Typography>
                        {installed?.[module.id] === false && (
                            <Chip size='small' variant='outlined' label={t('dashboard.notInstalled')} />
                        )}
                    </AccordionSummary>
                    <AccordionDetails sx={{ pt: 0 }}>
                        <FeatureCardGrid features={module.features} />
                    </AccordionDetails>
                </Accordion>
            ))}
        </Box>
    );
};
