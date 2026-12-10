import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@mui/material';
import { FolderSpecial as TargetDirsIcon } from '@mui/icons-material';
import { TargetDirsDialog } from './TargetDirsDialog';

/** 「対象ディレクトリの管理」ボタン。押すと管理ダイアログを開く。 */
export const TargetDirsButton: React.FC = () => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button size='small' variant='outlined' startIcon={<TargetDirsIcon />} onClick={() => setOpen(true)}>
                {t('gitTools.targetDirs.manage')}
            </Button>
            <TargetDirsDialog open={open} onClose={() => setOpen(false)} />
        </>
    );
};
