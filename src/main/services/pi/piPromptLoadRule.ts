import type { CollectionLoadRule } from '../common/profile/FileCollectionManager';
import { readPiFrontmatter } from '../common/profile/profileValidators';
import { isEnabledByPiOverrides, readPiResourceOverrides } from './piResourceOverrides';

/**
 * pi のプロンプトテンプレート（~/.pi/agent/prompts 直下の .md）のうち、pi が読み込まないものを判定する。
 * frontmatter が YAML として読めないものと、settings.json の prompts 配列で止めているものが当たる。
 */
export const piPromptLoadRule: CollectionLoadRule = async fs => {
    const overrides = await readPiResourceOverrides(fs);
    return (entry, text) => {
        if (text !== null && readPiFrontmatter(text).invalid) return 'pi-frontmatter-invalid';
        if (!isEnabledByPiOverrides(overrides, 'prompts', `prompts/${entry.relPath}`)) return 'pi-disabled-in-settings';
        return null;
    };
};
