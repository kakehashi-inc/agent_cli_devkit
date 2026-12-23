import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    CircularProgress,
    Collapse,
    Divider,
    IconButton,
    LinearProgress,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Tooltip,
    Typography,
    type ChipProps,
} from '@mui/material';
import { ArrowForward as ArrowIcon, ExpandLess, ExpandMore, Refresh as RefreshIcon } from '@mui/icons-material';
import { versionStateOf, type CliVersionState } from '@shared/cliUpdate/version';
import { AGENT_MODULES } from '../agents/index';
import {
    isAnyUpdating,
    isUpdatable,
    useCliUpdateStore,
    type CliUpdateRow,
    type CliUpdateSection,
} from '../store/useCliUpdateStore';
import { envId } from '../utils/format';

type RowStatus = CliVersionState | 'queued' | 'running' | 'updated' | 'unchanged' | 'failed';

const STATUS_COLORS: Record<RowStatus, NonNullable<ChipProps['color']>> = {
    available: 'primary',
    current: 'success',
    ahead: 'default',
    unknown: 'warning',
    error: 'error',
    queued: 'default',
    running: 'info',
    updated: 'success',
    unchanged: 'warning',
    failed: 'error',
};

/** 行に表示する状態。更新の途中、更新の結果、版の比較の順に優先する。 */
function statusOf(row: CliUpdateRow): RowStatus {
    if (row.phase !== 'idle') return row.phase;
    const state = versionStateOf(row);
    // 更新の前に CLI が自動で最新になっていた場合は、失敗ではなく最新として扱う
    if (row.outcome?.status === 'unchanged' && state === 'current') return 'current';
    return row.outcome?.status ?? state;
}

/** 版の表示。更新がある行は「今の版 → 更新後の版」、更新した行は新しい版と元の版を示す。 */
const VersionCell: React.FC<{ row: CliUpdateRow }> = ({ row }) => {
    const { t } = useTranslation();
    const state = versionStateOf(row);
    const updatedFrom = row.outcome?.status === 'updated' ? row.outcome.from : null;
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 1 }}>
            <Typography variant='body2' sx={{ fontFamily: 'monospace' }}>
                {row.current ?? t('cliUpdate.unknownVersion')}
            </Typography>
            {(state === 'available' || state === 'unknown') && (
                <>
                    <ArrowIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    <Typography
                        variant='body2'
                        color={state === 'available' ? 'primary.main' : 'text.secondary'}
                        sx={{ fontFamily: 'monospace', fontWeight: state === 'available' ? 600 : 400 }}
                    >
                        {row.latest ?? t('cliUpdate.unknownVersion')}
                    </Typography>
                </>
            )}
            {updatedFrom && (
                <Typography variant='caption' color='text.secondary'>
                    {t('cliUpdate.updatedFrom', { version: updatedFrom })}
                </Typography>
            )}
        </Box>
    );
};

/** CLI 1 つの行。CLI の出力か、版を取得できなかった理由があれば開いて見られる。 */
const CliRow: React.FC<{ row: CliUpdateRow; disabled: boolean }> = ({ row, disabled }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const selected = useCliUpdateStore(state => !state.deselected.has(row.key));
    const setSelected = useCliUpdateStore(state => state.setSelected);
    const module = AGENT_MODULES.find(candidate => candidate.id === row.agentId);
    const name = module ? t(module.dashboardLabelKey ?? module.labelKey) : row.agentId;
    const updatable = isUpdatable(row);
    const status = statusOf(row);
    const details = row.outcome ? row.outcome.output || t('cliUpdate.noOutput') : row.detail;
    const cellSx = details && open ? { borderBottom: 0 } : undefined;
    return (
        <>
            <TableRow hover>
                <TableCell padding='checkbox' sx={cellSx}>
                    <Checkbox
                        size='small'
                        checked={updatable && selected}
                        disabled={disabled || !updatable}
                        onChange={event => setSelected([row.key], event.target.checked)}
                        slotProps={{ input: { 'aria-label': t('cliUpdate.selectRow', { name }) } }}
                    />
                </TableCell>
                <TableCell sx={cellSx}>
                    <Typography variant='body2' sx={{ fontWeight: 600 }}>
                        {name}
                    </Typography>
                    <Typography variant='caption' color='text.secondary' sx={{ fontFamily: 'monospace' }}>
                        {row.commandLine}
                    </Typography>
                </TableCell>
                <TableCell sx={cellSx}>
                    <VersionCell row={row} />
                </TableCell>
                <TableCell sx={cellSx}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Chip
                            size='small'
                            variant='outlined'
                            color={STATUS_COLORS[status]}
                            label={t(`cliUpdate.state.${status}`)}
                            icon={status === 'running' ? <CircularProgress size={12} color='inherit' /> : undefined}
                        />
                        {details && (
                            <Tooltip title={t(open ? 'cliUpdate.hideOutput' : 'cliUpdate.showOutput')}>
                                <IconButton
                                    size='small'
                                    aria-label={t(open ? 'cliUpdate.hideOutput' : 'cliUpdate.showOutput')}
                                    aria-expanded={open}
                                    onClick={() => setOpen(value => !value)}
                                >
                                    {open ? <ExpandLess fontSize='small' /> : <ExpandMore fontSize='small' />}
                                </IconButton>
                            </Tooltip>
                        )}
                    </Box>
                </TableCell>
            </TableRow>
            {details && (
                <TableRow>
                    <TableCell colSpan={4} sx={{ py: 0, ...(open ? {} : { borderBottom: 0 }) }}>
                        <Collapse in={open} unmountOnExit>
                            <Box
                                component='pre'
                                sx={{
                                    m: 0,
                                    mb: 1.5,
                                    p: 1.5,
                                    maxHeight: 240,
                                    overflow: 'auto',
                                    borderRadius: 1,
                                    bgcolor: 'action.hover',
                                    fontFamily: 'monospace',
                                    fontSize: '0.8rem',
                                    whiteSpace: 'pre-wrap',
                                    overflowWrap: 'anywhere',
                                }}
                            >
                                {details}
                            </Box>
                        </Collapse>
                    </TableCell>
                </TableRow>
            )}
        </>
    );
};

/** 表の見出しに置く、環境 1 つの中の選べる行をまとめて切り替えるチェックボックス。 */
const SelectAllCheckbox: React.FC<{ rows: CliUpdateRow[]; disabled: boolean }> = ({ rows, disabled }) => {
    const { t } = useTranslation();
    const deselected = useCliUpdateStore(state => state.deselected);
    const setSelected = useCliUpdateStore(state => state.setSelected);
    const updatable = rows.filter(isUpdatable);
    const selectedCount = updatable.filter(row => !deselected.has(row.key)).length;
    return (
        <Checkbox
            size='small'
            checked={updatable.length > 0 && selectedCount === updatable.length}
            indeterminate={selectedCount > 0 && selectedCount < updatable.length}
            disabled={disabled || updatable.length === 0}
            onChange={event =>
                setSelected(
                    updatable.map(row => row.key),
                    event.target.checked
                )
            }
            slotProps={{ input: { 'aria-label': t('cliUpdate.selectAll') } }}
        />
    );
};

/** 環境 1 つの選んだ行の、更新の開始と中止。選べる行が無ければ何も出さない。 */
const UpdateBar: React.FC<{ section: CliUpdateSection; rows: CliUpdateRow[] }> = ({ section, rows }) => {
    const { t } = useTranslation();
    const deselected = useCliUpdateStore(state => state.deselected);
    const update = useCliUpdateStore(state => state.update);
    const stop = useCliUpdateStore(state => state.stop);
    const { env, run } = section;

    if (run !== 'idle') {
        const remaining = rows.filter(row => row.phase !== 'idle').length;
        return (
            <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
                <CircularProgress size={20} />
                <Typography variant='body2' sx={{ flexGrow: 1 }}>
                    {run === 'stopping' ? t('cliUpdate.stopping') : t('cliUpdate.updating', { count: remaining })}
                </Typography>
                <Button variant='outlined' color='inherit' disabled={run === 'stopping'} onClick={() => stop(env)}>
                    {t('cliUpdate.stop')}
                </Button>
            </Box>
        );
    }
    const updatable = rows.filter(isUpdatable);
    if (updatable.length === 0) return null;
    const selectedCount = updatable.filter(row => !deselected.has(row.key)).length;
    return (
        <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant='contained' disabled={selectedCount === 0} onClick={() => void update(env)}>
                {t('cliUpdate.update', { count: selectedCount })}
            </Button>
        </Box>
    );
};

/** 環境 1 つ分の一覧と更新の操作。確認が終わるまでは進行中の表示を出す。 */
const EnvironmentSection: React.FC<{ section: CliUpdateSection }> = ({ section }) => {
    const { t } = useTranslation();
    const { env, label, rows, error } = section;
    const title = env.kind === 'wsl' ? t('cliUpdate.wsl', { distro: label }) : label;
    const disabled = section.run !== 'idle';
    return (
        <Paper component='section' aria-label={title} variant='outlined' sx={{ p: 2, mb: 3 }}>
            <Typography variant='h6' component='h2' sx={{ mb: 1 }}>
                {title}
            </Typography>
            {rows === null ? (
                <Box>
                    <LinearProgress />
                    <Typography variant='body2' color='text.secondary' sx={{ mt: 1 }}>
                        {t('cliUpdate.checking')}
                    </Typography>
                </Box>
            ) : error !== null ? (
                <Alert severity='error'>{t('cliUpdate.checkFailed', { error })}</Alert>
            ) : rows.length === 0 ? (
                <Typography variant='body2' color='text.secondary'>
                    {t('cliUpdate.noCli')}
                </Typography>
            ) : (
                <>
                    <Table size='small' sx={{ tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow>
                                <TableCell padding='checkbox'>
                                    <SelectAllCheckbox rows={rows} disabled={disabled} />
                                </TableCell>
                                <TableCell sx={{ width: '30%' }}>{t('cliUpdate.col.cli')}</TableCell>
                                <TableCell>{t('cliUpdate.col.version')}</TableCell>
                                <TableCell sx={{ width: '34%' }}>{t('cliUpdate.col.status')}</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {rows.map(row => (
                                <CliRow key={row.key} row={row} disabled={disabled} />
                            ))}
                        </TableBody>
                    </Table>
                    <UpdateBar section={section} rows={rows} />
                </>
            )}
        </Paper>
    );
};

/**
 * 「CLIアップデート」の画面。環境ごとのセクションに、入っている CLI の版と更新後の版を並べ、選んだものを環境ごとに更新する。
 * 開いたときに版を確認する。更新中に離れて戻ったときは、確認し直さずに進み具合と結果を表示する。
 */
export const CliUpdate: React.FC = () => {
    const { t } = useTranslation();
    const { sections, loading, loadFailed, load, clear } = useCliUpdateStore();
    const checking = loading || sections.some(section => section.rows === null);
    const native = sections.filter(section => section.env.kind === 'native');
    const wsl = sections.filter(section => section.env.kind === 'wsl');

    useEffect(() => {
        if (useCliUpdateStore.getState().sections.length === 0) void load();
        return clear;
    }, [load, clear]);

    return (
        <Box sx={{ p: 3 }}>
            <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 }}>
                <Box>
                    <Typography variant='h4' component='h1' sx={{ mb: 1 }}>
                        {t('cliUpdate.title')}
                    </Typography>
                    <Typography variant='body2' color='text.secondary'>
                        {t('cliUpdate.desc')}
                    </Typography>
                </Box>
                <Button
                    variant='outlined'
                    startIcon={<RefreshIcon />}
                    disabled={checking || isAnyUpdating(sections)}
                    onClick={() => void load(true)}
                    sx={{ flexShrink: 0 }}
                >
                    {t('common.refresh')}
                </Button>
            </Box>
            {loading ? (
                <Typography>{t('common.loading')}</Typography>
            ) : loadFailed ? (
                <Alert severity='error'>{t('common.environmentsError')}</Alert>
            ) : (
                <>
                    {native.map(section => (
                        <EnvironmentSection key={envId(section.env)} section={section} />
                    ))}
                    {native.length > 0 && wsl.length > 0 && <Divider sx={{ mb: 3 }} />}
                    {wsl.map(section => (
                        <EnvironmentSection key={envId(section.env)} section={section} />
                    ))}
                </>
            )}
        </Box>
    );
};
