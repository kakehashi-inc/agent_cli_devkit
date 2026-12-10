import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Card, CardActionArea, CardContent, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import type { AgentFeature } from '../agents/types';

/**
 * 機能をカードで並べ、クリックでその画面へ移る。幅に応じて 1〜3 列にする。
 * アイコンを左・テキストを右に置く横並びのレイアウトで、縦方向をコンパクトに保つ。
 */
export const FeatureCardGrid: React.FC<{ features: AgentFeature[] }> = ({ features }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr' },
                gap: 1.5,
            }}
        >
            {features.map(feature => (
                <Card key={feature.path} variant='outlined' sx={{ height: '100%' }}>
                    <CardActionArea
                        onClick={() => navigate(feature.path)}
                        sx={{ height: '100%', alignItems: 'stretch' }}
                    >
                        <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
                                <Box
                                    sx={{
                                        width: 40,
                                        height: 40,
                                        borderRadius: 1.5,
                                        flexShrink: 0,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        bgcolor: feature.color,
                                        color: '#fff',
                                    }}
                                >
                                    <feature.Icon sx={{ fontSize: 24 }} />
                                </Box>
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography variant='h6' sx={{ mb: 0.25, lineHeight: 1.3 }}>
                                        {t(feature.navKey)}
                                    </Typography>
                                    <Typography variant='body2' color='text.secondary'>
                                        {t(feature.descKey)}
                                    </Typography>
                                </Box>
                            </Box>
                        </CardContent>
                    </CardActionArea>
                </Card>
            ))}
        </Box>
    );
};
