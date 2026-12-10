import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Alert,
    Box,
    Button,
    Chip,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import { FileDownload as DownloadIcon } from '@mui/icons-material';
import type { GitHistoryEntry, GitHistoryRepo, GitScanResult } from '@shared/tools/git/types';
import { DiscoveryNotice, GitIssueLines, RepoName, RootHeading } from '../components/GitParts';
import { GitEnvSection } from '../components/GitEnvSection';
import { GitToolPage, type GitSectionProps } from '../components/GitToolPage';
import { useGitRun } from '../components/useGitRun';
import { groupByRoot } from '../gitDisplay';
import {
    filterHistory,
    HISTORY_PRESETS,
    historyCsv,
    historyRowsByProject,
    mergeHistory,
    presetRange,
    toIsoDate,
    type HistoryMode,
} from '../historyFormat';

const EntryCells: React.FC<{ entry: GitHistoryEntry }> = ({ entry }) => (
    <>
        <TableCell sx={{ whiteSpace: 'nowrap', fontFamily: 'monospace' }}>{entry.date}</TableCell>
        <TableCell sx={{ fontFamily: 'monospace' }}>{entry.hash}</TableCell>
        <TableCell sx={{ whiteSpace: 'nowrap' }}>{entry.author}</TableCell>
        <TableCell sx={{ overflowWrap: 'anywhere' }}>{entry.subject}</TableCell>
    </>
);

const HistorySection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const today = toIsoDate(new Date());
    const [since, setSince] = useState(today);
    const [until, setUntil] = useState(today);
    const [result, setResult] = useState<GitScanResult<GitHistoryRepo> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    const [mode, setMode] = useState<HistoryMode>('project');
    const [author, setAuthor] = useState('');
    const [keyword, setKeyword] = useState('');
    // 取得したときの期間（CSV のファイル名に使う）
    const [scannedRange, setScannedRange] = useState({ since: today, until: today });
    const [saved, setSaved] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    const rangeValid = /^\d{4}-\d{2}-\d{2}$/.test(since) && /^\d{4}-\d{2}-\d{2}$/.test(until) && since <= until;

    const scan = async (roots: string[], key: string) => {
        if (!rangeValid) return;
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.history.scan({
                runId,
                env: environment.env,
                roots,
                options: { since, until },
            })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
            setScannedRange({ since, until });
        }
    };

    const filtered = useMemo(
        () => (result ? filterHistory(result.items, author, keyword) : []),
        [result, author, keyword]
    );
    const withCommits = filtered.filter(repo => repo.entries.length > 0);
    const merged = useMemo(() => mergeHistory(filtered), [filtered]);
    const failed = result ? result.items.filter(repo => repo.issues.length > 0) : [];

    const saveCsv = async () => {
        const rows = mode === 'project' ? historyRowsByProject(withCommits) : merged;
        const headers = {
            date: t('gitTools.history.colDate'),
            root: t('gitTools.history.colRoot'),
            project: t('gitTools.history.colProject'),
            hash: t('gitTools.history.colHash'),
            author: t('gitTools.history.colAuthor'),
            subject: t('gitTools.history.colSubject'),
        };
        setSaveError(null);
        try {
            const path = await window.agentCliDevkit.gitTools.saveCsv(
                `commits_${scannedRange.since}_${scannedRange.until}.csv`,
                historyCsv(rows, mode, headers)
            );
            if (path) {
                setSaved(true);
                window.setTimeout(() => setSaved(false), 2000);
            }
        } catch (error) {
            console.error('Failed to save the history CSV:', error);
            setSaveError(String(error));
        }
    };

    return (
        <GitEnvSection
            registeredRoots={registeredRoots}
            options={
                <Stack spacing={1}>
                    <Stack direction='row' spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                        <TextField
                            type='date'
                            size='small'
                            label={t('gitTools.history.since')}
                            value={since}
                            onChange={event => setSince(event.target.value)}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        <Typography color='text.secondary'>〜</Typography>
                        <TextField
                            type='date'
                            size='small'
                            label={t('gitTools.history.until')}
                            value={until}
                            onChange={event => setUntil(event.target.value)}
                            error={!rangeValid}
                            helperText={rangeValid ? undefined : t('gitTools.history.invalidRange')}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                    </Stack>
                    <Stack direction='row' spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                        {HISTORY_PRESETS.map(preset => (
                            <Chip
                                key={preset}
                                size='small'
                                label={t(`gitTools.history.preset.${preset}`)}
                                onClick={() => {
                                    const range = presetRange(preset, new Date());
                                    setSince(range.since);
                                    setUntil(range.until);
                                }}
                            />
                        ))}
                    </Stack>
                </Stack>
            }
            optionsKey={`${since}/${until}`}
            scanLabel={t('gitTools.history.scan')}
            run={run}
            scannedKey={scannedKey}
            onScan={(roots, key) => void scan(roots, key)}
        >
            {() =>
                result && (
                    <>
                        <DiscoveryNotice discovery={result.discovery} cancelled={result.cancelled} />
                        {failed.map(repo => (
                            <Box key={repo.repo.path} sx={{ mb: 1 }}>
                                <RepoName relative={repo.repo.relative} path={repo.repo.path} />
                                <GitIssueLines issues={repo.issues} color='error.main' />
                            </Box>
                        ))}
                        {result.items.length > 0 && (
                            <Stack
                                direction='row'
                                spacing={1}
                                useFlexGap
                                sx={{ flexWrap: 'wrap', alignItems: 'center', mb: 1 }}
                            >
                                <ToggleButtonGroup
                                    size='small'
                                    exclusive
                                    value={mode}
                                    onChange={(_, value: HistoryMode | null) => value && setMode(value)}
                                >
                                    <ToggleButton value='project'>{t('gitTools.history.modeProject')}</ToggleButton>
                                    <ToggleButton value='global'>{t('gitTools.history.modeGlobal')}</ToggleButton>
                                </ToggleButtonGroup>
                                <TextField
                                    size='small'
                                    label={t('gitTools.history.filterAuthor')}
                                    value={author}
                                    onChange={event => setAuthor(event.target.value)}
                                />
                                <TextField
                                    size='small'
                                    label={t('gitTools.history.filterKeyword')}
                                    value={keyword}
                                    onChange={event => setKeyword(event.target.value)}
                                />
                                <Box sx={{ flexGrow: 1 }} />
                                <Typography variant='body2' color='text.secondary'>
                                    {t('gitTools.history.count', { count: merged.length })}
                                </Typography>
                                <Tooltip title={saved ? t('gitTools.history.saved') : ''}>
                                    <span>
                                        <Button
                                            size='small'
                                            variant='outlined'
                                            startIcon={<DownloadIcon />}
                                            onClick={() => void saveCsv()}
                                            disabled={merged.length === 0}
                                        >
                                            {t('gitTools.history.saveCsv')}
                                        </Button>
                                    </span>
                                </Tooltip>
                            </Stack>
                        )}
                        {saveError && (
                            <Alert severity='error' onClose={() => setSaveError(null)} sx={{ mb: 1 }}>
                                {t('gitTools.history.saveFailed', { error: saveError })}
                            </Alert>
                        )}
                        {result.items.length > 0 && merged.length === 0 && (
                            <Typography variant='body2' color='text.secondary'>
                                {t('gitTools.history.noCommits')}
                            </Typography>
                        )}
                        {mode === 'project' &&
                            groupByRoot(withCommits, repo => repo.repo).map(group => (
                                <Box key={group.root}>
                                    <RootHeading root={group.root} />
                                    {group.items.map(repo => (
                                        <Box key={repo.repo.path} sx={{ mb: 2 }}>
                                            <RepoName relative={repo.repo.relative} path={repo.repo.path} />
                                            <Table size='small'>
                                                <TableHead>
                                                    <TableRow>
                                                        <TableCell sx={{ width: 170 }}>
                                                            {t('gitTools.history.colDate')}
                                                        </TableCell>
                                                        <TableCell sx={{ width: 90 }}>
                                                            {t('gitTools.history.colHash')}
                                                        </TableCell>
                                                        <TableCell sx={{ width: 160 }}>
                                                            {t('gitTools.history.colAuthor')}
                                                        </TableCell>
                                                        <TableCell>{t('gitTools.history.colSubject')}</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {repo.entries.map(entry => (
                                                        <TableRow key={entry.hash} hover>
                                                            <EntryCells entry={entry} />
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </Box>
                                    ))}
                                </Box>
                            ))}
                        {mode === 'global' && merged.length > 0 && (
                            <Table size='small'>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ width: 170 }}>{t('gitTools.history.colDate')}</TableCell>
                                        <TableCell>{t('gitTools.history.colProject')}</TableCell>
                                        <TableCell sx={{ width: 90 }}>{t('gitTools.history.colHash')}</TableCell>
                                        <TableCell sx={{ width: 160 }}>{t('gitTools.history.colAuthor')}</TableCell>
                                        <TableCell>{t('gitTools.history.colSubject')}</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {merged.map(row => (
                                        <TableRow key={`${row.repo.path}:${row.hash}`} hover>
                                            <TableCell sx={{ whiteSpace: 'nowrap', fontFamily: 'monospace' }}>
                                                {row.date}
                                            </TableCell>
                                            <TableCell>
                                                <RepoName relative={row.repo.relative} path={row.repo.path} />
                                            </TableCell>
                                            <TableCell sx={{ fontFamily: 'monospace' }}>{row.hash}</TableCell>
                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{row.author}</TableCell>
                                            <TableCell sx={{ overflowWrap: 'anywhere' }}>{row.subject}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </>
                )
            }
        </GitEnvSection>
    );
};

/** コミット履歴の画面。期間内のコミットを、プロジェクト別または全体の日時順で一覧にする（読み取りのみ）。 */
export const GitHistoryView: React.FC = () => (
    <GitToolPage titleKey='gitTools.history.title' descKey='gitTools.history.desc'>
        {({ renderSections }) => renderSections(props => <HistorySection {...props} />)}
    </GitToolPage>
);
