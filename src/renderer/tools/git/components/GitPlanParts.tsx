// 「確認 → 選択 → 実行 → 結果」の画面で共通に使う、選べる一覧と結果の一覧
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Box,
    Button,
    Checkbox,
    Collapse,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import type { GitRepoRef } from '@shared/tools/git/types';
import { groupByRoot } from '../gitDisplay';
import { ExpandToggle, RepoName, RootHeading } from './GitParts';

/** 表の 1 列の定義。 */
export interface GitTableColumn<T> {
    key: string;
    header: React.ReactNode;
    render: (item: T) => React.ReactNode;
    align?: 'left' | 'center' | 'right';
    width?: number | string;
}

// 列の左右の余白。ウィンドウの幅が狭いときは詰めて、表を画面の幅に収める。
const CELL_PX = { xs: 1, lg: 2 };

/** 列の見出しの行。 */
function HeaderCells<T>({ columns }: { columns: GitTableColumn<T>[] }) {
    return (
        <>
            {columns.map(column => (
                <TableCell
                    key={column.key}
                    align={column.align}
                    sx={{ width: column.width, whiteSpace: 'nowrap', px: CELL_PX }}
                >
                    {column.header}
                </TableCell>
            ))}
        </>
    );
}

/** 列の値の並び。 */
function BodyCells<T>({ columns, item }: { columns: GitTableColumn<T>[]; item: T }) {
    return (
        <>
            {columns.map(column => (
                <TableCell key={column.key} align={column.align} sx={{ verticalAlign: 'top', px: CELL_PX }}>
                    {column.render(item)}
                </TableCell>
            ))}
        </>
    );
}

interface PlanRowProps<T> {
    item: T;
    repo: GitRepoRef;
    // 直前の行と同じリポジトリなら名前を省く
    repeated: boolean;
    columns: GitTableColumn<T>[];
    selectable: boolean;
    checked: boolean;
    disabled: boolean;
    onToggle: () => void;
    below: React.ReactNode | null;
    details: React.ReactNode | null;
}

function PlanRow<T>({
    item,
    repo,
    repeated,
    columns,
    selectable,
    checked,
    disabled,
    onToggle,
    below,
    details,
}: PlanRowProps<T>) {
    const [open, setOpen] = useState(false);
    const span = columns.length + 3;
    // 下に続く行があるときは、この行の下の罫線を消して 1 件に見せる
    const joined = below !== null || details !== null;
    return (
        <>
            <TableRow hover sx={joined ? { '& > td': { borderBottom: 'none' } } : undefined}>
                <TableCell padding='checkbox' sx={{ verticalAlign: 'top' }}>
                    {selectable && <Checkbox size='small' checked={checked} disabled={disabled} onChange={onToggle} />}
                </TableCell>
                <TableCell sx={{ verticalAlign: 'top', px: CELL_PX }}>
                    {!repeated && <RepoName relative={repo.relative} path={repo.path} />}
                </TableCell>
                <BodyCells columns={columns} item={item} />
                <TableCell sx={{ width: 40, px: 0.5, verticalAlign: 'top' }}>
                    {details && <ExpandToggle open={open} onToggle={() => setOpen(value => !value)} />}
                </TableCell>
            </TableRow>
            {below && (
                <TableRow sx={details ? { '& > td': { borderBottom: 'none' } } : undefined}>
                    <TableCell padding='checkbox' />
                    <TableCell colSpan={span - 1} sx={{ pt: 0, px: CELL_PX }}>
                        {below}
                    </TableCell>
                </TableRow>
            )}
            {details && (
                <TableRow>
                    <TableCell colSpan={span} sx={{ py: 0 }}>
                        <Collapse in={open} unmountOnExit>
                            <Box sx={{ py: 1, pl: 6 }}>{details}</Box>
                        </Collapse>
                    </TableCell>
                </TableRow>
            )}
        </>
    );
}

/**
 * 確認結果を、探索パスごとの表で示す。1 行目はリポジトリ（探索パスからの相対パス）で、その後に columns が続く。
 * 実行できる行にはチェックボックスを、詳細のある行には開閉のボタンを付ける。
 */
export function RepoPlanTable<T>({
    items,
    repoOf,
    keyOf,
    columns,
    selectable,
    selected,
    onToggle,
    disabled,
    renderBelow,
    renderDetails,
}: {
    items: T[];
    repoOf: (item: T) => GitRepoRef;
    // 選択の鍵（省略するとリポジトリのパス）
    keyOf?: (item: T) => string;
    columns: GitTableColumn<T>[];
    selectable: (item: T) => boolean;
    selected: Set<string>;
    onToggle: (item: T) => void;
    disabled: boolean;
    // 行のすぐ下に常に表示する内容
    renderBelow?: (item: T) => React.ReactNode | null;
    // 開閉のボタンで表示する詳細
    renderDetails?: (item: T) => React.ReactNode | null;
}) {
    const { t } = useTranslation();
    const keyFor = keyOf ?? ((item: T) => repoOf(item).path);
    return (
        <>
            {groupByRoot(items, repoOf).map(group => (
                <Box key={group.root}>
                    <RootHeading root={group.root} />
                    <Table size='small'>
                        <TableHead>
                            <TableRow>
                                <TableCell padding='checkbox' />
                                <TableCell sx={{ px: CELL_PX }}>{t('gitTools.col.repository')}</TableCell>
                                <HeaderCells columns={columns} />
                                <TableCell sx={{ px: 0.5 }} />
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {group.items.map((item, index) => {
                                const repo = repoOf(item);
                                const previous = index > 0 ? repoOf(group.items[index - 1]) : null;
                                const key = keyFor(item);
                                const canSelect = selectable(item);
                                return (
                                    <PlanRow
                                        key={key}
                                        item={item}
                                        repo={repo}
                                        repeated={previous?.path === repo.path}
                                        columns={columns}
                                        selectable={canSelect}
                                        checked={canSelect && selected.has(key)}
                                        disabled={disabled}
                                        onToggle={() => onToggle(item)}
                                        below={renderBelow?.(item) ?? null}
                                        details={renderDetails?.(item) ?? null}
                                    />
                                );
                            })}
                        </TableBody>
                    </Table>
                </Box>
            ))}
        </>
    );
}

/** 選択の操作（すべて選択・選択を解除）と、選んだものを実行するボタンを並べる。 */
export const SelectionBar: React.FC<{
    selectableCount: number;
    selectedCount: number;
    disabled: boolean;
    onSelectAll: () => void;
    onClear: () => void;
    actionLabel: string;
    actionColor?: 'primary' | 'error';
    onAction: () => void;
    // 実行のボタンだけを無効にする
    actionDisabled?: boolean;
    note?: React.ReactNode;
}> = ({
    selectableCount,
    selectedCount,
    disabled,
    onSelectAll,
    onClear,
    actionLabel,
    actionColor = 'primary',
    onAction,
    actionDisabled = false,
    note,
}) => {
    const { t } = useTranslation();
    if (selectableCount === 0) return null;
    return (
        <Box sx={{ mt: 2 }}>
            {note}
            <Stack
                direction='row'
                spacing={1}
                sx={{ alignItems: 'center', flexWrap: 'wrap', mt: note ? 1 : 0 }}
                useFlexGap
            >
                <Button size='small' onClick={onSelectAll} disabled={disabled || selectedCount === selectableCount}>
                    {t('gitTools.common.selectAll')}
                </Button>
                <Button size='small' onClick={onClear} disabled={disabled || selectedCount === 0}>
                    {t('gitTools.common.clearSelection')}
                </Button>
                <Typography variant='body2' color='textSecondary' sx={{ mx: 1 }}>
                    {t('gitTools.common.selectedCount', { selected: selectedCount, total: selectableCount })}
                </Typography>
                <Box sx={{ flexGrow: 1 }} />
                <Button
                    variant='contained'
                    color={actionColor}
                    disabled={disabled || actionDisabled || selectedCount === 0}
                    onClick={onAction}
                >
                    {actionLabel}
                </Button>
            </Stack>
        </Box>
    );
};

/** 実行の結果を、探索パスごとの表で示す。1 行目はリポジトリで、その後に columns が続く。 */
export function OutcomeTable<T>({
    title,
    items,
    repoOf,
    keyOf,
    columns,
}: {
    title: string;
    items: T[];
    repoOf: (item: T) => GitRepoRef;
    // 行の鍵（省略するとリポジトリのパス）
    keyOf?: (item: T) => string;
    columns: GitTableColumn<T>[];
}) {
    const { t } = useTranslation();
    const keyFor = keyOf ?? ((item: T) => repoOf(item).path);
    return (
        <Box>
            <Typography variant='subtitle1' sx={{ fontWeight: 600, mt: 1 }}>
                {title}
            </Typography>
            {groupByRoot(items, repoOf).map(group => (
                <Box key={group.root}>
                    <RootHeading root={group.root} />
                    <Table size='small'>
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ px: CELL_PX }}>{t('gitTools.col.repository')}</TableCell>
                                <HeaderCells columns={columns} />
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {group.items.map((item, index) => {
                                const repo = repoOf(item);
                                const previous = index > 0 ? repoOf(group.items[index - 1]) : null;
                                return (
                                    <TableRow key={keyFor(item)} hover>
                                        <TableCell sx={{ verticalAlign: 'top', px: CELL_PX }}>
                                            {previous?.path !== repo.path && (
                                                <RepoName relative={repo.relative} path={repo.path} />
                                            )}
                                        </TableCell>
                                        <BodyCells columns={columns} item={item} />
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </Box>
            ))}
        </Box>
    );
}

/** パスの集合の 1 つを入れ替えた新しい集合を返す。 */
export function toggleInSet(set: Set<string>, value: string): Set<string> {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
}
