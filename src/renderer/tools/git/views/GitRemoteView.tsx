import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Grid, TextField, Typography } from '@mui/material';
import type {
    GitApplyResult,
    GitIssue,
    GitRemoteChange,
    GitRemoteEntry,
    GitRemoteOutcome,
    GitRemoteRepo,
    GitRepoRef,
    GitScanResult,
    GitUrlReplaceRule,
} from '@shared/tools/git/types';
import { isValidRemoteUrl, replaceRemoteUrl } from '@shared/tools/git/remoteUrl';
import { DiscoveryNotice, GitConfirmDialog, GitIssueLines, GitStatusChip, SummaryChips } from '../components/GitParts';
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

// 置換元で探した後に入力する、置き換え方
type Replacement = Omit<GitUrlReplaceRule, 'from'>;
const EMPTY_REPLACEMENT: Replacement = { to: '', addSuffix: '', removeSuffix: '' };

// 置換の候補。置き換え方が未入力、または置き換えても変わらない URL は to が null
type RowChange = Omit<GitRemoteChange, 'to'> & { to: string | null };

/** 置換の候補の鍵（リポジトリ・種類・名前）。 */
const changeKey = (repoPath: string, entry: Pick<GitRemoteEntry, 'kind' | 'name'>) =>
    `${repoPath}\n${entry.kind}\n${entry.name}`;

/** 確認結果の表の 1 行（置換元に一致した URL、または URL を読めなかったリポジトリ）。 */
interface RemoteRow {
    repo: GitRepoRef;
    key: string;
    change: RowChange | null;
    // 変更後の URL があり、正しい形式か
    valid: boolean;
    issues: GitIssue[];
}

/** 確認結果から、置換元を含む URL とエラーのリポジトリを表の行にし、置き換え方が入力済みなら変更後の URL を添える。 */
function remoteRows(repos: GitRemoteRepo[], search: string, replacement: Replacement): RemoteRow[] {
    const entered = replacement.to !== '' || replacement.addSuffix !== '' || replacement.removeSuffix !== '';
    return repos.flatMap((repo): RemoteRow[] => {
        if (repo.issues.length > 0) {
            return [
                { repo: repo.repo, key: `${repo.repo.path}\nerror`, change: null, valid: false, issues: repo.issues },
            ];
        }
        return repo.entries
            .filter(entry => search !== '' && entry.url.includes(search))
            .map(entry => {
                const to = entered ? replaceRemoteUrl(entry.url, { from: search, ...replacement }) : null;
                return {
                    repo: repo.repo,
                    key: changeKey(repo.repo.path, entry),
                    change: {
                        repoPath: repo.repo.path,
                        kind: entry.kind,
                        name: entry.name,
                        path: entry.path,
                        from: entry.url,
                        to,
                    },
                    valid: to !== null && isValidRemoteUrl(to),
                    issues: [],
                };
            });
    });
}

/** URL の表示。 */
const UrlText: React.FC<{ url: string; color?: string }> = ({ url, color = 'text.primary' }) => (
    <Typography variant='body2' color={color} sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
        {url}
    </Typography>
);

const ReplaceSection: React.FC<GitSectionProps> = ({ environment, registeredRoots }) => {
    const { t } = useTranslation();
    const run = useGitRun();
    const [search, setSearch] = useState('');
    const [scannedSearch, setScannedSearch] = useState('');
    const [replacement, setReplacement] = useState<Replacement>(EMPTY_REPLACEMENT);
    const [result, setResult] = useState<GitScanResult<GitRemoteRepo> | null>(null);
    const [scannedKey, setScannedKey] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [confirm, setConfirm] = useState<string[] | null>(null);
    const [outcome, setOutcome] = useState<GitApplyResult<GitRemoteOutcome> | null>(null);
    // 実行の結果の表示に使う、リポジトリのパスから表示名への対応
    const [refs, setRefs] = useState<Map<string, GitRepoRef>>(new Map());

    const rows = useMemo(
        () => (result ? remoteRows(result.items, scannedSearch, replacement) : []),
        [result, scannedSearch, replacement]
    );
    const matchCount = rows.filter(row => row.change !== null).length;
    const validRows = rows.filter(row => row.change !== null && row.valid);
    const targets = validRows.filter(row => selected.has(row.key));

    const scan = async (roots: string[], key: string) => {
        const next = await run.run('scan', runId =>
            window.agentCliDevkit.gitTools.remote.scan({ runId, env: environment.env, roots, options: {} })
        );
        if (next) {
            setResult(next);
            setScannedKey(key);
            setScannedSearch(search);
            setOutcome(null);
            // 置換元に一致した URL はすべて選んだ状態から始める（置き換え方を入力するまでは実行できない）
            setSelected(
                new Set(
                    remoteRows(next.items, search, EMPTY_REPLACEMENT)
                        .filter(row => row.change)
                        .map(row => row.key)
                )
            );
            setRefs(new Map(next.items.map(repo => [repo.repo.path, repo.repo])));
        }
    };

    const apply = async () => {
        setConfirm(null);
        const next = await run.run('apply', runId =>
            window.agentCliDevkit.gitTools.remote.apply({
                runId,
                env: environment.env,
                selection: targets.flatMap(row =>
                    row.change && row.change.to !== null ? [{ ...row.change, to: row.change.to }] : []
                ),
            })
        );
        if (next) {
            setOutcome(next);
            setResult(null);
            setScannedKey(null);
        }
    };

    const targetName = (change: Pick<GitRemoteChange, 'kind' | 'name' | 'path'>) =>
        change.kind === 'submodule' ? (change.path ?? change.name) : change.name;
    const refOf = (repoPath: string): GitRepoRef =>
        refs.get(repoPath) ?? { root: '', path: repoPath, relative: repoPath };

    /** 種類・名前・変更前・変更後の列。 */
    function changeColumns<T>(changeOf: (item: T) => RowChange | null): GitTableColumn<T>[] {
        return [
            {
                key: 'kind',
                header: t('gitTools.remote.colKind'),
                render: item => {
                    const change = changeOf(item);
                    return change ? (
                        <GitStatusChip
                            label={t(`gitTools.remote.kind.${change.kind}`)}
                            color={change.kind === 'remote' ? 'default' : 'info'}
                        />
                    ) : null;
                },
            },
            {
                key: 'name',
                header: t('gitTools.remote.colName'),
                render: item => {
                    const change = changeOf(item);
                    return change ? (
                        <Typography variant='body2' sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
                            {targetName(change)}
                        </Typography>
                    ) : null;
                },
            },
            {
                key: 'from',
                header: t('gitTools.remote.colFrom'),
                render: item => {
                    const change = changeOf(item);
                    return change ? <UrlText url={change.from} color='text.secondary' /> : null;
                },
            },
            {
                key: 'to',
                header: t('gitTools.remote.colTo'),
                render: item => {
                    const change = changeOf(item);
                    return change?.to ? <UrlText url={change.to} /> : null;
                },
            },
        ];
    }
    const columns: GitTableColumn<RemoteRow>[] = [
        ...changeColumns<RemoteRow>(row => row.change),
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: row =>
                row.change?.to && !row.valid ? (
                    <Typography variant='body2' color='error.main'>
                        {t('gitTools.remote.invalidPreview')}
                    </Typography>
                ) : (
                    <GitIssueLines issues={row.issues} color='error.main' />
                ),
        },
    ];
    const outcomeColumns: GitTableColumn<GitRemoteOutcome>[] = [
        ...changeColumns<GitRemoteOutcome>(item => item.change),
        {
            key: 'status',
            header: t('gitTools.col.result'),
            render: item => (
                <GitStatusChip
                    label={t(item.ok ? 'gitTools.remote.outcomeOk' : 'gitTools.remote.outcomeFailed')}
                    color={item.ok ? 'primary' : 'error'}
                />
            ),
        },
        {
            key: 'reason',
            header: t('gitTools.col.reason'),
            render: item =>
                item.issue ? (
                    <GitIssueLines issues={[item.issue]} color={item.ok ? 'warning.main' : 'error.main'} />
                ) : null,
        },
    ];

    const urlField = (
        label: string,
        value: string,
        onChange: (value: string) => void,
        options: { helper?: string; required?: boolean; disabled?: boolean } = {}
    ) => (
        <TextField
            size='small'
            fullWidth
            label={label}
            required={options.required}
            helperText={options.helper}
            value={value}
            disabled={run.busy !== null || options.disabled}
            onChange={event => onChange(event.target.value)}
            slotProps={{ htmlInput: { spellCheck: false, style: { fontFamily: 'monospace' } } }}
        />
    );
    // 置換元に一致した URL を見てから入力する、置き換え方の欄
    const replacementField = (
        field: keyof Replacement,
        label: string,
        helper: string | undefined,
        disabled: boolean
    ) => (
        <Grid size={{ xs: 12, sm: 4 }}>
            {urlField(label, replacement[field], value => setReplacement({ ...replacement, [field]: value }), {
                helper,
                disabled,
            })}
        </Grid>
    );

    return (
        <GitEnvSection
            registeredRoots={registeredRoots}
            options={
                <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 6 }}>
                        {urlField(t('gitTools.remote.ruleFrom'), search, setSearch, {
                            helper: t('gitTools.remote.ruleFromHelp'),
                            required: true,
                        })}
                    </Grid>
                </Grid>
            }
            optionsKey={search}
            canScan={search.length > 0}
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
                                    items={[
                                        {
                                            label: t('gitTools.remote.outcomeOk'),
                                            count: outcome.items.filter(item => item.ok).length,
                                            color: 'primary',
                                        },
                                        {
                                            label: t('gitTools.remote.outcomeFailed'),
                                            count: outcome.items.filter(item => !item.ok).length,
                                            color: 'error',
                                        },
                                    ]}
                                />
                                <OutcomeTable
                                    title={t('gitTools.common.resultTitle')}
                                    items={outcome.items}
                                    repoOf={item => refOf(item.change.repoPath)}
                                    keyOf={item => changeKey(item.change.repoPath, item.change)}
                                    columns={outcomeColumns}
                                />
                            </Box>
                        )}
                        {result && (
                            <>
                                <DiscoveryNotice discovery={result.discovery} cancelled={result.cancelled} />
                                {rows.length > 0 && (
                                    <SummaryChips
                                        items={[
                                            {
                                                label: t('gitTools.remote.summaryMatches'),
                                                count: matchCount,
                                                color: 'primary',
                                            },
                                            {
                                                label: t('gitTools.remote.summaryInvalid'),
                                                count: rows.filter(row => row.change?.to && !row.valid).length,
                                                color: 'error',
                                            },
                                            {
                                                label: t('gitTools.remote.summaryError'),
                                                count: rows.filter(row => !row.change).length,
                                                color: 'error',
                                            },
                                        ]}
                                    />
                                )}
                                {result.items.length > 0 && rows.length === 0 && (
                                    <Typography variant='body2' color='text.secondary' sx={{ mt: 2 }}>
                                        {t('gitTools.remote.noMatches')}
                                    </Typography>
                                )}
                                {matchCount > 0 && (
                                    <Grid container spacing={1.5} sx={{ mt: 2 }}>
                                        {replacementField('to', t('gitTools.remote.ruleTo'), undefined, disabled)}
                                        {replacementField(
                                            'addSuffix',
                                            t('gitTools.remote.ruleAddSuffix'),
                                            t('gitTools.remote.ruleSuffixExample'),
                                            disabled
                                        )}
                                        {replacementField(
                                            'removeSuffix',
                                            t('gitTools.remote.ruleRemoveSuffix'),
                                            t('gitTools.remote.ruleSuffixExample'),
                                            disabled
                                        )}
                                    </Grid>
                                )}
                                <RepoPlanTable
                                    items={rows}
                                    repoOf={row => row.repo}
                                    keyOf={row => row.key}
                                    columns={columns}
                                    selectable={row => row.change !== null && row.valid}
                                    selected={selected}
                                    onToggle={row => setSelected(previous => toggleInSet(previous, row.key))}
                                    disabled={disabled}
                                />
                                <SelectionBar
                                    selectableCount={validRows.length}
                                    selectedCount={targets.length}
                                    disabled={disabled}
                                    onSelectAll={() => setSelected(new Set(validRows.map(row => row.key)))}
                                    onClear={() => setSelected(new Set())}
                                    actionLabel={t('gitTools.remote.apply', { count: targets.length })}
                                    onAction={() =>
                                        setConfirm(
                                            targets.flatMap(row =>
                                                row.change
                                                    ? [
                                                          `${row.repo.relative} (${targetName(row.change)}): ${row.change.from} → ${row.change.to}`,
                                                      ]
                                                    : []
                                            )
                                        )
                                    }
                                />
                            </>
                        )}
                        <GitConfirmDialog
                            lines={confirm}
                            title={t('gitTools.remote.confirmTitle')}
                            body={t('gitTools.remote.confirmBody', { count: confirm?.length ?? 0 })}
                            confirmLabel={t('gitTools.remote.confirmAction')}
                            onCancel={() => setConfirm(null)}
                            onConfirm={() => void apply()}
                        />
                    </>
                );
            }}
        </GitEnvSection>
    );
};

/** リモートURL管理の画面。置換の条件に一致するリモートとサブモジュールの URL を探し、選んだものを置き換える。 */
export const GitRemoteView: React.FC = () => (
    <GitToolPage titleKey='gitTools.remote.title' descKey='gitTools.remote.desc'>
        {({ renderSections }) => renderSections(props => <ReplaceSection {...props} />)}
    </GitToolPage>
);
