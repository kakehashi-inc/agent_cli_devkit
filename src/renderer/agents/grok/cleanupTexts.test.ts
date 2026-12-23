import { describe, expect, it } from 'vitest';
import { CLEANUP_CANDIDATES } from '@shared/agents/grok/constants';
import en from '../../i18n/locales/en/grok';
import ja from '../../i18n/locales/ja/grok';

describe('Grok のクリーンアップの文言', () => {
    it.each([
        ['ja', ja],
        ['en', en],
    ])('%s の名前と説明が、候補と過不足なく対応する', (_, locale) => {
        const keys = CLEANUP_CANDIDATES.map(({ key }) =>
            key.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
        ).sort();
        expect(Object.keys(locale.cleanup.dir).sort()).toEqual(keys);
        expect(Object.keys(locale.cleanup.desc).sort()).toEqual(keys);
    });
});
