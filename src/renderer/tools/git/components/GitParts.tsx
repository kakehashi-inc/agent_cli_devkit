// Git支援の画面で共通に使う小さな表示部品
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Alert,
    Box,
    Button,
    Chip,
    Collapse,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    FormControlLabel,
    IconButton,
    Stack,
    Switch,
    Tooltip,
    Typography,
    type ChipProps,
} from '@mui/material';
import { ContentCopy as CopyIcon, ExpandLess, ExpandMore } from '@mui/icons-material';
import type { GitChangeEntry, GitDiscovery, GitIssue, GitSubmoduleMove } from '@shared/tools/git/types';
import { StackedDialogFocus } from '../../../components/settings/StackedDialogFocus';
import { describeChange, describeMove, issueText } from '../gitDisplay';

// 変更の一覧を最初に表示する件数
const INITIAL_CHANGE_ROWS = 20;

export type GitChipColor = NonNullable<ChipProps['color']>;

/** 結果の状態を色付きのチップで示す（表の列で 1 文字ずつ折り返さないよう、文言は折り返さない）。 */
export const GitStatusChip: React.FC<{ label: string; color: GitChipColor; title?: string }> = ({
    label,
    color,
    title,
}) => (
    <Tooltip title={title ?? ''} disableHoverListener={!title}>
        <Chip label={label} color={color} size='small' variant='outlined' />
    </Tooltip>
);

/** 件数。0 は薄く、1 以上は color で強調する。null は何も出さない。 */
export const CountValue: React.FC<{ value: number | null; color?: string }> = ({ value, color = 'warning.main' }) =>
    value === null ? null : (
        <Typography
            variant='body2'
            color={value > 0 ? color : 'text.disabled'}
            sx={{ fontWeight: value > 0 ? 600 : 400 }}
        >
            {value}
        </Typography>
    );

/** ブランチ名。どのブランチにもいない (detached HEAD) ときはそのことを注意の色で示す。 */
export const BranchName: React.FC<{ branch: string | null }> = ({ branch }) => {
    const { t } = useTranslation();
    return (
        <Typography
            variant='body2'
            sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}
            color={branch ? 'text.primary' : 'warning.main'}
        >
            {branch ?? t('gitTools.common.detachedBranch')}
        </Typography>
    );
};

/** 問題・理由の一覧を小さな文字で並べる。 */
export const GitIssueLines: React.FC<{ issues: GitIssue[]; color?: string }> = ({
    issues,
    color = 'text.secondary',
}) => {
    const { t } = useTranslation();
    if (issues.length === 0) return null;
    return (
        <Box>
            {issues.map((issue, index) => (
                <Typography key={index} variant='body2' color={color} sx={{ overflowWrap: 'anywhere' }}>
                    {issueText(t, issue)}
                </Typography>
            ))}
        </Box>
    );
};

/** パスをクリップボードへコピーするボタン。 */
export const CopyPathButton: React.FC<{ path: string }> = ({ path }) => {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);
    return (
        <Tooltip title={copied ? t('gitTools.common.copied') : t('gitTools.common.copyPath')}>
            <IconButton
                size='small'
                aria-label={t('gitTools.common.copyPath')}
                onClick={() => {
                    void navigator.clipboard.writeText(path).then(() => {
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                    });
                }}
            >
                <CopyIcon fontSize='inherit' />
            </IconButton>
        </Tooltip>
    );
};

/** リポジトリの表示（探索パスからの相対パスと、コピーのボタン。フルパスはツールチップで示す）。 */
export const RepoName: React.FC<{ relative: string; path: string; suffix?: React.ReactNode }> = ({
    relative,
    path,
    suffix,
}) => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
        <Tooltip title={path}>
            <Typography variant='body2' sx={{ fontFamily: 'monospace', fontWeight: 600, overflowWrap: 'break-word' }}>
                {relative}
            </Typography>
        </Tooltip>
        <CopyPathButton path={path} />
        {suffix}
    </Box>
);

/** 探索パスの見出し（その下に、この探索パスからの相対パスでリポジトリを並べる）。 */
export const RootHeading: React.FC<{ root: string }> = ({ root }) => (
    <Typography
        variant='subtitle1'
        sx={{ fontFamily: 'monospace', fontWeight: 600, mt: 2, mb: 0.5, overflowWrap: 'anywhere' }}
    >
        {root}
    </Typography>
);

/** 変更されたファイルの一覧。最初は INITIAL_CHANGE_ROWS 件だけを表示する。 */
export const ChangeList: React.FC<{ entries: GitChangeEntry[] }> = ({ entries }) => {
    const { t } = useTranslation();
    const [showAll, setShowAll] = useState(false);
    const shown = showAll ? entries : entries.slice(0, INITIAL_CHANGE_ROWS);
    return (
        <Box sx={{ pl: 1 }}>
            {shown.map(entry => {
                const { label } = describeChange(t, entry.xy);
                return (
                    <Box key={`${entry.xy}:${entry.path}`} sx={{ display: 'flex', gap: 1, alignItems: 'baseline' }}>
                        <Tooltip title={t('gitTools.change.codeTooltip', { code: entry.xy })}>
                            <Typography
                                variant='caption'
                                color='text.secondary'
                                sx={{ minWidth: 140, flexShrink: 0, whiteSpace: 'nowrap' }}
                            >
                                {label}
                            </Typography>
                        </Tooltip>
                        <Typography variant='body2' sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
                            {entry.origPath ? `${entry.origPath} → ${entry.path}` : entry.path}
                        </Typography>
                    </Box>
                );
            })}
            {entries.length > INITIAL_CHANGE_ROWS && (
                <Button size='small' onClick={() => setShowAll(value => !value)} sx={{ mt: 0.5 }}>
                    {showAll
                        ? t('gitTools.common.showLess')
                        : t('gitTools.common.showMore', { count: entries.length - INITIAL_CHANGE_ROWS })}
                </Button>
            )}
        </Box>
    );
};

/** サブモジュールを記録コミットへ移動する内容の一覧。 */
export const SubmoduleMoveLines: React.FC<{ moves: GitSubmoduleMove[] }> = ({ moves }) => {
    const { t } = useTranslation();
    if (moves.length === 0) return null;
    return (
        <Box>
            {moves.map(move => (
                <Typography key={move.path} variant='body2' sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
                    {describeMove(t, move)}
                </Typography>
            ))}
        </Box>
    );
};

/** 詳細を開閉するボタン。 */
export const ExpandToggle: React.FC<{ open: boolean; onToggle: () => void; label?: string }> = ({
    open,
    onToggle,
    label,
}) => {
    const { t } = useTranslation();
    return (
        <IconButton size='small' onClick={onToggle} aria-label={label ?? t('gitTools.common.details')}>
            {open ? <ExpandLess fontSize='small' /> : <ExpandMore fontSize='small' />}
        </IconButton>
    );
};

/** 状態ごとの件数をチップで並べる。count が 0 のものは出さない。 */
export const SummaryChips: React.FC<{ items: { label: string; count: number; color: GitChipColor }[] }> = ({
    items,
}) => (
    <Stack direction='row' spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {items
            .filter(item => item.count > 0)
            .map(item => (
                <Chip
                    key={item.label}
                    label={`${item.label} ${item.count}`}
                    color={item.color}
                    size='small'
                    variant='filled'
                />
            ))}
    </Stack>
);

/** 確認結果の上の行。件数の集計と、表示を絞り込むスイッチを並べる。 */
export const ResultFilterBar: React.FC<{
    summary: { label: string; count: number; color: GitChipColor }[];
    filterLabel: string;
    filtered: boolean;
    onFilterChange: (filtered: boolean) => void;
}> = ({ summary, filterLabel, filtered, onFilterChange }) => (
    <Stack direction='row' spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <SummaryChips items={summary} />
        <FormControlLabel
            control={<Switch checked={filtered} onChange={event => onFilterChange(event.target.checked)} />}
            label={filterLabel}
        />
    </Stack>
);

/**
 * 探索の結果の知らせ。見つからなかった起点、読めなかったディレクトリ、リポジトリが無いこと、中止したことを示す。
 */
export const DiscoveryNotice: React.FC<{ discovery: GitDiscovery; cancelled: boolean }> = ({
    discovery,
    cancelled,
}) => {
    const { t } = useTranslation();
    const [showWarnings, setShowWarnings] = useState(false);
    const missing = discovery.roots.filter(root => root.resolved === null).map(root => root.input);
    return (
        <Stack spacing={1} sx={{ mb: 1 }}>
            {cancelled && <Alert severity='warning'>{t('gitTools.common.cancelledNotice')}</Alert>}
            {missing.length > 0 && (
                <Alert severity='warning' sx={{ overflowWrap: 'anywhere' }}>
                    {t('gitTools.common.missingRoots', { paths: missing.join(', ') })}
                </Alert>
            )}
            {discovery.warnings.length > 0 && (
                <Alert
                    severity='info'
                    action={<ExpandToggle open={showWarnings} onToggle={() => setShowWarnings(value => !value)} />}
                >
                    {t('gitTools.common.unreadableDirs', { count: discovery.warnings.length })}
                    <Collapse in={showWarnings}>
                        {discovery.warnings.map(warning => (
                            <Typography
                                key={warning}
                                variant='caption'
                                component='div'
                                sx={{ fontFamily: 'monospace' }}
                            >
                                {warning}
                            </Typography>
                        ))}
                    </Collapse>
                </Alert>
            )}
            {!cancelled && discovery.repos.length === 0 && (
                <Alert severity='info'>{t('gitTools.common.noRepositories')}</Alert>
            )}
        </Stack>
    );
};

/**
 * 実行の確認ダイアログ。対象の一覧を示し、destructive なら確定のボタンを赤にする。
 * lines が null の間は閉じている。
 */
export const GitConfirmDialog: React.FC<{
    lines: string[] | null;
    title: string;
    body: string;
    warning?: string;
    confirmLabel: string;
    destructive?: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}> = ({ lines, title, body, warning, confirmLabel, destructive = false, onCancel, onConfirm }) => {
    const { t } = useTranslation();
    return (
        <>
            <StackedDialogFocus open={lines !== null} />
            <Dialog open={lines !== null} onClose={onCancel} maxWidth='sm' fullWidth>
                <DialogTitle>{title}</DialogTitle>
                <DialogContent>
                    <DialogContentText sx={{ mb: 1 }}>{body}</DialogContentText>
                    {warning && (
                        <Alert severity={destructive ? 'error' : 'warning'} sx={{ mb: 1 }}>
                            {warning}
                        </Alert>
                    )}
                    <Box sx={{ maxHeight: 280, overflowY: 'auto' }}>
                        {(lines ?? []).map((line, index) => (
                            <Typography
                                key={index}
                                variant='body2'
                                sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}
                            >
                                {line}
                            </Typography>
                        ))}
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onCancel}>{t('gitTools.common.cancel')}</Button>
                    <Button variant='contained' color={destructive ? 'error' : 'primary'} onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};
