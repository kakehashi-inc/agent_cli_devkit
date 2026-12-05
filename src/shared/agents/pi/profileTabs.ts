import type { AgentProfileSpec } from '../profile/types';
import { PI_PROMPTS_REL, PI_SETTINGS_REL } from './constants';

// 読み込まれない深さのファイルを一覧に出す深さ。
const NOT_LOADED_SCAN_DEPTH = 4;

// pi のプロファイル設定の定義。renderer へ IPC で渡す純データ。
export const PI_PROFILE_SPEC: AgentProfileSpec = {
    agentId: 'pi',
    docs: { settings: { format: 'json', rel: PI_SETTINGS_REL } },
    settingsDoc: 'settings',
    settingsTabs: [],
    assetTabs: [
        {
            id: 'commands',
            sections: [
                {
                    id: 'commands-files',
                    kind: 'fileCollection',
                    collection: {
                        id: 'prompts',
                        rootRel: PI_PROMPTS_REL,
                        extensions: ['.md'],
                        createExtension: '.md',
                        maxDepth: 0,
                        scanExtraDepth: NOT_LOADED_SCAN_DEPTH,
                        frontmatter: 'yaml',
                        allowCreate: true,
                        validator: 'pi-prompt',
                        exactExtensionCase: true,
                        dotNamesNotLoaded: true,
                        nameRule: 'pi-prompt',
                        loadRule: 'pi-prompts',
                    },
                },
            ],
        },
    ],
};
