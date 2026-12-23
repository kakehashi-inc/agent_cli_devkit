import React from 'react';
import { Box, Checkbox, Collapse, IconButton, Table, TableBody, TableCell, TableRow, Typography } from '@mui/material';
import { KeyboardArrowDown as ExpandIcon, KeyboardArrowRight as CollapseIcon } from '@mui/icons-material';
import type { CleanupCandidate } from '@shared/agents/types';
import { formatBytes, formatCount } from '../../utils/format';
import { CleanupCandidateNotice } from './CleanupDeleteDialogs';

// ファイル数とサイズの列の幅（px）。環境や候補が違っても数字の位置を揃える。
const FILES_COLUMN_WIDTH = 110;
const SIZE_COLUMN_WIDTH = 150;
// チェックボックスの列の幅（px）。子要素の表は小さいチェックボックスと左右の余白が入る幅にする。
const CHECKBOX_COLUMN_WIDTH = 48;
const CHILD_CHECKBOX_COLUMN_WIDTH = 66;
// 名前の列の幅（表全体に対する割合）。
const NAME_COLUMN_WIDTH = '32%';
// 展開ボタンの幅（px）。ボタンの無い行も、この幅だけ空けて名前の位置を揃える。
const EXPAND_BUTTON_WIDTH = 34;

/** 候補の表の列の幅。テーブルの先頭に置き、テーブルは固定レイアウトにする。 */
export const CleanupColumns: React.FC = () => (
    <colgroup>
        <col style={{ width: CHECKBOX_COLUMN_WIDTH }} />
        <col style={{ width: NAME_COLUMN_WIDTH }} />
        <col />
        <col style={{ width: FILES_COLUMN_WIDTH }} />
        <col style={{ width: SIZE_COLUMN_WIDTH }} />
    </colgroup>
);

/** 候補の行の下で展開する領域。右端を親の表の右端に揃える。 */
export const CleanupChildRegion: React.FC<{ open: boolean; children: React.ReactNode }> = ({ open, children }) => (
    <TableRow>
        <TableCell sx={{ py: 0, pr: 0, border: 0 }} colSpan={5}>
            <Collapse in={open} timeout='auto' unmountOnExit>
                <Box sx={{ pl: 6, py: 1 }}>{children}</Box>
            </Collapse>
        </TableCell>
    </TableRow>
);

/** 子要素の表。ファイル数とサイズの列を親の表の列に揃える。 */
export const CleanupChildTable: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <Table size='small' sx={{ tableLayout: 'fixed' }}>
        <colgroup>
            <col style={{ width: CHILD_CHECKBOX_COLUMN_WIDTH }} />
            <col />
            <col style={{ width: FILES_COLUMN_WIDTH }} />
            <col style={{ width: SIZE_COLUMN_WIDTH }} />
        </colgroup>
        <TableBody>{children}</TableBody>
    </Table>
);

/** 項目の名前。1 行目に名前、2 行目に対象の場所を薄い小さな文字で表示する。children は場所の下に置く。 */
export const CleanupItemName: React.FC<{ label: string; location?: string; children?: React.ReactNode }> = ({
    label,
    location,
    children,
}) => (
    <Box sx={{ minWidth: 0 }}>
        <Typography variant='body2' sx={{ fontWeight: 'medium' }}>
            {label}
        </Typography>
        {location && (
            <Typography
                variant='caption'
                color='textSecondary'
                component='div'
                sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}
            >
                {location}
            </Typography>
        )}
        {children}
    </Box>
);

/** 候補の表の数値のセル。 */
export const CleanupNumberCell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <TableCell align='right'>
        <Typography variant='body2' sx={{ fontFamily: 'monospace' }}>
            {children}
        </Typography>
    </TableCell>
);

interface CandidateRowProps {
    candidate: CleanupCandidate;
    label: string;
    description: string;
    checked: boolean;
    // 子要素の一部だけを選択している。
    indeterminate?: boolean;
    disabled?: boolean;
    onToggle: () => void;
    expanded?: boolean;
    // 展開できる候補だけに渡す。渡すと展開ボタンを表示する。
    onToggleExpanded?: () => void;
    // 名前と場所の下に置くもの。
    nameExtra?: React.ReactNode;
}

/** 候補 1 件の行（チェックボックス・名前と場所・説明と注記・ファイル数・サイズ）。この環境で使えない候補は選択できない。 */
export const CleanupCandidateRow: React.FC<CandidateRowProps> = ({
    candidate,
    label,
    description,
    checked,
    indeterminate,
    disabled,
    onToggle,
    expanded,
    onToggleExpanded,
    nameExtra,
}) => (
    <TableRow sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
        <TableCell padding='checkbox'>
            <Checkbox
                checked={checked}
                indeterminate={indeterminate}
                disabled={disabled || candidate.blocked}
                onChange={onToggle}
            />
        </TableCell>
        <TableCell>
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Box sx={{ width: EXPAND_BUTTON_WIDTH, flexShrink: 0 }}>
                    {onToggleExpanded && (
                        <IconButton size='small' onClick={onToggleExpanded}>
                            {expanded ? <ExpandIcon /> : <CollapseIcon />}
                        </IconButton>
                    )}
                </Box>
                <CleanupItemName label={label} location={candidate.location}>
                    {nameExtra}
                </CleanupItemName>
            </Box>
        </TableCell>
        <TableCell>
            <Typography variant='body2' color='textSecondary'>
                {description}
            </Typography>
            <CleanupCandidateNotice candidate={candidate} />
        </TableCell>
        <CleanupNumberCell>{formatCount(candidate.fileCount)}</CleanupNumberCell>
        <CleanupNumberCell>{candidate.sizeUnknown ? '-' : formatBytes(candidate.size)}</CleanupNumberCell>
    </TableRow>
);
