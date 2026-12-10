import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, LinearProgress, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Undo as UndoIcon } from '@mui/icons-material';
import { parseRootsText } from '../gitDisplay';
import type { GitRunState } from './useGitRun';

/**
 * 環境 1 つ分の入力と実行の枠。探索パス（登録済みの対象ディレクトリで初期化し、この画面の中だけで編集できる）、
 * 機能ごとの設定、開始のボタン、進捗と中止を並べ、その下に結果（children）を置く。
 * 確認した後に探索パスか設定を変えると、結果が古いことを示す（実行のボタンを無効にするため stale を children に渡す）。
 */
export const GitEnvSection: React.FC<{
    registeredRoots: string[];
    // 機能ごとの設定の入力
    options?: React.ReactNode;
    // 設定の値を表す文字列（変わったら結果を古いとみなす）
    optionsKey?: string;
    // 開始のボタンの文言（省略時は「チェック開始」）
    scanLabel?: string;
    // 設定の入力がそろっているか（false の間は開始のボタンを無効にする）
    canScan?: boolean;
    run: GitRunState;
    // 最後に確認したときの入力（未確認なら null）
    scannedKey: string | null;
    onScan: (roots: string[], inputKey: string) => void;
    children?: (stale: boolean) => React.ReactNode;
}> = ({ registeredRoots, options, optionsKey = '', scanLabel, canScan = true, run, scannedKey, onScan, children }) => {
    const { t } = useTranslation();
    const registeredText = registeredRoots.join('\n');
    const [text, setText] = useState(registeredText);

    // 対象ディレクトリの登録が変わったら、探索パスを登録内容に合わせ直す
    useEffect(() => setText(registeredText), [registeredText]);

    const roots = useMemo(() => parseRootsText(text), [text]);
    const inputKey = JSON.stringify([roots, optionsKey]);
    const stale = scannedKey !== null && scannedKey !== inputKey;
    const progress = run.progress;
    const percent = progress && progress.total > 0 ? (progress.done / progress.total) * 100 : undefined;

    return (
        <Box>
            {registeredRoots.length === 0 && (
                <Alert severity='info' sx={{ mb: 1.5 }}>
                    {t('gitTools.section.noTargetDirs')}
                </Alert>
            )}
            <TextField
                label={t('gitTools.section.rootsLabel')}
                value={text}
                onChange={event => setText(event.target.value)}
                multiline
                minRows={2}
                maxRows={8}
                fullWidth
                disabled={run.busy !== null}
                slotProps={{ input: { sx: { fontFamily: 'monospace', fontSize: '0.85rem' } } }}
            />
            {text !== registeredText && (
                <Button
                    size='small'
                    startIcon={<UndoIcon />}
                    onClick={() => setText(registeredText)}
                    disabled={run.busy !== null}
                    sx={{ mt: 0.5 }}
                >
                    {t('gitTools.section.resetRoots')}
                </Button>
            )}
            {options && <Box sx={{ mt: 1.5 }}>{options}</Box>}

            <Stack direction='row' spacing={2} sx={{ mt: 2, alignItems: 'center' }}>
                <Button
                    variant='contained'
                    disabled={run.busy !== null || roots.length === 0 || !canScan}
                    onClick={() => onScan(roots, inputKey)}
                    sx={{ flexShrink: 0 }}
                >
                    {scanLabel ?? t('gitTools.section.start')}
                </Button>
                {run.busy !== null && (
                    <>
                        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                            <LinearProgress
                                variant={percent === undefined ? 'indeterminate' : 'determinate'}
                                value={percent}
                            />
                            <Typography
                                variant='caption'
                                color='text.secondary'
                                noWrap
                                component='div'
                                sx={{ mt: 0.5 }}
                            >
                                {progress && progress.total > 0
                                    ? t('gitTools.section.progress', {
                                          done: progress.done,
                                          total: progress.total,
                                          current: progress.current,
                                      })
                                    : t('gitTools.section.discovering')}
                            </Typography>
                        </Box>
                        <Tooltip title={run.busy === 'apply' ? t('gitTools.section.stopAfterCurrentHint') : ''}>
                            <Button variant='outlined' color='inherit' onClick={run.cancel} sx={{ flexShrink: 0 }}>
                                {t('gitTools.section.cancel')}
                            </Button>
                        </Tooltip>
                    </>
                )}
            </Stack>

            {run.error && (
                <Alert severity='error' onClose={run.clearError} sx={{ mt: 2 }}>
                    {t('gitTools.common.runFailed', { error: run.error })}
                </Alert>
            )}
            {stale && (
                <Alert severity='info' sx={{ mt: 2 }}>
                    {t('gitTools.section.stale')}
                </Alert>
            )}
            {children && <Box sx={{ mt: 2 }}>{children(stale)}</Box>}
        </Box>
    );
};
