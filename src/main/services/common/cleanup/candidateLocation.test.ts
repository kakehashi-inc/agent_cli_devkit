import { describe, expect, it } from 'vitest';
import { candidateLocation } from './candidateLocation';

describe('candidateLocation', () => {
    it('location が無ければ path、path も無ければ key を使う', () => {
        expect(candidateLocation({ key: 'history', path: 'history.jsonl' }, 'linux')).toBe('history.jsonl');
        expect(candidateLocation({ key: 'log' }, 'linux')).toBe('log');
    });

    it('一時フォルダを OS ごとの書き方にする', () => {
        const spec = { key: 'temp', location: '{temp}a/*, {temp}b-*, c/d' };
        expect(candidateLocation(spec, 'win32')).toBe('%TEMP%\\a\\*, %TEMP%\\b-*, c/d');
        expect(candidateLocation(spec, 'linux')).toBe('/tmp/a/*, /tmp/b-*, c/d');
        expect(candidateLocation(spec, 'darwin')).toBe('$TMPDIR/a/*, $TMPDIR/b-*, c/d');
    });
});
