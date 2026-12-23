import { describe, expect, it } from 'vitest';
import { isAgyTempName } from './agyTempFiles';

describe('isAgyTempName', () => {
    it.each([
        'antigravity-cli-ro-1234567890',
        'antigravity-ro-sandbox-42',
        'antigravity-prompt-3141592653.txt',
        'antigravity_download_7.zip',
        'agy_browser_recordings_11111111-1111-4111-8111-111111111111_99',
        'agy-plugin-cli-ca-5.pem',
        'jetski_import_123',
        'jetski-tsserver-cache-123',
        'exebox-curl-1',
        'exebox-escape-1',
        'proxy_cert_123.pem',
    ])('%s は対象', name => expect(isAgyTempName(name)).toBe(true));

    it.each([
        'antigravity',
        'antigravity-cli-ro-',
        'antigravity-cli-ro-abc',
        'antigravity-cli-ro-123.txt',
        'antigravity-prompt-1.md',
        'my-antigravity-cli-ro-1',
        'agy-notes',
        'proxy_cert_backup.pem',
        'plugin-123.zip',
        'exebox-other-1',
    ])('%s は対象外', name => expect(isAgyTempName(name)).toBe(false));
});
