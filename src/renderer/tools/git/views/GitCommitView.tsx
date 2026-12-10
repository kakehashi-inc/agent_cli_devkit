import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, Checkbox, FormControlLabel, Paper, Stack, TextField, Typography } from '@mui/material';
import type {
    GitApplyResult,
    GitCommitItem,
    GitCommitOptions,
    GitCommitOutcome,
    GitCommitProject,
    GitCommitSelection,
    GitCommitTarget,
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

const KIND_COLORS: Record<GitCommitTarget['kind'], GitChipColor> = {
    changes: 'primary',
    clean: 'success',
    skipped: 'warning',
    error: 'error',
};
const OUTCOME_COLORS: Record<GitCommitOutcome['status'], GitChipColor> = {
    committed: 'primary',
    skipped: 'warning',
    error: 'error',
};

/**
 * コミットできる対象か。自分の変更がある対象に加え、変更の無い親も、同じプロジェクトのサブモジュールを
 * 選んでいれば（サブモジュールのコミットで参照の更新が生じるため）対象にできる。
 */
function isSelectable(project: GitCommitProject, target: GitCommitTarget, selected: Set<string>): boolean {
    if (target.kind === 'changes') return true;
    return target.subPath === null && target.kind === 'clean' && childSelected(project, selected);
}

/** プロジェクトのサブモジュールのどれかを選んでいるか。 */
function childSelected(project: GitCommitProject, selected: Set<string>): boolean {
    return project.targets.some(target => target.subPath !== null && selected.has(target.path));
}

/** サブモジュールを 1 つも選んでいなければ、参照の更新のためだけに選んでいた変更の無い親を選択から外す。 */
function withoutOrphanParent(project: GitCommitProject, selected: Set<string>): Set<string> {
    if (childSelected(project, selected)) return selected;
    const parent = project.targets.find(target => target.subPath === null && target.kind === 'clean');
    if (!parent || !selected.has(parent.path)) return selected;
    const next = new Set(selected);
    next.delete(parent.path);
    return next;
}

/** 変更・スキップ・エラーのいずれかがあるプロジェクトか。 */
const hasFindings = (project: GitCommitProject) => project.targets.some(target => target.kind !== 'clean');

/** 対象の表示名（探索パスからの相対パス。サブモジュールは「プロジェクト [パス]」）。 */
const targetLabel = (project: GitCommitProject, target: { subPath: string | null }) =>
    target.subPath ? `${project.project.relative} [${target.subPath}]` : project.project.relative;

/** 表の 1 行（プロジェクトと、その中のコミットする対象）。 */
interface CommitRow {
    project: GitCommitProject;
    target: GitCommitTarget;
}

const CommitSection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const [options, setOptions] = useState<GitCommitOptions>({ ignoreSubmodules: false });
    const [scannedOptions, setScannedOptions] = useState<GitCommitOptions>(options);
    const [result, setResult] = useState<GitScanResult<GitCommitProject> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [messages, setMessages] = useState<Record<string, string>>({});
    const [bulkMessage, setBulkMessage] = useState('');
    const [hideIdle, setHideIdle] = useState(true);
    const [confirm, setConfirm] = useState<string[] | null>(null);
    const [outcome, setOutcome] = useState<GitApplyResult<GitCommitOutcome> | null>(null);

    const scan = async (roots: string[], key: string) => {
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.commit.scan({ runId, env: environment.env, roots, options })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
            setScannedOptions(options);
            setOutcome(null);
            setSelected(new Set());
            setMessages({});
        }
    };

    // 実行する対象（プロジェクトの順、プロジェクトの中はサブモジュール → 親の順）
    const selection = useMemo(() => {
        if (!result) return [];
        return result.items
            .map(project => ({
                project,
                targets: project.targets.filter(
                    target => selected.has(target.path) && isSelectable(project, target, selected)
                ),
            }))
            .filter(entry => entry.targets.length > 0);
    }, [result, selected]);
    const selectedTargets = selection.flatMap(entry => entry.targets);
    const missingCount = selectedTargets.filter(target => !(messages[target.path] ?? '').trim()).length;
    const selectablePaths = (projects: GitCommitProject[]) =>
        projects.flatMap(project => {
            const changed = project.targets.filter(target => target.kind === 'changes').map(target => target.path);
            // サブモジュールを選ぶと親も参照の更新のために対象にできる
            const parent = project.targets.find(target => target.subPath === null);
            const withParent =
                parent &&
                parent.kind === 'clean' &&
                project.targets.some(target => target.subPath !== null && target.kind === 'changes')
                    ? [...changed, parent.path]
                    : changed;
            return withParent;
        });

    const setMessage = (path: string, value: string) => {
        setMessages(previous => ({ ...previous, [path]: value }));
        // メッセージを書き始めた対象は選ぶ
        if (value.trim() && !selected.has(path)) setSelected(previous => new Set(previous).add(path));
    };

    const apply = async () => {
        setConfirm(null);
        const payload: GitCommitSelection = {
            options: scannedOptions,
            projects: selection.map(entry => ({
                project: entry.project.project,
                items: entry.targets.map<GitCommitItem>(target => ({
                    path: target.path,
                    message: messages[target.path] ?? '',
                    fingerprint: target.fingerprint,
                })),
            })),
        };
        const next = await run.run('apply', runId =>
            window.agentCliDevkit.gitTools.commit.apply({ runId, env: environment.env, selection: payload })
        );
        if (next) {
            setOutcome(next);
            setResult(null);
            setScannedKey(null);
        }
    };

    const shown = result ? (hideIdle ? result.items.filter(hasFindings) : result.items) : [];
    const firstLine = (text: string) => text.trim().split('\n')[0];

    const rows: CommitRow[] = shown.flatMap(project =>
        project.targets
            .filter(target => target.kind !== 'clean' || target.subPath === null)
            .map(target => ({ project, target }))
    );
    const changeCount = (target: GitCommitTarget, value: number) => (target.kind === 'changes' ? value : null);
    const columns: GitTableColumn<CommitRow>[] = [
        {
            key: 'status',
            header: t('gitTools.col.status'),
            render: ({ target }) => (
                <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                    <GitStatusChip label={t(`gitTools.commit.kind.${target.kind}`)} color={KIND_COLORS[target.kind]} />
                    {target.detached && (
                        <GitStatusChip
                            label={t('gitTools.common.detachedChip')}
                            color='warning'
                            title={t('gitTools.commit.detachedHint')}
                        />
                    )}
                </Stack>
            ),
        },
        {
            key: 'staged',
            header: t('gitTools.commit.colStaged'),
            align: 'right',
            render: ({ target }) => (
                <CountValue value={changeCount(target, target.counts.staged)} color='text.primary' />
            ),
        },
        {
            key: 'unstaged',
            header: t('gitTools.commit.colUnstaged'),
            align: 'right',
            render: ({ target }) => (
                <CountValue value={changeCount(target, target.counts.unstaged)} color='text.primary' />
            ),
        },
        {
            key: 'untracked',
            header: t('gitTools.commit.colUntracked'),
            align: 'right',
            render: ({ target }) => (
                <CountValue value={changeCount(target, target.counts.untracked)} color='text.primary' />
            ),
        },
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: ({ project, target }) => {
                const selectable = isSelectable(project, target, selected);
                const hasChildChanges = project.targets.some(item => item.subPath !== null && item.kind === 'changes');
                return (
                    <>
                        <GitIssueLines
                            issues={target.issues}
                            color={target.kind === 'error' ? 'error.main' : 'warning.main'}
                        />
                        {target.kind === 'clean' && selectable && (
                            <Typography variant='body2' color='info.main'>
                                {t('gitTools.commit.refUpdateNote')}
                            </Typography>
                        )}
                        {target.kind === 'clean' && !selectable && hasChildChanges && (
                            <Typography variant='body2' color='text.secondary'>
                                {t('gitTools.commit.refUpdateHint')}
                            </Typography>
                        )}
                    </>
                );
            },
        },
    ];
    const outcomeColumns: GitTableColumn<GitCommitOutcome>[] = [
        {
            key: 'status',
            header: t('gitTools.col.result'),
            render: item => (
                <GitStatusChip
                    label={t(`gitTools.commit.outcome.${item.status}`)}
                    color={OUTCOME_COLORS[item.status]}
                />
            ),
        },
        {
            key: 'changes',
            header: t('gitTools.commit.colChanges'),
            align: 'right',
            render: item => (
                <CountValue value={item.status === 'committed' ? item.changes : null} color='text.primary' />
            ),
        },
        {
            key: 'hash',
            header: t('gitTools.commit.colHash'),
            render: item =>
                item.hash ? (
                    <Typography variant='body2' sx={{ fontFamily: 'monospace' }}>
                        {item.hash}
                    </Typography>
                ) : null,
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
                <FormControlLabel
                    control={
                        <Checkbox
                            checked={options.ignoreSubmodules}
                            onChange={event => setOptions({ ignoreSubmodules: event.target.checked })}
                        />
                    }
                    label={t('gitTools.common.ignoreSubmodules')}
                />
            }
            optionsKey={JSON.stringify(options)}
            run={run}
            scannedKey={scannedKey}
            onScan={(roots, key) => void scan(roots, key)}
        >
            {stale => {
                const disabled = run.busy !== null || stale;
                return (
                    <>
                        {outcome && (
                            <Box sx={{ mb: 2 }}>
                                {outcome.cancelled && (
                                    <Typography variant='body2' color='warning.main'>
                                        {t('gitTools.common.stoppedNotice')}
                                    </Typography>
                                )}
                                <SummaryChips
                                    items={(['committed', 'skipped', 'error'] as const).map(status => ({
                                        label: t(`gitTools.commit.outcome.${status}`),
                                        count: outcome.items.filter(item => item.status === status).length,
                                        color: OUTCOME_COLORS[status],
                                    }))}
                                />
                                <OutcomeTable
                                    title={t('gitTools.common.resultTitle')}
                                    items={outcome.items}
                                    repoOf={item => ({
                                        ...item.project,
                                        path: item.path,
                                        relative: item.subPath
                                            ? `${item.project.relative} [${item.subPath}]`
                                            : item.project.relative,
                                    })}
                                    columns={outcomeColumns}
                                />
                            </Box>
                        )}
                        {result && (
                            <>
                                <DiscoveryNotice discovery={result.discovery} cancelled={result.cancelled} />
                                {result.items.length > 0 && (
                                    <ResultFilterBar
                                        summary={(['changes', 'skipped', 'error'] as const).map(kind => ({
                                            label: t(`gitTools.commit.kind.${kind}`),
                                            count: result.items.reduce(
                                                (sum, project) =>
                                                    sum + project.targets.filter(target => target.kind === kind).length,
                                                0
                                            ),
                                            color: KIND_COLORS[kind],
                                        }))}
                                        filterLabel={t('gitTools.commit.hideIdle')}
                                        filtered={hideIdle}
                                        onFilterChange={setHideIdle}
                                    />
                                )}
                                {result.items.length > 0 && shown.length === 0 && (
                                    <Typography variant='body2' color='text.secondary' sx={{ mt: 2 }}>
                                        {t('gitTools.commit.noneFound')}
                                    </Typography>
                                )}
                                {selectablePaths(result.items).length > 0 && (
                                    <Paper variant='outlined' sx={{ p: 1.5, my: 1.5 }}>
                                        <Typography variant='body2' sx={{ mb: 1 }}>
                                            {t('gitTools.commit.bulkLabel')}
                                        </Typography>
                                        <Stack direction='row' spacing={1} sx={{ alignItems: 'flex-start' }}>
                                            <TextField
                                                size='small'
                                                fullWidth
                                                multiline
                                                maxRows={4}
                                                placeholder={t('gitTools.commit.messagePlaceholder')}
                                                value={bulkMessage}
                                                disabled={disabled}
                                                onChange={event => setBulkMessage(event.target.value)}
                                            />
                                            <Button
                                                variant='outlined'
                                                sx={{ flexShrink: 0 }}
                                                disabled={
                                                    disabled || !bulkMessage.trim() || selectedTargets.length === 0
                                                }
                                                onClick={() =>
                                                    setMessages(previous => {
                                                        const next = { ...previous };
                                                        for (const target of selectedTargets)
                                                            next[target.path] = bulkMessage;
                                                        return next;
                                                    })
                                                }
                                            >
                                                {t('gitTools.commit.bulkApply')}
                                            </Button>
                                        </Stack>
                                    </Paper>
                                )}
                                <RepoPlanTable
                                    items={rows}
                                    repoOf={row => ({
                                        ...row.project.project,
                                        path: row.target.path,
                                        relative: targetLabel(row.project, row.target),
                                    })}
                                    columns={columns}
                                    selectable={row => isSelectable(row.project, row.target, selected)}
                                    selected={selected}
                                    onToggle={row =>
                                        setSelected(previous =>
                                            withoutOrphanParent(row.project, toggleInSet(previous, row.target.path))
                                        )
                                    }
                                    disabled={disabled}
                                    renderBelow={row => {
                                        if (!isSelectable(row.project, row.target, selected)) return null;
                                        const message = messages[row.target.path] ?? '';
                                        const missing = selected.has(row.target.path) && !message.trim();
                                        const { author } = row.target;
                                        return (
                                            <>
                                                <TextField
                                                    size='small'
                                                    fullWidth
                                                    multiline
                                                    minRows={1}
                                                    maxRows={6}
                                                    placeholder={t('gitTools.commit.messagePlaceholder')}
                                                    value={message}
                                                    disabled={disabled}
                                                    error={missing}
                                                    helperText={
                                                        missing ? t('gitTools.commit.messageRequired') : undefined
                                                    }
                                                    onChange={event => setMessage(row.target.path, event.target.value)}
                                                />
                                                <Typography
                                                    variant='caption'
                                                    color={author ? 'text.secondary' : 'warning.main'}
                                                >
                                                    {author
                                                        ? t('gitTools.commit.author', {
                                                              name: author.name,
                                                              email: author.email,
                                                          })
                                                        : t('gitTools.issue.author-missing')}
                                                </Typography>
                                            </>
                                        );
                                    }}
                                    renderDetails={row =>
                                        row.target.entries.length > 0 ? (
                                            <ChangeList entries={row.target.entries} />
                                        ) : null
                                    }
                                />
                                <SelectionBar
                                    selectableCount={selectablePaths(result.items).length}
                                    selectedCount={selectedTargets.length}
                                    disabled={disabled}
                                    onSelectAll={() => setSelected(new Set(selectablePaths(result.items)))}
                                    onClear={() => setSelected(new Set())}
                                    actionLabel={t('gitTools.commit.apply', { count: selectedTargets.length })}
                                    actionDisabled={missingCount > 0}
                                    onAction={() =>
                                        setConfirm(
                                            selection.flatMap(entry =>
                                                entry.targets.map(
                                                    target =>
                                                        `${targetLabel(entry.project, target)}: ${firstLine(messages[target.path] ?? '')}`
                                                )
                                            )
                                        )
                                    }
                                    note={
                                        missingCount > 0 ? (
                                            <Alert severity='warning'>
                                                {t('gitTools.commit.missingMessages', { count: missingCount })}
                                            </Alert>
                                        ) : undefined
                                    }
                                />
                            </>
                        )}
                        <GitConfirmDialog
                            lines={confirm}
                            title={t('gitTools.commit.confirmTitle')}
                            body={t('gitTools.commit.confirmBody', { count: confirm?.length ?? 0 })}
                            confirmLabel={t('gitTools.commit.confirmAction')}
                            onCancel={() => setConfirm(null)}
                            onConfirm={() => void apply()}
                        />
                    </>
                );
            }}
        </GitEnvSection>
    );
};

/** コミットの画面。コミットできる変更を確認し、選んだリポジトリにメッセージを付けてサブモジュール → 親の順にコミットする。 */
export const GitCommitView: React.FC = () => (
    <GitToolPage titleKey='gitTools.commit.title' descKey='gitTools.commit.desc'>
        {({ renderSections }) => renderSections(props => <CommitSection {...props} />)}
    </GitToolPage>
);
