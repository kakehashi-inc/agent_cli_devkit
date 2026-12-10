import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Tooltip, Typography } from '@mui/material';
import type { GitApplyResult, GitPullOutcome, GitPullPlan, GitScanResult } from '@shared/tools/git/types';
import {
    BranchName,
    CountValue,
    DiscoveryNotice,
    GitConfirmDialog,
    GitIssueLines,
    GitStatusChip,
    ResultFilterBar,
    SubmoduleMoveLines,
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

const PLAN_COLORS: Record<GitPullPlan['kind'], GitChipColor> = {
    pull: 'primary',
    'sync-submodules': 'info',
    latest: 'success',
    skipped: 'warning',
    error: 'error',
};
const OUTCOME_COLORS: Record<GitPullOutcome['status'], GitChipColor> = {
    updated: 'primary',
    latest: 'success',
    skipped: 'warning',
    error: 'error',
};

/** pull を実行できる確認結果か。 */
const isRunnable = (plan: GitPullPlan) => plan.kind === 'pull' || plan.kind === 'sync-submodules';

/** 最新ではない確認結果か。 */
const hasFindings = (plan: GitPullPlan) => plan.kind !== 'latest';

const PullSection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const [result, setResult] = useState<GitScanResult<GitPullPlan> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [confirm, setConfirm] = useState<string[] | null>(null);
    const [outcome, setOutcome] = useState<GitApplyResult<GitPullOutcome> | null>(null);
    const [hideIdle, setHideIdle] = useState(true);

    const scan = async (roots: string[], key: string) => {
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.pull.scan({ runId, env: environment.env, roots, options: {} })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
            setOutcome(null);
            setSelected(new Set(next.items.filter(isRunnable).map(plan => plan.repo.path)));
        }
    };

    const targets = result ? result.items.filter(plan => isRunnable(plan) && selected.has(plan.repo.path)) : [];
    const shown = result ? (hideIdle ? result.items.filter(hasFindings) : result.items) : [];
    const apply = async () => {
        setConfirm(null);
        const next = await run.run('apply', runId =>
            window.agentCliDevkit.gitTools.pull.apply({
                runId,
                env: environment.env,
                selection: targets.map(plan => plan.repo),
            })
        );
        if (next) {
            setOutcome(next);
            setResult(null);
            setScannedKey(null);
        }
    };

    const kindLabel = (kind: GitPullPlan['kind']) => t(`gitTools.pull.kind.${kind}`);
    // スキップ・エラーで 0 の件数は意味を持たないので出さない
    const planCount = (plan: GitPullPlan, value: number) =>
        (plan.kind === 'skipped' || plan.kind === 'error') && value === 0 ? null : value;

    const planColumns: GitTableColumn<GitPullPlan>[] = [
        { key: 'branch', header: t('gitTools.col.branch'), render: plan => <BranchName branch={plan.branch} /> },
        {
            key: 'status',
            header: t('gitTools.col.status'),
            render: plan => <GitStatusChip label={kindLabel(plan.kind)} color={PLAN_COLORS[plan.kind]} />,
        },
        {
            key: 'unpulled',
            header: t('gitTools.pull.colUnpulled'),
            align: 'right',
            render: plan => <CountValue value={planCount(plan, plan.unpulled)} color='primary.main' />,
        },
        {
            key: 'submodules',
            header: (
                <Tooltip title={t('gitTools.pull.submodulesHint')}>
                    <span>{t('gitTools.pull.colSubmodules')}</span>
                </Tooltip>
            ),
            align: 'right',
            render: plan => (
                <CountValue
                    value={plan.hasSubmodules ? planCount(plan, plan.submoduleMoves.length) : null}
                    color='info.main'
                />
            ),
        },
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: plan => (
                <GitIssueLines issues={plan.issues} color={plan.kind === 'error' ? 'error.main' : 'warning.main'} />
            ),
        },
    ];
    const outcomeColumns: GitTableColumn<GitPullOutcome>[] = [
        {
            key: 'status',
            header: t('gitTools.col.result'),
            render: item => (
                <GitStatusChip label={t(`gitTools.pull.outcome.${item.status}`)} color={OUTCOME_COLORS[item.status]} />
            ),
        },
        {
            key: 'commits',
            header: t('gitTools.pull.colPulled'),
            align: 'right',
            render: item => <CountValue value={item.status === 'updated' ? item.commits : null} color='primary.main' />,
        },
        {
            key: 'submodules',
            header: t('gitTools.pull.colSynced'),
            align: 'right',
            render: item => (
                <CountValue
                    value={item.status === 'updated' && item.hasSubmodules ? item.submodules : null}
                    color='primary.main'
                />
            ),
        },
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: item => (
                <GitIssueLines issues={item.issues} color={item.status === 'error' ? 'error.main' : 'warning.main'} />
            ),
        },
    ];

    return (
        <GitEnvSection
            registeredRoots={registeredRoots}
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
                                items={(['updated', 'latest', 'skipped', 'error'] as const).map(status => ({
                                    label: t(`gitTools.pull.outcome.${status}`),
                                    count: outcome.items.filter(item => item.status === status).length,
                                    color: OUTCOME_COLORS[status],
                                }))}
                            />
                            <OutcomeTable
                                title={t('gitTools.common.resultTitle')}
                                items={outcome.items}
                                repoOf={item => item.repo}
                                columns={outcomeColumns}
                            />
                        </Box>
                    )}
                    {result && (
                        <>
                            <DiscoveryNotice discovery={result.discovery} cancelled={result.cancelled} />
                            {result.items.length > 0 && (
                                <ResultFilterBar
                                    summary={(['pull', 'sync-submodules', 'latest', 'skipped', 'error'] as const).map(
                                        kind => ({
                                            label: kindLabel(kind),
                                            count: result.items.filter(plan => plan.kind === kind).length,
                                            color: PLAN_COLORS[kind],
                                        })
                                    )}
                                    filterLabel={t('gitTools.pull.hideIdle')}
                                    filtered={hideIdle}
                                    onFilterChange={setHideIdle}
                                />
                            )}
                            {result.items.length > 0 && shown.length === 0 && (
                                <Typography variant='body2' color='text.secondary' sx={{ mt: 2 }}>
                                    {t('gitTools.pull.noneFound')}
                                </Typography>
                            )}
                            <RepoPlanTable
                                items={shown}
                                repoOf={plan => plan.repo}
                                selectable={isRunnable}
                                selected={selected}
                                onToggle={plan => setSelected(previous => toggleInSet(previous, plan.repo.path))}
                                disabled={run.busy !== null || stale}
                                columns={planColumns}
                                renderDetails={plan =>
                                    plan.submoduleMoves.length > 0 || plan.notes.length > 0 ? (
                                        <>
                                            <SubmoduleMoveLines moves={plan.submoduleMoves} />
                                            <GitIssueLines issues={plan.notes} />
                                        </>
                                    ) : null
                                }
                            />
                            <SelectionBar
                                selectableCount={result.items.filter(isRunnable).length}
                                selectedCount={targets.length}
                                disabled={run.busy !== null || stale}
                                onSelectAll={() =>
                                    setSelected(new Set(result.items.filter(isRunnable).map(plan => plan.repo.path)))
                                }
                                onClear={() => setSelected(new Set())}
                                actionLabel={t('gitTools.pull.apply', { count: targets.length })}
                                onAction={() => setConfirm(targets.map(plan => plan.repo.relative))}
                            />
                        </>
                    )}
                    <GitConfirmDialog
                        lines={confirm}
                        title={t('gitTools.pull.confirmTitle')}
                        body={t('gitTools.pull.confirmBody', { count: confirm?.length ?? 0 })}
                        confirmLabel={t('gitTools.pull.confirmAction')}
                        onCancel={() => setConfirm(null)}
                        onConfirm={() => void apply()}
                    />
                </>
            )}
        </GitEnvSection>
    );
};

/** pull の画面。取り込めるかを確認し、選んだリポジトリだけ pull してサブモジュールを記録コミットへ合わせる。 */
export const GitPullView: React.FC = () => (
    <GitToolPage titleKey='gitTools.pull.title' descKey='gitTools.pull.desc'>
        {({ renderSections }) => renderSections(props => <PullSection {...props} />)}
    </GitToolPage>
);
