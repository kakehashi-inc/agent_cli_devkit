import { describe, expect, it } from 'vitest';
import { sanitizeTargetDirs } from './ToolTargetDirsStore';

describe('sanitizeTargetDirs', () => {
    it('keeps valid paths and drops blanks, duplicates and wrong types', () => {
        expect(
            sanitizeTargetDirs({
                native: [' D:\\Sources ', 'D:\\Sources', '', 3, 'C:\\work'],
                wsl: { Ubuntu: ['~/src', '  '], Empty: [], '': ['/x'], Bad: 'not-a-list' },
            })
        ).toEqual({ native: ['D:\\Sources', 'C:\\work'], wsl: { Ubuntu: ['~/src'] } });
    });

    it('treats a broken value as empty', () => {
        expect(sanitizeTargetDirs(null)).toEqual({ native: [], wsl: {} });
        expect(sanitizeTargetDirs({ native: 'x', wsl: [] })).toEqual({ native: [], wsl: {} });
    });
});
