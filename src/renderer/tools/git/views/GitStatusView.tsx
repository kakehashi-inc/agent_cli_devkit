import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Box,
    Checkbox,
    Collapse,
    FormControlLabel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Tooltip,
    Typography,
} from '@mui/material';
import type { GitScanResult, GitStatusRow } from '@shared/tools/git/types';
import {
    BranchName,
    CountValue,
    DiscoveryNotice,
    ExpandToggle,
    GitIssueLines,
    RepoName,
    ResultFilterBar,
    RootHeading,
} from '../components/GitParts';
import { GitEnvSection } from '../components/GitEnvSection';
import { GitToolPage, type GitSectionProps } from '../components/GitToolPage';
import { useGitRun } from '../components/useGitRun';
import { groupByRoot, shortHash } from '../gitDisplay';

/** 未コミット・サブモジュールのずれ・未 push・未 pull・問題のいずれかがあるか。 */
function hasFindings(row: GitStatusRow): boolean {
    return (
        row.uncommitted > 0 ||
        (row.submoduleDrifts?.length ?? 0) > 0 ||
        (row.unpushed ?? 0) > 0 ||
        (row.unpulled ?? 0) > 0 ||
        row.issues.length > 0
    );
}

/** 件数のセル。0 は薄く、upstream が無いなど求められない値は理由をツールチップで示す。 */
const CountCell: React.FC<{ value: number | null; emptyLabel?: string; emptyTitle?: string }> = ({
    value,
    emptyLabel = '',
    emptyTitle,
}) => (
    <TableCell align='right'>
        {value === null ? (
            <Tooltip title={emptyTitle ?? ''} disableHoverListener={!emptyTitle}>
                <Typography variant='caption' color='text.secondary'>
                    {emptyLabel}
                </Typography>
            </Tooltip>
        ) : (
            <CountValue value={value} />
        )}
    </TableCell>
);

const StatusRow: React.FC<{ row: GitStatusRow }> = ({ row }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const expandable = (row.submoduleDrifts?.length ?? 0) > 0 || row.issues.length > 0;
    return (
        <>
            <TableRow hover>
                <TableCell sx={{ width: 40, px: 0.5 }}>
                    {expandable && <ExpandToggle open={open} onToggle={() => setOpen(value => !value)} />}
                </TableCell>
                <TableCell>
                    <RepoName relative={row.repo.relative} path={row.repo.path} />
                </TableCell>
                <TableCell>
                    <BranchName branch={row.branch} />
                </TableCell>
                <CountCell value={row.uncommitted} />
                <CountCell value={row.submoduleDrifts === null ? null : row.submoduleDrifts.length} />
                <CountCell
                    value={row.unpushed}
                    emptyLabel={t('gitTools.status.noUpstream')}
                    emptyTitle={t('gitTools.status.noUpstreamHint')}
                />
                <CountCell
                    value={row.unpulled}
                    emptyLabel={t('gitTools.status.noUpstream')}
                    emptyTitle={t('gitTools.status.noUpstreamHint')}
                />
            </TableRow>
            {expandable && (
                <TableRow>
                    <TableCell colSpan={7} sx={{ py: 0, borderBottom: open ? undefined : 'none' }}>
                        <Collapse in={open} unmountOnExit>
                            <Box sx={{ py: 1, pl: 5 }}>
                                <GitIssueLines issues={row.issues} color='warning.main' />
                                {(row.submoduleDrifts ?? []).map(drift => (
                                    <Typography key={drift.path} variant='body2' sx={{ fontFamily: 'monospace' }}>
                                        {t('gitTools.status.driftLine', {
                                            path: drift.path,
                                            ahead: drift.ahead ?? '?',
                                            behind: drift.behind ?? '?',
                                            recorded: shortHash(drift.recorded),
                                            head: shortHash(drift.head),
                                        })}
                                    </Typography>
                                ))}
                            </Box>
                        </Collapse>
                    </TableCell>
                </TableRow>
            )}
        </>
    );
};

const StatusSection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const [fetch, setFetch] = useState(true);
    const [result, setResult] = useState<GitScanResult<GitStatusRow> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    const [hideIdle, setHideIdle] = useState(true);

    const scan = async (roots: string[], key: string) => {
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.status.scan({ runId, env: environment.env, roots, options: { fetch } })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
        }
    };

    const rows = result ? (hideIdle ? result.items.filter(hasFindings) : result.items) : [];
    return (
        <GitEnvSection
            registeredRoots={registeredRoots}
            options={
                <FormControlLabel
                    control={<Checkbox checked={fetch} onChange={event => setFetch(event.target.checked)} />}
                    label={t('gitTools.status.fetchOption')}
                />
            }
            optionsKey={String(fetch)}
            run={run}
            scannedKey={scannedKey}
            onScan={(roots, key) => void scan(roots, key)}
        >
            {() =>
                result && (
                    <>
                        <DiscoveryNotice discovery={result.discovery} cancelled={result.cancelled} />
                        {result.items.length > 0 && (
                            <>
                                <ResultFilterBar
                                    summary={[
                                        {
                                            label: t('gitTools.status.summaryAll'),
                                            count: result.items.length,
                                            color: 'default',
                                        },
                                        {
                                            label: t('gitTools.status.summaryChanged'),
                                            count: result.items.filter(hasFindings).length,
                                            color: 'warning',
                                        },
                                    ]}
                                    filterLabel={t('gitTools.status.hideIdle')}
                                    filtered={hideIdle}
                                    onFilterChange={setHideIdle}
                                />
                                {rows.length === 0 && (
                                    <Typography variant='body2' color='text.secondary' sx={{ mt: 2 }}>
                                        {t('gitTools.status.allClean')}
                                    </Typography>
                                )}
                                {groupByRoot(rows, row => row.repo).map(group => (
                                    <Box key={group.root}>
                                        <RootHeading root={group.root} />
                                        <Table size='small'>
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell />
                                                    <TableCell>{t('gitTools.col.repository')}</TableCell>
                                                    <TableCell>{t('gitTools.col.branch')}</TableCell>
                                                    <TableCell align='right'>
                                                        {t('gitTools.status.colUncommitted')}
                                                    </TableCell>
                                                    <TableCell align='right'>
                                                        <Tooltip title={t('gitTools.status.submodulesHint')}>
                                                            <span>{t('gitTools.status.colSubmodules')}</span>
                                                        </Tooltip>
                                                    </TableCell>
                                                    <TableCell align='right'>
                                                        {t('gitTools.status.colUnpushed')}
                                                    </TableCell>
                                                    <TableCell align='right'>
                                                        {t('gitTools.status.colUnpulled')}
                                                    </TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {group.items.map(row => (
                                                    <StatusRow key={row.repo.path} row={row} />
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </Box>
                                ))}
                            </>
                        )}
                    </>
                )
            }
        </GitEnvSection>
    );
};

/** 状態確認の画面。リポジトリごとに未コミット・サブモジュールのずれ・未 push・未 pull を一覧にする（読み取りのみ）。 */
export const GitStatusView: React.FC = () => (
    <GitToolPage titleKey='gitTools.status.title' descKey='gitTools.status.desc'>
        {({ renderSections }) => renderSections(props => <StatusSection {...props} />)}
    </GitToolPage>
);
