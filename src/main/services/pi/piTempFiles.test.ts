import { describe, expect, it } from 'vitest';
import { isPiTempName } from './piTempFiles';

const HEX = '0123456789abcdef';
const UUID = '11111111-1111-4111-8111-111111111111';

describe('isPiTempName', () => {
    it.each([
        `pi-bash-${HEX}.log`,
        `pi-powershell-${HEX}.log`,
        `pi-output-${HEX}.log`,
        `pi-codemode-${HEX}.txt`,
        `pi-codemode-${HEX}.png`,
        `pi-mcp-${HEX}.bin`,
        `pi-clipboard-${UUID}.png`,
        `pi-wsl-clip-${UUID}.txt`,
        'pi-editor-aB3xY9',
        'pi-share-aB3xY9',
        'pi-tui-crash.log',
        'pi-extensions',
    ])('%s は対象', name => expect(isPiTempName(name)).toBe(true));

    it.each([
        'pi-bash-notes.log',
        `pi-bash-${HEX}.txt`,
        `pi-bash-${HEX}0.log`,
        `my-pi-bash-${HEX}.log`,
        `pi-codemode-${HEX}`,
        'pi-mcp-config-aB3xY9',
        'pi-editor-settings',
        'pi-share-aB3xY9.html',
        'pi-roam-aB3xY9',
        'pi-tui-crash.log.bak',
        'pi-calculator',
        'pip-1234',
    ])('%s は対象外', name => expect(isPiTempName(name)).toBe(false));
});
