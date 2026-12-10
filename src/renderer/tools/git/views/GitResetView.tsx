import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Checkbox, FormControlLabel, Stack, Tooltip, Typography } from '@mui/material';
import type {
    GitApplyResult,
    GitResetOptions,
    GitResetOutcome,
    GitResetPlan,
    GitScanResult,
} from '@shared/tools/git/types';
import {
    ChangeList,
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

const PLAN_COLORS: Record<GitResetPlan['kind'], GitChipColor> = {
    reset: 'primary',
    clean: 'success',
    skipped: 'warning',
    error: 'error',
};
const OUTCOME_COLORS: Record<GitResetOutcome['status'], GitChipColor> = {
    reset: 'primary',
    skipped: 'warning',
    error: 'error',
};

const isRunnable = (plan: GitResetPlan) => plan.kind === 'reset';

/** 破棄する変更があるか、スキップかエラーの確認結果か。 */
const hasFindings = (plan: GitResetPlan) => plan.kind !== 'clean';

const ResetSection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const [options, setOptions] = useState<GitResetOptions>({ includeUntracked: false, ignoreSubmodules: false });
    const [scannedOptions, setScannedOptions] = useState<GitResetOptions>(options);
    const [result, setResult] = useState<GitScanResult<GitResetPlan> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    // 取り消せない操作なので、確認の後も何も選ばない状態から始める
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [confirm, setConfirm] = useState<string[] | null>(null);
    const [outcome, setOutcome] = useState<GitApplyResult<GitResetOutcome> | null>(null);
    const [hideIdle, setHideIdle] = useState(true);

    const scan = async (roots: string[], key: string) => {
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.reset.scan({ runId, env: environment.env, roots, options })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
            setScannedOptions(options);
            setOutcome(null);
            setSelected(new Set());
        }
    };

    const targets = result ? result.items.filter(plan => isRunnable(plan) && selected.has(plan.repo.path)) : [];
    const shown = result ? (hideIdle ? result.items.filter(hasFindings) : result.items) : [];
    const apply = async () => {
        setConfirm(null);
        const next = await run.run('apply', runId =>
            window.agentCliDevkit.gitTools.reset.apply({
                runId,
                env: environment.env,
                selection: {
                    options: scannedOptions,
                    targets: targets.map(plan => ({ repo: plan.repo, fingerprint: plan.fingerprint })),
                },
            })
        );
        if (next) {
            setOutcome(next);
            setResult(null);
            setScannedKey(null);
        }
    };

    const kindLabel = (kind: GitResetPlan['kind']) => t(`gitTools.reset.kind.${kind}`);
    const runnableCount = (plan: GitResetPlan, value: number) => (plan.kind === 'reset' ? value : null);
    // 確認の画面に並べる、破棄するファイルの件数
    const confirmLine = (plan: GitResetPlan) =>
        scannedOptions.includeUntracked
            ? t('gitTools.reset.confirmLineWithUntracked', {
                  repo: plan.repo.relative,
                  tracked: plan.tracked.length,
                  untracked: plan.untracked.length,
              })
            : t('gitTools.reset.confirmLine', { repo: plan.repo.relative, tracked: plan.tracked.length });

    const planColumns: GitTableColumn<GitResetPlan>[] = [
        {
            key: 'status',
            header: t('gitTools.col.status'),
            render: plan => (
                <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                    <GitStatusChip label={kindLabel(plan.kind)} color={PLAN_COLORS[plan.kind]} />
                    {plan.detached && (
                        <GitStatusChip
                            label={t('gitTools.common.detachedChip')}
                            color='warning'
                            title={t('gitTools.reset.detachedHint')}
                        />
                    )}
                </Stack>
            ),
        },
        {
            key: 'tracked',
            header: t('gitTools.reset.colTracked'),
            align: 'right',
            render: plan => <CountValue value={runnableCount(plan, plan.tracked.length)} />,
        },
        {
            key: 'untracked',
            header: t('gitTools.reset.colUntracked'),
            align: 'right',
            // 削除しない新規ファイルは強調しない
            render: plan => (
                <CountValue
                    value={runnableCount(plan, plan.untrackedCount)}
                    color={scannedOptions.includeUntracked ? undefined : 'text.primary'}
                />
            ),
        },
        {
            key: 'submodules',
            header: (
                <Tooltip title={t('gitTools.reset.submodulesHint')}>
                    <span>{t('gitTools.reset.colSubmodules')}</span>
                </Tooltip>
            ),
            align: 'right',
            render: plan => (
                <CountValue
                    value={plan.hasSubmodules ? runnableCount(plan, plan.submoduleMoves.length) : null}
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
    const outcomeColumns: GitTableColumn<GitResetOutcome>[] = [
        {
            key: 'status',
            header: t('gitTools.col.result'),
            render: item => (
                <GitStatusChip label={t(`gitTools.reset.outcome.${item.status}`)} color={OUTCOME_COLORS[item.status]} />
            ),
        },
        {
            key: 'tracked',
            header: t('gitTools.reset.colTracked'),
            align: 'right',
            render: item => <CountValue value={item.status === 'reset' ? item.tracked : null} color='text.primary' />,
        },
        {
            key: 'untracked',
            header: t('gitTools.reset.colUntracked'),
            align: 'right',
            render: item => <CountValue value={item.status === 'reset' ? item.untracked : null} color='text.primary' />,
        },
        {
            key: 'submodules',
            header: t('gitTools.reset.colRestored'),
            align: 'right',
            render: item => (
                <CountValue
                    value={item.status === 'reset' && item.hasSubmodules ? item.submodules : null}
                    color='text.primary'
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
            options={
                <Stack>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeUntracked}
                                onChange={event => setOptions({ ...options, includeUntracked: event.target.checked })}
                            />
                        }
                        label={t('gitTools.reset.includeUntracked')}
                    />
                    <Typography variant='caption' color='text.secondary' sx={{ ml: 4, mt: -0.5, mb: 0.5 }}>
                        {t('gitTools.reset.includeUntrackedHint')}
                    </Typography>
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.ignoreSubmodules}
                                onChange={event => setOptions({ ...options, ignoreSubmodules: event.target.checked })}
                            />
                        }
                        label={t('gitTools.common.ignoreSubmodules')}
                    />
                </Stack>
            }
            optionsKey={JSON.stringify(options)}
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
                                items={(['reset', 'skipped', 'error'] as const).map(status => ({
                                    label: t(`gitTools.reset.outcome.${status}`),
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
                                    summary={(['reset', 'clean', 'skipped', 'error'] as const).map(kind => ({
                                        label: kindLabel(kind),
                                        count: result.items.filter(plan => plan.kind === kind).length,
                                        color: PLAN_COLORS[kind],
                                    }))}
                                    filterLabel={t('gitTools.reset.hideIdle')}
                                    filtered={hideIdle}
                                    onFilterChange={setHideIdle}
                                />
                            )}
                            {result.items.length > 0 && shown.length === 0 && (
                                <Typography variant='body2' color='text.secondary' sx={{ mt: 2 }}>
                                    {t('gitTools.reset.noneFound')}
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
                                    plan.kind === 'reset' || plan.notes.length > 0 ? (
                                        <>
                                            <ChangeList entries={[...plan.tracked, ...plan.untracked]} />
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
                                actionLabel={t('gitTools.reset.apply', { count: targets.length })}
                                actionColor='error'
                                onAction={() => setConfirm(targets.map(confirmLine))}
                            />
                        </>
                    )}
                    <GitConfirmDialog
                        lines={confirm}
                        title={t('gitTools.reset.confirmTitle')}
                        body={t('gitTools.reset.confirmBody', { count: confirm?.length ?? 0 })}
                        warning={t('gitTools.common.irreversible')}
                        confirmLabel={t('gitTools.reset.confirmAction')}
                        destructive
                        onCancel={() => setConfirm(null)}
                        onConfirm={() => void apply()}
                    />
                </>
            )}
        </GitEnvSection>
    );
};

/** 変更の破棄の画面。破棄できる変更を確認し、選んだリポジトリだけ未コミットの変更を破棄する（元に戻せない）。 */
export const GitResetView: React.FC = () => (
    <GitToolPage titleKey='gitTools.reset.title' descKey='gitTools.reset.desc'>
        {({ renderSections }) => renderSections(props => <ResetSection {...props} />)}
    </GitToolPage>
);
