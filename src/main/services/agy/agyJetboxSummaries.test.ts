import { BinaryWriter, WireType } from '@bufbuild/protobuf/wire';
import { describe, expect, it } from 'vitest';
import { removeJetboxEntries } from './agyJetboxSummaries';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

type Entry = [field: number, entry: Uint8Array];

/** 会話の要約の組（フィールド 1）。 */
function summary(key: string): Entry {
    const value = new BinaryWriter().tag(1, WireType.LengthDelimited).string(`title of ${key}`).finish();
    const entry = new BinaryWriter().tag(1, WireType.LengthDelimited).string(key);
    return [1, entry.tag(2, WireType.LengthDelimited).bytes(value).finish()];
}

/** ファイルの更新日時の組（フィールド 2）。 */
function modTime(key: string): Entry {
    const entry = new BinaryWriter().tag(1, WireType.LengthDelimited).string(key);
    return [2, entry.tag(2, WireType.Varint).int64('1798000000000000000').finish()];
}

function file(...entries: Entry[]): Uint8Array {
    const writer = new BinaryWriter();
    for (const [field, entry] of entries) writer.tag(field, WireType.LengthDelimited).bytes(entry);
    return writer.finish();
}

describe('removeJetboxEntries', () => {
    it('要約と更新日時の両方から該当する会話だけを除き、残りは順番も中身も変えない', () => {
        const data = file(summary(A), modTime(A), summary(B), modTime(B));
        const removal = removeJetboxEntries(data, new Set([A]));
        expect(removal.kind).toBe('changed');
        expect(removal.kind === 'changed' && Buffer.from(removal.bytes)).toEqual(
            Buffer.from(file(summary(B), modTime(B)))
        );
    });

    it('更新日時のキーが会話のファイルの名前やパスでも、会話を特定する', () => {
        const others = [modTime(`${B}.db`), modTime('settings')];
        const data = file(modTime(`${A}.db`), modTime(`C:\\data\\conversations\\${A}.pb`), ...others);
        const removal = removeJetboxEntries(data, new Set([A]));
        expect(removal.kind === 'changed' && Buffer.from(removal.bytes)).toEqual(Buffer.from(file(...others)));
    });

    it('該当する会話が無ければ変更しない', () => {
        expect(removeJetboxEntries(file(summary(B), modTime(B)), new Set([A])).kind).toBe('unchanged');
        expect(removeJetboxEntries(new Uint8Array(), new Set([A])).kind).toBe('unchanged');
    });

    it('知らないフィールド、会話 ID でない要約のキー、途中で切れた内容は扱わない', () => {
        const ids = new Set([A]);
        expect(removeJetboxEntries(file(summary(A), [3, summary(B)[1]]), ids).kind).toBe('unrecognized');
        expect(removeJetboxEntries(file(summary('not-an-id')), ids).kind).toBe('unrecognized');
        expect(removeJetboxEntries(file([2, summary(A)[1]]), ids).kind).toBe('unrecognized');
        expect(removeJetboxEntries(file(summary(A)).subarray(0, -3), ids).kind).toBe('unrecognized');
    });
});
