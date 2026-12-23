import { isUtf8 } from 'buffer';
import { BinaryReader, BinaryWriter, WireType } from '@bufbuild/protobuf/wire';

// ファイルのフィールド番号。どちらもキーと値の組の並び（map）。
const FIELD_SUMMARIES = 1;
const FIELD_FILE_MOD_TIMES = 2;
// 組の中のフィールド番号。
const FIELD_KEY = 1;
const FIELD_VALUE = 2;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const CONVERSATION_ID = new RegExp(`^${UUID}$`, 'i');
// 会話 ID か、会話のファイルの名前かパス。
const CONVERSATION_FILE_KEY = new RegExp(`(?:^|[\\\\/])(${UUID})(?:\\.(?:db|pb))?$`, 'i');

/** 項目を取り除いた結果。形が想定と違うファイルは unrecognized で、内容を変えない。 */
export type JetboxRemoval = { kind: 'unrecognized' } | { kind: 'unchanged' } | { kind: 'changed'; bytes: Uint8Array };

/** 組のキーを読む。キーと、valueWire の形の値を 1 つずつ持つ形でなければ null。 */
function entryKey(entry: Uint8Array, valueWire: WireType): string | null {
    const reader = new BinaryReader(entry);
    let key: string | null = null;
    let hasValue = false;
    while (reader.pos < reader.len) {
        const [field, wire] = reader.tag();
        if (field === FIELD_KEY && wire === WireType.LengthDelimited && key === null) {
            const bytes = reader.bytes();
            if (!isUtf8(bytes)) return null;
            key = Buffer.from(bytes).toString('utf8');
        } else if (field === FIELD_VALUE && wire === valueWire && !hasValue) {
            reader.skip(wire, field);
            hasValue = true;
        } else {
            return null;
        }
    }
    return hasValue && reader.pos === reader.len ? key : null;
}

/** 組が属する会話の ID。会話を特定できなければ null、組として読めなければ undefined。 */
function conversationOf(field: number, entry: Uint8Array): string | null | undefined {
    if (field === FIELD_SUMMARIES) {
        const key = entryKey(entry, WireType.LengthDelimited);
        return key !== null && CONVERSATION_ID.test(key) ? key : undefined;
    }
    const key = entryKey(entry, WireType.Varint);
    return key === null ? undefined : (CONVERSATION_FILE_KEY.exec(key)?.[1] ?? null);
}

/**
 * jetbox_summaries_proto.pb のバイト列から、ids の会話の要約（フィールド 1）とファイルの更新日時（フィールド 2）を取り除く。
 * ファイル全体がこの 2 種類の組の並びとして読めるときだけ処理する。残す組は中身も順番もそのまま書き戻す。
 */
export function removeJetboxEntries(data: Uint8Array, ids: ReadonlySet<string>): JetboxRemoval {
    const kept: { field: number; entry: Uint8Array }[] = [];
    let removed = 0;
    try {
        const reader = new BinaryReader(data);
        while (reader.pos < reader.len) {
            const [field, wire] = reader.tag();
            const known = field === FIELD_SUMMARIES || field === FIELD_FILE_MOD_TIMES;
            if (!known || wire !== WireType.LengthDelimited) return { kind: 'unrecognized' };
            const entry = reader.bytes();
            const id = conversationOf(field, entry);
            if (id === undefined) return { kind: 'unrecognized' };
            if (id !== null && ids.has(id)) removed += 1;
            else kept.push({ field, entry });
        }
    } catch {
        return { kind: 'unrecognized' };
    }
    if (removed === 0) return { kind: 'unchanged' };
    const writer = new BinaryWriter();
    for (const { field, entry } of kept) writer.tag(field, WireType.LengthDelimited).bytes(entry);
    return { kind: 'changed', bytes: writer.finish() };
}
