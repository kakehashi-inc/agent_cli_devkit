import { describe, expect, it } from 'vitest';
import {
    isArtifactFolder,
    parseArtifactRecord,
    pluginKeyMentions,
    withoutSessionBells,
} from './openCodeSessionRemains';

describe('pluginKeyMentions', () => {
    const ids = new Set(['ses_1', 'art_1']);
    const key = (own: string) => `plugin:0067006f0061006c:${own}`;

    it('プラグインが付けたキーの中の ID を見つける', () => {
        for (const own of ['session:ses_1', 'sessions/ses_1:C:\\claude', 'accounts/ses_1', 'artifact-slug:art_1']) {
            expect(pluginKeyMentions(key(own), ids)).toBe(true);
        }
    });

    it('ID の一部だけの一致、削除の印、プラグイン以外のキーは対象にしない', () => {
        for (const own of ['session:ses_12', 'session:xses_1', 'watch-deleted:ses_1', 'catalog']) {
            expect(pluginKeyMentions(key(own), ids)).toBe(false);
        }
        expect(pluginKeyMentions('push:session:ses_1', ids)).toBe(false);
        expect(pluginKeyMentions('plugin:ses_1', ids)).toBe(false);
    });
});

describe('withoutSessionBells', () => {
    it('消すセッションの設定だけを除く', () => {
        const value = JSON.stringify({ id: 'd', sessions: { ses_1: { on: true }, ses_2: { on: false } } });
        expect(JSON.parse(withoutSessionBells(value, new Set(['ses_1'])) ?? '')).toEqual({
            id: 'd',
            sessions: { ses_2: { on: false } },
        });
    });

    it('除くものが無いか、読めない値は変えない', () => {
        expect(withoutSessionBells('{"sessions":{"ses_2":{}}}', new Set(['ses_1']))).toBeNull();
        expect(withoutSessionBells('{"sessions":[]}', new Set(['ses_1']))).toBeNull();
        expect(withoutSessionBells('broken', new Set(['ses_1']))).toBeNull();
    });
});

describe('parseArtifactRecord', () => {
    it('kv の行からプロジェクトとセッションと場所を読む', () => {
        const value = JSON.stringify({ projectID: 'p', directory: '/w', info: { sessionID: 'ses_1' } });
        expect(parseArtifactRecord('artifact:item:art_1', value)).toEqual({
            id: 'art_1',
            projectId: 'p',
            sessionId: 'ses_1',
            directory: '/w',
        });
        expect(parseArtifactRecord('artifact:item:art_1', 'null')).toBeNull();
        expect(parseArtifactRecord('other', value)).toBeNull();
    });
});

describe('isArtifactFolder', () => {
    it('成果物のフォルダーと、その作業用のフォルダーだけに一致する', () => {
        const ids = new Set(['art_1']);
        const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';
        for (const name of ['art_1', `art_1.staging-${uuid}`, `art_1.backup-${uuid}`]) {
            expect(isArtifactFolder(name, ids)).toBe(true);
        }
        for (const name of ['art_12', `art_2.staging-${uuid}`, 'art_1.other']) {
            expect(isArtifactFolder(name, ids)).toBe(false);
        }
    });
});
