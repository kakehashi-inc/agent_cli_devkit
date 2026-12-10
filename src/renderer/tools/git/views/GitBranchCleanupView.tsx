import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Tooltip, Typography } from '@mui/material';
import { CheckCircle } from '@mui/icons-material';
import type {
    GitApplyResult,
    GitBranchCandidate,
    GitBranchDeletion,
    GitBranchOutcome,
    GitBranchProject,
    GitBranchRepo,
    GitIssue,
    GitRepoRef,
    GitScanResult,
} from '@shared/tools/git/types';
import {
    DiscoveryNotice,
    GitConfirmDialog,
    GitIssueLines,
    GitStatusChip,
    ResultFilterBar,
    SummaryChips,
    type GitChipColor,
} from '../components/GitParts';
import {
    OutcomeTable,
    RepoPlanTable,
    SelectionBar,
    toggleInSet,
    type GitTableColumn,
} from '../components/GitPlanParts';
import { GitEnvSection } from '../components/GitEnvSection';
import { GitToolPage, type GitSectionProps } from '../components/GitToolPage';
import { useGitRun } from '../components/useGitRun';

/** 選択の鍵（リポジトリとブランチ）。 */
const selectionKey = (repoPath: string, branch: string) => `${repoPath}\n${branch}`;

/** 削除できる候補（worktree でチェックアウト中のものは削除できない）。 */
const isDeletable = (candidate: GitBranchCandidate) => candidate.worktreePath === null;

/** 削除候補・スキップ・エラー・問題のいずれかがあるプロジェクトか。 */
const hasFindings = (project: GitBranchProject) =>
    project.issues.length > 0 || project.repos.some(repo => repo.kind !== 'clean');

/** 確認結果の表の 1 行（削除候補のブランチ、または候補の無いリポジトリの状態）。 */
interface BranchRow {
    repo: GitRepoRef;
    key: string;
    kind: 'candidate' | GitBranchRepo['kind'];
    candidate: GitBranchCandidate | null;
    issues: GitIssue[];
}

/** 実行結果の表の 1 行。 */
interface BranchOutcomeRow {
    repo: GitRepoRef;
    branch: string;
    status: 'deleted' | 'skipped' | 'failed';
    issue: GitIssue | null;
}

const STATE_COLORS: Record<BranchRow['kind'], GitChipColor> = {
    candidate: 'warning',
    candidates: 'warning',
    clean: 'success',
    skipped: 'warning',
    error: 'error',
};
const OUTCOME_COLORS: Record<BranchOutcomeRow['status'], GitChipColor> = {
    deleted: 'primary',
    skipped: 'warning',
    failed: 'error',
};

/** プロジェクトの確認結果を表の行にする。hideIdle なら削除候補の無いリポジトリの行を省く。 */
/** 既定ブランチに取り込み済みかの表示。取り込み済みは印、未マージは文字、判定できなければ何も出さない。 */
const MergedMark: React.FC<{ candidate: GitBranchCandidate | null }> = ({ candidate }) => {
    const { t } = useTranslation();
    if (candidate?.merged === true) {
        return (
            <Tooltip title={t('gitTools.branch.mergedInto', { base: remoteBranchName(candidate.base) })}>
                <CheckCircle color='success' fontSize='small' sx={{ verticalAlign: 'middle' }} />
            </Tooltip>
        );
    }
    if (candidate?.merged === false) {
        return (
            <Typography variant='body2' color='warning.main' sx={{ whiteSpace: 'nowrap' }}>
                {t('gitTools.branch.unmerged')}
            </Typography>
        );
    }
    return null;
};

/** 既定ブランチに取り込まれていないコミットの一覧。 */
const UnmergedCommits: React.FC<{ candidate: GitBranchCandidate }> = ({ candidate }) => {
    const { t } = useTranslation();
    return (
        <Box>
            <Typography variant='body2' color='text.secondary' sx={{ mb: 0.5 }}>
                {t('gitTools.branch.unmergedTitle', { base: remoteBranchName(candidate.base) })}
            </Typography>
            {candidate.unmergedCommits.map(commit => (
                <Typography key={commit.hash} variant='body2' sx={{ fontFamily: 'monospace' }}>
                    {commit.hash} {commit.date} {commit.subject}
                </Typography>
            ))}
            {candidate.unmergedTruncated && (
                <Typography variant='body2' color='text.secondary'>
                    {t('gitTools.branch.unmergedTruncated', { count: candidate.unmergedCommits.length })}
                </Typography>
            )}
        </Box>
    );
};

/** refs/remotes/origin/main を origin/main の形にする。 */
const remoteBranchName = (ref: string | null) => (ref ?? '').replace(/^refs\/remotes\//, '');

function branchRows(project: GitBranchProject, hideIdle: boolean): BranchRow[] {
    const rows: BranchRow[] = [];
    if (project.issues.length > 0) {
        rows.push({
            repo: project.project,
            key: `${project.project.path}\nproject`,
            kind: 'error',
            candidate: null,
            issues: project.issues,
        });
    }
    for (const repo of project.repos) {
        const ref: GitRepoRef = {
            ...project.project,
            path: repo.path,
            relative: repo.subPath ? `${project.project.relative} [${repo.subPath}]` : project.project.relative,
        };
        if (repo.kind === 'candidates') {
            for (const candidate of repo.candidates) {
                rows.push({
                    repo: ref,
                    key: selectionKey(repo.path, candidate.name),
                    kind: 'candidate',
                    candidate,
                    issues: candidate.mergeIssue ? [candidate.mergeIssue] : [],
                });
            }
        } else if (!(hideIdle && repo.kind === 'clean')) {
            rows.push({ repo: ref, key: `${repo.path}\nrepo`, kind: repo.kind, candidate: null, issues: repo.issues });
        }
    }
    return rows;
}

const BranchSection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const [result, setResult] = useState<GitScanResult<GitBranchProject> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [hideIdle, setHideIdle] = useState(true);
    const [confirm, setConfirm] = useState<string[] | null>(null);
    const [outcome, setOutcome] = useState<GitApplyResult<GitBranchOutcome> | null>(null);
    // 実行の結果の表示に使う、リポジトリのパスから表示名への対応
    const [locations, setLocations] = useState<Map<string, GitRepoRef>>(new Map());

    const deletions = useMemo<GitBranchDeletion[]>(() => {
        if (!result) return [];
        return result.items.flatMap(project =>
            project.repos.flatMap(repo =>
                repo.candidates
                    .filter(
                        candidate => isDeletable(candidate) && selected.has(selectionKey(repo.path, candidate.name))
                    )
                    .map(candidate => ({ repoPath: repo.path, branch: candidate.name, tip: candidate.tip }))
            )
        );
    }, [result, selected]);
    const deletableKeys = (projects: GitBranchProject[]) =>
        projects.flatMap(project =>
            project.repos.flatMap(repo =>
                repo.candidates.filter(isDeletable).map(candidate => selectionKey(repo.path, candidate.name))
            )
        );

    const scan = async (roots: string[], key: string) => {
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.branch.scan({ runId, env: environment.env, roots, options: {} })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
            setOutcome(null);
            setSelected(new Set());
            const map = new Map<string, GitRepoRef>();
            for (const project of next.items) {
                for (const row of branchRows(project, false)) map.set(row.repo.path, row.repo);
            }
            setLocations(map);
        }
    };

    const apply = async () => {
        setConfirm(null);
        const next = await run.run('apply', runId =>
            window.agentCliDevkit.gitTools.branch.apply({ runId, env: environment.env, selection: deletions })
        );
        if (next) {
            setOutcome(next);
            setResult(null);
            setScannedKey(null);
        }
    };

    const locationOf = (repoPath: string): GitRepoRef =>
        locations.get(repoPath) ?? { root: '', path: repoPath, relative: repoPath };
    const shown = result ? (hideIdle ? result.items.filter(hasFindings) : result.items) : [];
    const candidateCount = result ? deletableKeys(result.items).length : 0;

    const rows = shown.flatMap(project => branchRows(project, hideIdle));
    const stateLabel = (row: BranchRow) => {
        if (row.candidate) {
            return t(row.candidate.upstream ? 'gitTools.branch.state.gone' : 'gitTools.branch.state.noRemote');
        }
        return t(`gitTools.branch.state.${row.kind === 'candidates' ? 'clean' : row.kind}`);
    };
    const columns: GitTableColumn<BranchRow>[] = [
        {
            key: 'branch',
            header: t('gitTools.col.branch'),
            render: row =>
                row.candidate ? (
                    <Typography variant='body2' sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {row.candidate.name}
                    </Typography>
                ) : null,
        },
        {
            key: 'status',
            header: t('gitTools.col.status'),
            render: row => (
                <GitStatusChip
                    label={stateLabel(row)}
                    color={STATE_COLORS[row.kind]}
                    title={row.candidate?.upstream ? remoteBranchName(row.candidate.upstream) : undefined}
                />
            ),
        },
        {
            key: 'merged',
            header: (
                <Tooltip title={t('gitTools.branch.mergedHint')}>
                    <span>{t('gitTools.branch.colMerged')}</span>
                </Tooltip>
            ),
            align: 'center',
            render: row => <MergedMark candidate={row.candidate} />,
        },
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: row =>
                row.candidate && !isDeletable(row.candidate) ? (
                    <Typography variant='body2' color='text.secondary' sx={{ overflowWrap: 'break-word' }}>
                        {t('gitTools.branch.checkedOut', { path: row.candidate.worktreePath })}
                    </Typography>
                ) : (
                    <GitIssueLines issues={row.issues} color={row.kind === 'error' ? 'error.main' : 'warning.main'} />
                ),
        },
    ];
    const outcomeRows: BranchOutcomeRow[] = (outcome?.items ?? []).flatMap(item => {
        const repo = locationOf(item.repoPath);
        return [
            ...item.deleted.map(branch => ({ repo, branch, status: 'deleted' as const, issue: null })),
            ...item.skipped.map(entry => ({
                repo,
                branch: entry.branch,
                status: 'skipped' as const,
                issue: entry.issue,
            })),
            ...item.failed.map(entry => ({
                repo,
                branch: entry.branch,
                status: 'failed' as const,
                issue: entry.issue,
            })),
        ];
    });
    const outcomeColumns: GitTableColumn<BranchOutcomeRow>[] = [
        {
            key: 'branch',
            header: t('gitTools.col.branch'),
            render: row => (
                <Typography variant='body2' sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                    {row.branch}
                </Typography>
            ),
        },
        {
            key: 'status',
            header: t('gitTools.col.result'),
            render: row => (
                <GitStatusChip label={t(`gitTools.branch.outcome.${row.status}`)} color={OUTCOME_COLORS[row.status]} />
            ),
        },
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: row =>
                row.issue ? (
                    <GitIssueLines
                        issues={[row.issue]}
                        color={row.status === 'failed' ? 'error.main' : 'warning.main'}
                    />
                ) : null,
        },
    ];

    return (
        <GitEnvSection
            registeredRoots={registeredRoots}
            options={
                <Typography variant='body2' color='text.secondary'>
                    {t('gitTools.branch.fetchNote')}
                </Typography>
            }
            run={run}
            scannedKey={scannedKey}
            onScan={(roots, key) => void scan(roots, key)}
        >
            {stale => (
                <>
                    {outcome && (
                        <Box sx={{ mb: 2 }}>
                            {outcome.cancelled && (
                                <Typography variant='body2' color='warning.main'>
                                    {t('gitTools.common.stoppedNotice')}
                                </Typography>
                            )}
                            <SummaryChips
                                items={(['deleted', 'skipped', 'failed'] as const).map(status => ({
                                    label: t(`gitTools.branch.outcome.${status}`),
                                    count: outcomeRows.filter(row => row.status === status).length,
                                    color: OUTCOME_COLORS[status],
                                }))}
                            />
                            <OutcomeTable
                                title={t('gitTools.common.resultTitle')}
                                items={outcomeRows}
                                repoOf={row => row.repo}
                                keyOf={row => selectionKey(row.repo.path, row.branch)}
                                columns={outcomeColumns}
                            />
                        </Box>
                    )}
                    {result && (
                        <>
                            <DiscoveryNotice discovery={result.discovery} cancelled={result.cancelled} />
                            {result.items.length > 0 && (
                                <ResultFilterBar
                                    summary={[
                                        {
                                            label: t('gitTools.branch.summaryProjects'),
                                            count: result.items.length,
                                            color: 'default',
                                        },
                                        {
                                            label: t('gitTools.branch.summaryCandidates'),
                                            count: candidateCount,
                                            color: 'warning',
                                        },
                                    ]}
                                    filterLabel={t('gitTools.branch.hideIdle')}
                                    filtered={hideIdle}
                                    onFilterChange={setHideIdle}
                                />
                            )}
                            {result.items.length > 0 && shown.length === 0 && (
                                <Typography variant='body2' color='text.secondary' sx={{ mt: 2 }}>
                                    {t('gitTools.branch.noneFound')}
                                </Typography>
                            )}
                            <RepoPlanTable
                                items={rows}
                                repoOf={row => row.repo}
                                keyOf={row => row.key}
                                columns={columns}
                                selectable={row => row.candidate !== null && isDeletable(row.candidate)}
                                selected={selected}
                                onToggle={row => setSelected(previous => toggleInSet(previous, row.key))}
                                disabled={run.busy !== null || stale}
                                renderDetails={row =>
                                    row.candidate?.merged === false ? (
                                        <UnmergedCommits candidate={row.candidate} />
                                    ) : null
                                }
                            />
                            <SelectionBar
                                selectableCount={candidateCount}
                                selectedCount={deletions.length}
                                disabled={run.busy !== null || stale}
                                onSelectAll={() => setSelected(new Set(deletableKeys(result.items)))}
                                onClear={() => setSelected(new Set())}
                                actionLabel={t('gitTools.branch.apply', { count: deletions.length })}
                                actionColor='error'
                                onAction={() =>
                                    setConfirm(
                                        deletions.map(item => `${locationOf(item.repoPath).relative}: ${item.branch}`)
                                    )
                                }
                                note={<Alert severity='warning'>{t('gitTools.branch.forceNote')}</Alert>}
                            />
                        </>
                    )}
                    <GitConfirmDialog
                        lines={confirm}
                        title={t('gitTools.branch.confirmTitle')}
                        body={t('gitTools.branch.confirmBody', { count: confirm?.length ?? 0 })}
                        warning={t('gitTools.branch.forceNote')}
                        confirmLabel={t('gitTools.branch.confirmAction')}
                        destructive
                        onCancel={() => setConfirm(null)}
                        onConfirm={() => void apply()}
                    />
                </>
            )}
        </GitEnvSection>
    );
};

/** ブランチ整理の画面。リモートから消えたブランチとリモートに無いブランチを探し、選んだものを削除する。 */
export const GitBranchCleanupView: React.FC = () => (
    <GitToolPage titleKey='gitTools.branch.title' descKey='gitTools.branch.desc'>
        {({ renderSections }) => renderSections(props => <BranchSection {...props} />)}
    </GitToolPage>
);
