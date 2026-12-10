import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    List,
    ListItem,
    ListItemText,
    Stack,
    Tab,
    Tabs,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import {
    Add as AddIcon,
    Check as CheckIcon,
    Close as CloseIcon,
    Delete as DeleteIcon,
    Edit as EditIcon,
    FolderOpen as FolderIcon,
    WarningAmber as WarningIcon,
} from '@mui/icons-material';
import type { GitTargetDirs, GitToolEnvironment } from '@shared/tools/git/types';
import { getEnvDirs, isPlausibleRoot, setEnvDirs } from '../targetDirs';

/**
 * 探索対象ディレクトリ（ソース管理ディレクトリ）を環境ごとに追加・編集・削除するダイアログ。
 * 環境はタブで切り替え、保存するまでは変更をファイルへ書かない。存在しないディレクトリには注意を出すが、登録はできる。
 */
export const TargetDirsDialog: React.FC<{
    open: boolean;
    onClose: () => void;
}> = ({ open, onClose }) => {
    const { t } = useTranslation();
    const api = window.agentCliDevkit.gitTools;
    const [environments, setEnvironments] = useState<GitToolEnvironment[] | null>(null);
    const [draft, setDraft] = useState<GitTargetDirs>({ native: [], wsl: {} });
    const [tab, setTab] = useState(0);
    const [exists, setExists] = useState<Record<string, boolean>>({});
    const [input, setInput] = useState('');
    const [editing, setEditing] = useState<{ index: number; value: string } | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        let active = true;
        setEnvironments(null);
        setTab(0);
        setInput('');
        setEditing(null);
        setError(null);
        void Promise.all([api.getEnvironments(), api.readTargetDirs()])
            .then(([envs, dirs]) => {
                if (!active) return;
                setEnvironments(envs);
                setDraft(dirs);
            })
            .catch(caught => {
                console.error('Failed to load target directories:', caught);
                if (active) setError(t('gitTools.targetDirs.loadFailed'));
            });
        return () => {
            active = false;
        };
    }, [open, api, t]);

    const environment = environments?.[tab] ?? null;
    const dirs = environment ? getEnvDirs(draft, environment) : [];

    // 表示中の環境のディレクトリが存在するかを調べる
    const checkKey = environment ? `${environment.key}\n${dirs.join('\n')}` : '';
    useEffect(() => {
        if (!environment || dirs.length === 0) return;
        let active = true;
        void api
            .checkDirs(environment.env, dirs)
            .then(results => {
                if (!active) return;
                setExists(previous => {
                    const next = { ...previous };
                    dirs.forEach((dir, index) => {
                        next[`${environment.key}\n${dir}`] = results[index];
                    });
                    return next;
                });
            })
            .catch(() => undefined);
        return () => {
            active = false;
        };
        // checkKey が環境と一覧の内容を表す
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [checkKey]);

    const update = useCallback(
        (next: string[]) => {
            if (environment) setDraft(previous => setEnvDirs(previous, environment, next));
        },
        [environment]
    );

    const add = (value: string) => {
        const trimmed = value.trim();
        if (!trimmed || dirs.includes(trimmed)) return;
        update([...dirs, trimmed]);
        setInput('');
    };

    const pick = async () => {
        const picked = await api.pickDirectory();
        if (picked) add(picked);
    };

    const commitEdit = () => {
        if (!editing) return;
        const trimmed = editing.value.trim();
        if (trimmed && !dirs.some((dir, index) => dir === trimmed && index !== editing.index)) {
            update(dirs.map((dir, index) => (index === editing.index ? trimmed : dir)));
        }
        setEditing(null);
    };

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await api.writeTargetDirs(draft);
            onClose();
        } catch (caught) {
            console.error('Failed to save target directories:', caught);
            setError(t('gitTools.targetDirs.saveFailed'));
        } finally {
            setSaving(false);
        }
    };

    const envLabel = (env: GitToolEnvironment) =>
        env.env.kind === 'wsl' ? t('gitTools.env.wsl', { distro: env.label }) : env.label;
    const inputHint = environment && !isPlausibleRoot(environment, input) && input.trim() !== '';

    return (
        <Dialog open={open} onClose={() => !saving && onClose()} maxWidth='md' fullWidth>
            <DialogTitle>{t('gitTools.targetDirs.title')}</DialogTitle>
            <DialogContent>
                <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
                    {t('gitTools.targetDirs.desc')}
                </Typography>
                {error && (
                    <Alert severity='error' sx={{ mb: 2 }}>
                        {error}
                    </Alert>
                )}
                {environments === null ? (
                    !error && <CircularProgress size={24} />
                ) : (
                    <>
                        <Tabs
                            value={tab}
                            onChange={(_, value: number) => {
                                // 編集中の行は環境ごとのものなので、環境を切り替えたら編集を取りやめる
                                setEditing(null);
                                setTab(value);
                            }}
                            variant='scrollable'
                        >
                            {environments.map(env => (
                                <Tab key={env.key} label={envLabel(env)} />
                            ))}
                        </Tabs>
                        {environment && (
                            <Box sx={{ pt: 2 }}>
                                {dirs.length === 0 ? (
                                    <Typography variant='body2' color='text.secondary' sx={{ py: 1 }}>
                                        {t('gitTools.targetDirs.empty')}
                                    </Typography>
                                ) : (
                                    <List dense disablePadding>
                                        {dirs.map((dir, index) => {
                                            const known = exists[`${environment.key}\n${dir}`];
                                            return editing?.index === index ? (
                                                <ListItem key={dir} disableGutters>
                                                    <TextField
                                                        size='small'
                                                        fullWidth
                                                        autoFocus
                                                        value={editing.value}
                                                        onChange={event =>
                                                            setEditing({ index, value: event.target.value })
                                                        }
                                                        onKeyDown={event => {
                                                            if (event.key === 'Enter') commitEdit();
                                                            if (event.key === 'Escape') setEditing(null);
                                                        }}
                                                        slotProps={{ input: { sx: { fontFamily: 'monospace' } } }}
                                                    />
                                                    <IconButton
                                                        aria-label={t('gitTools.common.apply')}
                                                        onClick={commitEdit}
                                                    >
                                                        <CheckIcon />
                                                    </IconButton>
                                                    <IconButton
                                                        aria-label={t('gitTools.common.cancel')}
                                                        onClick={() => setEditing(null)}
                                                    >
                                                        <CloseIcon />
                                                    </IconButton>
                                                </ListItem>
                                            ) : (
                                                <ListItem
                                                    key={dir}
                                                    disableGutters
                                                    secondaryAction={
                                                        <Stack direction='row'>
                                                            <Tooltip title={t('gitTools.targetDirs.edit')}>
                                                                <IconButton
                                                                    onClick={() => setEditing({ index, value: dir })}
                                                                >
                                                                    <EditIcon fontSize='small' />
                                                                </IconButton>
                                                            </Tooltip>
                                                            <Tooltip title={t('gitTools.targetDirs.remove')}>
                                                                <IconButton
                                                                    onClick={() =>
                                                                        update(dirs.filter(item => item !== dir))
                                                                    }
                                                                >
                                                                    <DeleteIcon fontSize='small' />
                                                                </IconButton>
                                                            </Tooltip>
                                                        </Stack>
                                                    }
                                                >
                                                    <ListItemText
                                                        primary={
                                                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                                                <Typography
                                                                    variant='body2'
                                                                    sx={{
                                                                        fontFamily: 'monospace',
                                                                        overflowWrap: 'anywhere',
                                                                    }}
                                                                >
                                                                    {dir}
                                                                </Typography>
                                                                {known === false && (
                                                                    <Tooltip title={t('gitTools.targetDirs.notFound')}>
                                                                        <WarningIcon color='warning' fontSize='small' />
                                                                    </Tooltip>
                                                                )}
                                                            </Box>
                                                        }
                                                        sx={{ pr: 10 }}
                                                    />
                                                </ListItem>
                                            );
                                        })}
                                    </List>
                                )}
                                <Stack direction='row' spacing={1} sx={{ mt: 2, alignItems: 'flex-start' }}>
                                    <TextField
                                        size='small'
                                        fullWidth
                                        label={t('gitTools.targetDirs.addLabel')}
                                        placeholder={t('gitTools.targetDirs.placeholder')}
                                        value={input}
                                        onChange={event => setInput(event.target.value)}
                                        onKeyDown={event => {
                                            if (event.key === 'Enter') add(input);
                                        }}
                                        error={Boolean(inputHint)}
                                        helperText={inputHint ? t('gitTools.targetDirs.absoluteHint') : ' '}
                                        slotProps={{ input: { sx: { fontFamily: 'monospace' } } }}
                                    />
                                    <Button
                                        variant='outlined'
                                        startIcon={<AddIcon />}
                                        onClick={() => add(input)}
                                        disabled={!input.trim()}
                                        sx={{ flexShrink: 0, height: 40 }}
                                    >
                                        {t('gitTools.targetDirs.add')}
                                    </Button>
                                    {environment.env.kind === 'native' && (
                                        <Button
                                            variant='outlined'
                                            startIcon={<FolderIcon />}
                                            onClick={() => void pick()}
                                            sx={{ flexShrink: 0, height: 40 }}
                                        >
                                            {t('gitTools.targetDirs.pick')}
                                        </Button>
                                    )}
                                </Stack>
                            </Box>
                        )}
                    </>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={saving}>
                    {t('gitTools.common.cancel')}
                </Button>
                <Button variant='contained' onClick={() => void save()} disabled={saving || environments === null}>
                    {t('gitTools.common.save')}
                </Button>
            </DialogActions>
        </Dialog>
    );
};
