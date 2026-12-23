import { describe, expect, it } from 'vitest';
import { agyDescendantIds, type AgyConversations } from './agyConversations';

/** [会話 ID, 親, 最上位] から会話の一覧を作る。親を省くとメタデータを読めない会話になる。 */
function conversationsOf(...rows: [id: string, parent?: string | null, root?: string | null][]): AgyConversations {
    return new Map(
        rows.map(([id, parent, root = null]) => [
            id,
            parent === undefined
                ? null
                : {
                      workspaceUris: [],
                      parentConversationId: parent,
                      rootConversationId: root,
                      projectId: null,
                      complete: true,
                  },
        ])
    );
}

describe('agyDescendantIds', () => {
    it('親と最上位の記録をたどり、孫まで集める', () => {
        const conversations = conversationsOf(
            ['child', 'top', 'top'],
            ['grandchild', 'child', null],
            ['by-root', null, 'top'],
            ['other', null, 'other'],
            ['unreadable']
        );
        expect(agyDescendantIds(conversations, ['top']).sort()).toEqual(['by-root', 'child', 'grandchild']);
    });

    it('互いに親とする会話があっても終わり、指定した会話は含めない', () => {
        const conversations = conversationsOf(['a', 'b'], ['b', 'a']);
        expect(agyDescendantIds(conversations, ['a'])).toEqual(['b']);
    });

    it('子を指定しても親は集めない', () => {
        expect(agyDescendantIds(conversationsOf(['top', null, 'top'], ['child', 'top', 'top']), ['child'])).toEqual([]);
    });
});
