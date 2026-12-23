import { AGY_CLI_DIR } from '../../../shared/agents/agy/constants';
import type { CleanupProbe } from '../common/cleanup/CleanupProbe';
import { homePath } from '../common/cleanup/resolvedCleanup';
import type { SqliteStore } from '../common/sqlite/sqliteStore';
import { readAgyConversationBlobs } from './agyConversationDb';
import { readAgyTrajectoryMetadata, type AgyTrajectoryMetadata } from './agyTrajectoryMetadata';

/** 会話のファイルを置くフォルダー（ホーム相対）。 */
export const AGY_CONVERSATIONS_REL = `${AGY_CLI_DIR}/conversations`;
// conversations 直下の会話のファイルの名前（本体の .db と .pb、.db に付随する -wal と -shm）。
const CONVERSATION_FILE = /^(.+)\.(db|db-wal|db-shm|pb)$/;

/** 会話 ID ごとのメタデータ。読めない会話の値は null。 */
export type AgyConversations = ReadonlyMap<string, AgyTrajectoryMetadata | null>;

/** conversations 直下のファイル名の会話 ID。会話のファイルの名前でなければ null。 */
export function agyConversationIdOf(name: string): string | null {
    return CONVERSATION_FILE.exec(name)?.[1] ?? null;
}

/** 会話の本体（.db か .pb）のファイル名か。 */
export function isAgyConversationBody(name: string): boolean {
    return name.endsWith('.db') || name.endsWith('.pb');
}

/**
 * conversations の各会話のメタデータを読む。.pb と、読めない .db、読み切れないメタデータの値は null。
 * 値が null の会話も会話が存在することを表すためにキーとして持つ。
 */
export async function readAgyConversations(probe: CleanupProbe, store: SqliteStore): Promise<AgyConversations> {
    const entries = await probe.listNested(await homePath(probe, AGY_CONVERSATIONS_REL), 1);
    const conversations = new Map<string, AgyTrajectoryMetadata | null>();
    const databases: { id: string; path: string }[] = [];
    for (const entry of entries) {
        const id = agyConversationIdOf(entry.rel);
        if (id === null || !isAgyConversationBody(entry.rel)) continue;
        if (!conversations.has(id)) conversations.set(id, null);
        if (entry.rel.endsWith('.db') && entry.type === 'file') databases.push({ id, path: entry.path });
    }
    const blobs = await readAgyConversationBlobs(
        store,
        databases.map(database => database.path)
    );
    databases.forEach(({ id }, index) => {
        const blob = blobs[index];
        const metadata = blob ? readAgyTrajectoryMetadata(blob) : null;
        if (metadata?.complete) conversations.set(id, metadata);
    });
    return conversations;
}

/** ids の会話から、親か最上位の会話の記録をたどって行き着く会話（サブエージェントの会話）の ID。ids 自身は含めない。 */
export function agyDescendantIds(conversations: AgyConversations, ids: Iterable<string>): string[] {
    const children = new Map<string, string[]>();
    for (const [id, metadata] of conversations) {
        for (const owner of new Set([metadata?.parentConversationId, metadata?.rootConversationId])) {
            if (owner && owner !== id) children.set(owner, [...(children.get(owner) ?? []), id]);
        }
    }
    const seen = new Set(ids);
    const found: string[] = [];
    const pending = [...seen];
    for (let owner = pending.pop(); owner !== undefined; owner = pending.pop()) {
        for (const id of children.get(owner) ?? []) {
            if (seen.has(id)) continue;
            seen.add(id);
            found.push(id);
            pending.push(id);
        }
    }
    return found;
}
