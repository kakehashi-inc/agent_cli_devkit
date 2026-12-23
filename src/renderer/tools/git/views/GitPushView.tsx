import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Stack, Typography } from '@mui/material';
import type {
    GitApplyResult,
    GitPushDestination,
    GitPushItem,
    GitPushOutcome,
    GitPushProject,
    GitPushTarget,
    GitRepoRef,
    GitScanResult,
} from '@shared/tools/git/types';
import {
    BranchName,
    CommitLines,
    CountValue,
    DiscoveryNotice,
    GitConfirmDialog,
    GitIssueLines,
    GitStatusChip,
    RefName,
    ResultFilterBar,
    SummaryChips,
    type GitChipColor,
    type GitTextColor,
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

const KIND_COLORS: Record<GitPushTarget['kind'], GitChipColor> = {
    push: 'primary',
    pushed: 'success',
    excluded: 'default',
    skipped: 'warning',
    error: 'error',
};
// 理由の文字色
const ISSUE_COLORS: Record<GitPushTarget['kind'], GitTextColor> = {
    push: 'warning',
    pushed: 'warning',
    excluded: 'textSecondary',
    skipped: 'warning',
    error: 'error',
};
const OUTCOME_COLORS: Record<GitPushOutcome['status'], GitChipColor> = {
    pushed: 'primary',
    skipped: 'warning',
    error: 'error',
};

/** 未 push のコミットか問題のある対象か。 */
const hasFindings = (target: GitPushTarget) => target.kind !== 'pushed' && target.kind !== 'excluded';

/** push できる対象のパス。 */
const pushablePaths = (projects: GitPushProject[]) =>
    projects.flatMap(project => project.targets.filter(target => target.kind === 'push').map(target => target.path));

/** 対象の表示名とパス（サブモジュールは「プロジェクト [パス]」）。 */
const targetRef = (project: GitRepoRef, target: { path: string; subPath: string | null }): GitRepoRef => ({
    ...project,
    path: target.path,
    relative: target.subPath ? `${project.relative} [${target.subPath}]` : project.relative,
});

const destinationText = (destination: GitPushDestination) => `${destination.remote}/${destination.branch}`;

/** push 先のリモートのブランチ。リモートに無いブランチには印を付ける。 */
const DestinationName: React.FC<{ destination: GitPushDestination | null }> = ({ destination }) => {
    const { t } = useTranslation();
    if (!destination) return null;
    return (
        <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1, rowGap: 0.5 }}>
            <RefName name={destinationText(destination)} />
            {destination.isNew && (
                <GitStatusChip
                    label={t('gitTools.push.newBranch')}
                    color='info'
                    title={t('gitTools.push.newBranchHint')}
                />
            )}
        </Stack>
    );
};

/** 表の 1 行（プロジェクトと、その中の push する対象）。 */
interface PushRow {
    project: GitRepoRef;
    target: GitPushTarget;
}

const PushSection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const [result, setResult] = useState<GitScanResult<GitPushProject> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [confirm, setConfirm] = useState<string[] | null>(null);
    const [outcome, setOutcome] = useState<GitApplyResult<GitPushOutcome> | null>(null);
    const [hideIdle, setHideIdle] = useState(true);

    const scan = async (roots: string[], key: string) => {
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.push.scan({ runId, env: environment.env, roots, options: {} })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
            setOutcome(null);
            setSelected(new Set(pushablePaths(next.items)));
        }
    };

    const rows = useMemo<PushRow[]>(
        () => (result?.items ?? []).flatMap(item => item.targets.map(target => ({ project: item.project, target }))),
        [result]
    );
    const shown = hideIdle ? rows.filter(row => hasFindings(row.target)) : rows;
    const chosen = rows.filter(row => row.target.kind === 'push' && selected.has(row.target.path));

    const apply = async () => {
        setConfirm(null);
        const selection = (result?.items ?? [])
            .map(item => ({
                project: item.project,
                items: item.targets.flatMap<GitPushItem>(({ kind, path, branch, tip, destination }) =>
                    kind === 'push' && selected.has(path) && branch && destination
                        ? [{ path, branch, tip, destination }]
                        : []
                ),
            }))
            .filter(entry => entry.items.length > 0);
        const next = await run.run('apply', runId =>
            window.agentCliDevkit.gitTools.push.apply({ runId, env: environment.env, selection })
        );
        if (next) {
            setOutcome(next);
            setResult(null);
            setScannedKey(null);
        }
    };

    const confirmLine = ({ project, target }: PushRow) =>
        t(target.destination?.isNew ? 'gitTools.push.confirmLineNew' : 'gitTools.push.confirmLine', {
            repo: targetRef(project, target).relative,
            branch: target.branch,
            destination: target.destination ? destinationText(target.destination) : '',
            count: target.unpushed,
        });

    const columns: GitTableColumn<PushRow>[] = [
        {
            key: 'branch',
            header: t('gitTools.col.branch'),
            // コミットの無いリポジトリなど、調べる前に対象外にしたものはブランチを出さない
            render: ({ target }) => (target.tip ? <BranchName branch={target.branch} /> : null),
        },
        {
            key: 'status',
            header: t('gitTools.col.status'),
            render: ({ target }) => (
                <GitStatusChip label={t(`gitTools.push.kind.${target.kind}`)} color={KIND_COLORS[target.kind]} />
            ),
        },
        {
            key: 'destination',
            header: t('gitTools.push.colDestination'),
            render: ({ target }) => <DestinationName destination={target.destination} />,
        },
        {
            key: 'unpushed',
            header: t('gitTools.push.colUnpushed'),
            align: 'right',
            render: ({ target }) => (
                <CountValue
                    value={target.unpushed === 0 && target.kind !== 'pushed' ? null : target.unpushed}
                    color='primary'
                />
            ),
        },
    ];
    const outcomeColumns: GitTableColumn<GitPushOutcome>[] = [
        {
            key: 'status',
            header: t('gitTools.col.result'),
            render: item => (
                <GitStatusChip label={t(`gitTools.push.outcome.${item.status}`)} color={OUTCOME_COLORS[item.status]} />
            ),
        },
        {
            key: 'destination',
            header: t('gitTools.push.colDestination'),
            render: item => <DestinationName destination={item.destination} />,
        },
        {
            key: 'commits',
            header: t('gitTools.push.colPushed'),
            align: 'right',
            render: item => <CountValue value={item.status === 'pushed' ? item.commits : null} color='primary' />,
        },
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: item => (
                <GitIssueLines issues={item.issues} color={item.status === 'error' ? 'error' : 'warning'} />
            ),
        },
    ];

    return (
        <GitEnvSection
            registeredRoots={registeredRoots}
            options={
                <Typography variant='body2' color='textSecondary'>
                    {t('gitTools.push.fetchNote')}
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
                                <Typography variant='body2' color='warning'>
                                    {t('gitTools.common.stoppedNotice')}
                                </Typography>
                            )}
                            <SummaryChips
                                items={(['pushed', 'skipped', 'error'] as const).map(status => ({
                                    label: t(`gitTools.push.outcome.${status}`),
                                    count: outcome.items.filter(item => item.status === status).length,
                                    color: OUTCOME_COLORS[status],
                                }))}
                            />
                            <OutcomeTable
                                title={t('gitTools.common.resultTitle')}
                                items={outcome.items}
                                repoOf={item => targetRef(item.project, item)}
                                columns={outcomeColumns}
                            />
                        </Box>
                    )}
                    {result && (
                        <>
                            <DiscoveryNotice discovery={result.discovery} cancelled={result.cancelled} />
                            {rows.length > 0 && (
                                <ResultFilterBar
                                    summary={(['push', 'pushed', 'excluded', 'skipped', 'error'] as const).map(
                                        kind => ({
                                            label: t(`gitTools.push.kind.${kind}`),
                                            count: rows.filter(row => row.target.kind === kind).length,
                                            color: KIND_COLORS[kind],
                                        })
                                    )}
                                    filterLabel={t('gitTools.push.hideIdle')}
                                    filtered={hideIdle}
                                    onFilterChange={setHideIdle}
                                />
                            )}
                            {rows.length > 0 && shown.length === 0 && (
                                <Typography variant='body2' color='textSecondary' sx={{ mt: 2 }}>
                                    {t('gitTools.push.noneFound')}
                                </Typography>
                            )}
                            <RepoPlanTable
                                items={shown}
                                repoOf={row => targetRef(row.project, row.target)}
                                selectable={row => row.target.kind === 'push'}
                                selected={selected}
                                onToggle={row => setSelected(previous => toggleInSet(previous, row.target.path))}
                                disabled={run.busy !== null || stale}
                                columns={columns}
                                renderBelow={({ target }) =>
                                    target.issues.length > 0 ? (
                                        <GitIssueLines issues={target.issues} color={ISSUE_COLORS[target.kind]} />
                                    ) : null
                                }
                                renderDetails={({ target }) =>
                                    target.commits.length > 0 ? (
                                        <CommitLines
                                            title={t('gitTools.push.commitsTitle')}
                                            commits={target.commits}
                                            truncated={target.commitsTruncated}
                                        />
                                    ) : null
                                }
                            />
                            <SelectionBar
                                selectableCount={pushablePaths(result.items).length}
                                selectedCount={chosen.length}
                                disabled={run.busy !== null || stale}
                                onSelectAll={() => setSelected(new Set(pushablePaths(result.items)))}
                                onClear={() => setSelected(new Set())}
                                actionLabel={t('gitTools.push.apply', { count: chosen.length })}
                                onAction={() => setConfirm(chosen.map(confirmLine))}
                            />
                        </>
                    )}
                    <GitConfirmDialog
                        lines={confirm}
                        title={t('gitTools.push.confirmTitle')}
                        body={t('gitTools.push.confirmBody', { count: confirm?.length ?? 0 })}
                        confirmLabel={t('gitTools.push.confirmAction')}
                        onCancel={() => setConfirm(null)}
                        onConfirm={() => void apply()}
                    />
                </>
            )}
        </GitEnvSection>
    );
};

/** push の画面。未 push のコミットを確認し、選んだリポジトリをサブモジュール → 親の順にリモートへ送る。 */
export const GitPushView: React.FC = () => (
    <GitToolPage titleKey='gitTools.push.title' descKey='gitTools.push.desc'>
        {({ renderSections }) => renderSections(props => <PushSection {...props} />)}
    </GitToolPage>
);
