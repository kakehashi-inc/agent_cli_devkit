import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Accordion, AccordionDetails, AccordionSummary, Box, Typography } from '@mui/material';
import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { TOOL_GROUPS } from '../tools/index';
import { FeatureCardGrid } from './FeatureCardGrid';

// 最後に展開していた機能グループを次回の表示で復元するための保存キー（'' はすべて閉じた状態）
const EXPANDED_GROUP_STORAGE_KEY = 'tools.expandedGroup';

const loadInitialExpandedId = (): string | null => {
    const stored = window.localStorage.getItem(EXPANDED_GROUP_STORAGE_KEY);
    if (stored === '') return null;
    if (stored && TOOL_GROUPS.some(group => group.id === stored)) return stored;
    return TOOL_GROUPS[0]?.id ?? null;
};

/**
 * 開発ツールの一覧画面。機能グループごとにアコーディオンでまとめ、各機能をカードで選ぶ。
 * グループ名のすぐ横に、グループ共通の操作（対象ディレクトリの管理など）を置く。
 */
export const ToolsHome: React.FC = () => {
    const { t } = useTranslation();
    const [expandedId, setExpandedId] = useState<string | null>(loadInitialExpandedId);

    const handleChange = (id: string) => (_event: React.SyntheticEvent, isExpanded: boolean) => {
        const next = isExpanded ? id : null;
        setExpandedId(next);
        window.localStorage.setItem(EXPANDED_GROUP_STORAGE_KEY, next ?? '');
    };

    return (
        <Box sx={{ p: 3 }}>
            <Typography variant='h4' component='h1' sx={{ mb: 1 }}>
                {t('tools.title')}
            </Typography>
            <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
                {t('tools.desc')}
            </Typography>

            {TOOL_GROUPS.map(group => (
                <Accordion
                    key={group.id}
                    variant='outlined'
                    disableGutters
                    expanded={expandedId === group.id}
                    onChange={handleChange(group.id)}
                    sx={{ '&:before': { display: 'none' }, '& + &': { borderTop: 0 } }}
                >
                    {/* 見出しの行: グループ名（開閉のボタン）の直後に操作を置き、残りの幅は押すと開閉する領域にする。
                        操作をボタンの中に入れられないため、開閉のボタンとは並べて置く。 */}
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <AccordionSummary sx={{ flex: '0 1 auto', width: 'auto', minWidth: 0, pr: 2 }}>
                            <Typography variant='h6' component='h2'>
                                {t(group.labelKey)}
                            </Typography>
                        </AccordionSummary>
                        {group.HeaderAction && (
                            <Box sx={{ flexShrink: 0 }}>
                                <group.HeaderAction />
                            </Box>
                        )}
                        <Box
                            aria-hidden
                            onClick={event => handleChange(group.id)(event, expandedId !== group.id)}
                            sx={{
                                flexGrow: 1,
                                alignSelf: 'stretch',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                pr: 2,
                                cursor: 'pointer',
                            }}
                        >
                            <ExpandMoreIcon
                                sx={{
                                    color: 'action.active',
                                    transform: expandedId === group.id ? 'rotate(180deg)' : 'none',
                                    transition: theme => theme.transitions.create('transform'),
                                }}
                            />
                        </Box>
                    </Box>
                    <AccordionDetails sx={{ pt: 0 }}>
                        <FeatureCardGrid features={group.features} />
                    </AccordionDetails>
                </Accordion>
            ))}
        </Box>
    );
};
