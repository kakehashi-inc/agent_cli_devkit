import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    FormControl,
    FormControlLabel,
    FormLabel,
    Paper,
    Radio,
    RadioGroup,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import type { GitGhStatus, GitMirrorMode, GitMirrorResult, GitToolEnvironment } from '@shared/tools/git/types';
import { githubHttpsUrl, isValidGithubRepoPath, isValidRemoteUrl } from '@shared/tools/git/remoteUrl';
import { GitConfirmDialog } from '../components/GitParts';
import { GitToolPage } from '../components/GitToolPage';
import { useGitRun } from '../components/useGitRun';

// GitHub のリポジトリ名・所有者名に使える文字
const GITHUB_NAME = /^[A-Za-z0-9._-]+$/;

interface GithubInput {
    owner: string;
    name: string;
    visibility: 'private' | 'public';
    description: string;
}

/**
 * ミラー複製の入力と実行（ホストの環境で実行する）。複製元を clone --mirror し、既存の複製先か
 * GitHub に新しく作ったリポジトリへ push --mirror する。
 */
const MirrorPanel: React.FC<{ environments: GitToolEnvironment[] }> = ({ environments }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const gitAvailable = environments.some(
        environment => environment.env.kind === 'native' && environment.gitAvailable
    );
    const [mode, setMode] = useState<GitMirrorMode>('existing');
    const [fromUrl, setFromUrl] = useState('');
    const [toUrl, setToUrl] = useState('');
    const [github, setGithub] = useState<GithubInput>({
        owner: '',
        name: '',
        visibility: 'private',
        description: '',
    });
    const [keepTemp, setKeepTemp] = useState(false);
    const [gh, setGh] = useState<GitGhStatus | null>(null);
    const [ghChecking, setGhChecking] = useState(false);
    const [confirm, setConfirm] = useState<string[] | null>(null);
    const [result, setResult] = useState<GitMirrorResult | null>(null);
    const [tempRoot, setTempRoot] = useState<string | null>(null);

    useEffect(() => {
        window.agentCliDevkit.gitTools.mirror
            .getTempRoot()
            .then(setTempRoot)
            .catch(error => console.error('Failed to read the temporary directory:', error));
    }, []);

    // GitHub に作るモードでは、gh の導入と認証を調べる
    useEffect(() => {
        if (mode !== 'github') return;
        let active = true;
        setGh(null);
        setGhChecking(true);
        window.agentCliDevkit.gitTools.mirror
            .checkGh()
            .then(status => active && setGh(status))
            .catch(error => {
                console.error('Failed to check gh:', error);
                if (active) setGh({ installed: false, authenticated: false, detail: String(error) });
            })
            .finally(() => active && setGhChecking(false));
        return () => {
            active = false;
        };
    }, [mode]);

    if (!gitAvailable) {
        return <Alert severity='warning'>{t('gitTools.env.gitMissing')}</Alert>;
    }

    const ownerAndName = `${github.owner}/${github.name}`;
    const fromValid = isValidRemoteUrl(fromUrl);
    const toValid = mode === 'existing' ? isValidRemoteUrl(toUrl) : true;
    const nameValid = GITHUB_NAME.test(github.name);
    const ownerValid = GITHUB_NAME.test(github.owner);
    const ghReady = gh?.installed === true && gh.authenticated;
    const ready =
        fromValid &&
        (mode === 'existing' ? toValid && toUrl !== fromUrl : ownerValid && nameValid && ghReady) &&
        run.busy === null;
    const destination =
        mode === 'existing' || !isValidGithubRepoPath(ownerAndName) ? toUrl : githubHttpsUrl(ownerAndName);

    const execute = async () => {
        setConfirm(null);
        setResult(null);
        const next = await run.run('apply', runId =>
            window.agentCliDevkit.gitTools.mirror.run({
                runId,
                mode,
                fromUrl,
                toUrl,
                github,
                keepTemp,
            })
        );
        if (next) setResult(next);
    };

    const urlField = (label: string, value: string, onChange: (value: string) => void, valid: boolean) => (
        <TextField
            size='small'
            fullWidth
            label={label}
            value={value}
            disabled={run.busy !== null}
            onChange={event => onChange(event.target.value.trim())}
            error={value.length > 0 && !valid}
            helperText={value.length > 0 && !valid ? t('gitTools.mirror.invalidUrl') : undefined}
            slotProps={{ htmlInput: { spellCheck: false, style: { fontFamily: 'monospace' } } }}
        />
    );

    return (
        <Paper variant='outlined' sx={{ p: 2 }}>
            <Stack spacing={2}>
                <FormControl disabled={run.busy !== null}>
                    <FormLabel>{t('gitTools.mirror.mode')}</FormLabel>
                    <RadioGroup row value={mode} onChange={event => setMode(event.target.value as GitMirrorMode)}>
                        <FormControlLabel
                            value='existing'
                            control={<Radio />}
                            label={t('gitTools.mirror.modeExisting')}
                        />
                        <FormControlLabel value='github' control={<Radio />} label={t('gitTools.mirror.modeGithub')} />
                    </RadioGroup>
                </FormControl>

                {urlField(t('gitTools.mirror.fromUrl'), fromUrl, setFromUrl, fromValid)}

                {mode === 'existing' &&
                    urlField(t('gitTools.mirror.toUrl'), toUrl, setToUrl, toValid && toUrl !== fromUrl)}

                {mode === 'github' && (
                    <Stack spacing={2}>
                        {ghChecking ? (
                            <Alert severity='info'>{t('gitTools.mirror.ghChecking')}</Alert>
                        ) : gh && !gh.installed ? (
                            <Alert severity='error'>{t('gitTools.mirror.ghMissing')}</Alert>
                        ) : gh && !gh.authenticated ? (
                            <Alert severity='warning'>
                                {t('gitTools.mirror.ghUnauthenticated')}
                                {gh.detail && (
                                    <Typography variant='caption' component='div' sx={{ fontFamily: 'monospace' }}>
                                        {gh.detail}
                                    </Typography>
                                )}
                            </Alert>
                        ) : gh ? (
                            <Alert severity='success'>{t('gitTools.mirror.ghReady')}</Alert>
                        ) : null}
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                            <TextField
                                size='small'
                                fullWidth
                                required
                                label={t('gitTools.mirror.owner')}
                                helperText={github.owner && !ownerValid ? t('gitTools.mirror.invalidName') : undefined}
                                error={github.owner.length > 0 && !ownerValid}
                                value={github.owner}
                                disabled={run.busy !== null}
                                onChange={event => setGithub({ ...github, owner: event.target.value.trim() })}
                            />
                            <TextField
                                size='small'
                                fullWidth
                                required
                                label={t('gitTools.mirror.repoName')}
                                helperText={github.name && !nameValid ? t('gitTools.mirror.invalidName') : undefined}
                                error={github.name.length > 0 && !nameValid}
                                value={github.name}
                                disabled={run.busy !== null}
                                onChange={event => setGithub({ ...github, name: event.target.value.trim() })}
                            />
                        </Stack>
                        <TextField
                            size='small'
                            fullWidth
                            label={t('gitTools.mirror.description')}
                            value={github.description}
                            disabled={run.busy !== null}
                            onChange={event => setGithub({ ...github, description: event.target.value })}
                        />
                        <FormControl disabled={run.busy !== null}>
                            <FormLabel>{t('gitTools.mirror.visibility')}</FormLabel>
                            <RadioGroup
                                row
                                value={github.visibility}
                                onChange={event =>
                                    setGithub({
                                        ...github,
                                        visibility: event.target.value as GithubInput['visibility'],
                                    })
                                }
                            >
                                <FormControlLabel
                                    value='private'
                                    control={<Radio />}
                                    label={t('gitTools.mirror.private')}
                                />
                                <FormControlLabel
                                    value='public'
                                    control={<Radio />}
                                    label={t('gitTools.mirror.public')}
                                />
                            </RadioGroup>
                        </FormControl>
                    </Stack>
                )}

                <Box>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={keepTemp}
                                disabled={run.busy !== null}
                                onChange={event => setKeepTemp(event.target.checked)}
                            />
                        }
                        label={t('gitTools.mirror.keepTemp')}
                    />
                    {tempRoot && (
                        <Typography
                            variant='caption'
                            color='text.secondary'
                            component='div'
                            sx={{ ml: 4, mt: -0.5, overflowWrap: 'anywhere' }}
                        >
                            {t('gitTools.mirror.tempLocation', { path: tempRoot })}
                        </Typography>
                    )}
                </Box>

                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <Button
                        variant='contained'
                        color='error'
                        disabled={!ready}
                        onClick={() => setConfirm([`${fromUrl}`, `→ ${destination}`])}
                    >
                        {t('gitTools.mirror.run')}
                    </Button>
                    {run.busy !== null && (
                        <Button size='small' color='inherit' onClick={run.cancel}>
                            {t('gitTools.section.cancel')}
                        </Button>
                    )}
                </Box>

                {(run.busy !== null || run.logs.length > 0) && (
                    <Box>
                        {run.logs.map((step, index) => (
                            <Typography key={`${step}-${index}`} variant='body2' color='text.secondary'>
                                {t(`gitTools.mirror.step.${step}`)}
                            </Typography>
                        ))}
                    </Box>
                )}
                {run.error && (
                    <Alert severity='error' onClose={run.clearError}>
                        {t('gitTools.common.runFailed', { error: run.error })}
                    </Alert>
                )}
                {result &&
                    (result.cancelled ? (
                        <Alert severity='warning'>{t('gitTools.mirror.cancelled')}</Alert>
                    ) : result.ok ? (
                        <Alert severity='success'>
                            {t('gitTools.mirror.succeeded', { url: result.toUrl })}
                            {result.keptTempDir && (
                                <Typography variant='body2' sx={{ fontFamily: 'monospace' }}>
                                    {t('gitTools.mirror.keptTemp', { path: result.keptTempDir })}
                                </Typography>
                            )}
                        </Alert>
                    ) : (
                        <Alert severity='error'>
                            {t('gitTools.mirror.failed', {
                                step: result.failedStep ? t(`gitTools.mirror.stepName.${result.failedStep}`) : '-',
                            })}
                            {result.detail && (
                                <Typography variant='body2' sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
                                    {result.detail}
                                </Typography>
                            )}
                            {result.keptTempDir && (
                                <Typography variant='body2' sx={{ fontFamily: 'monospace' }}>
                                    {t('gitTools.mirror.keptTemp', { path: result.keptTempDir })}
                                </Typography>
                            )}
                        </Alert>
                    ))}
            </Stack>

            <GitConfirmDialog
                lines={confirm}
                title={t('gitTools.mirror.confirmTitle')}
                body={t('gitTools.mirror.confirmBody')}
                warning={t('gitTools.mirror.confirmWarning')}
                confirmLabel={t('gitTools.mirror.confirmAction')}
                destructive
                onCancel={() => setConfirm(null)}
                onConfirm={() => void execute()}
            />
        </Paper>
    );
};

/** ミラー複製の画面。リポジトリを、すべてのブランチとタグごと既存のリモートか GitHub に新しく作るリポジトリへ複製する（ホストの環境で実行する）。 */
export const GitMirrorView: React.FC = () => (
    <GitToolPage titleKey='gitTools.mirror.title' descKey='gitTools.mirror.desc'>
        {({ environments }) => <MirrorPanel environments={environments} />}
    </GitToolPage>
);
