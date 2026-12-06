import type { AgentProfileSpec } from '../profile/types';
import { PI_AGENT_DIR, PI_MODELS_REL, PI_PROMPTS_REL, PI_SETTINGS_REL } from './constants';

// 読み込まれない深さのファイルを一覧に出す深さ。
const NOT_LOADED_SCAN_DEPTH = 4;

// pi のプロファイル設定の定義。renderer へ IPC で渡す純データ。
export const PI_PROFILE_SPEC: AgentProfileSpec = {
    agentId: 'pi',
    docs: {
        // pi は settings.json を厳密な JSON として読み、読めなければファイル全体を使わない。
        settings: { format: 'json', rel: PI_SETTINGS_REL, strict: true },
        models: { format: 'jsonc', rel: PI_MODELS_REL },
    },
    settingsDoc: 'settings',
    settingsTabs: [
        { id: 'settings', sections: [] },
        {
            id: 'externalCommands',
            sections: [
                {
                    id: 'external-commands',
                    kind: 'commandFields',
                    titleKey: 'pi.profile.externalCommands.commandsTitle',
                    doc: 'settings',
                    fields: [
                        {
                            key: 'externalEditor',
                            path: ['externalEditor'],
                            labelKey: 'pi.settings.field.externalEditor.label',
                        },
                        { key: 'shellPath', path: ['shellPath'], labelKey: 'pi.settings.field.shellPath.label' },
                        {
                            key: 'shellCommandPrefix',
                            path: ['shellCommandPrefix'],
                            labelKey: 'pi.settings.field.shellCommandPrefix.label',
                        },
                    ],
                },
                {
                    id: 'external-command-lines',
                    kind: 'orderedLists',
                    titleKey: 'pi.profile.externalCommands.commandLinesTitle',
                    doc: 'settings',
                    lists: [
                        {
                            key: 'npmCommand',
                            path: ['npmCommand'],
                            labelKey: 'pi.settings.field.npmCommand.label',
                            emptyMeans: 'unset',
                        },
                        {
                            key: 'selfUpdateCommand',
                            path: ['selfUpdateCommand'],
                            labelKey: 'pi.settings.field.selfUpdateCommand.label',
                            emptyMeans: 'unset',
                        },
                    ],
                },
                // API キーやヘッダーを含み得るため、展開か編集の操作があるまで本文を表示しない。
                {
                    id: 'external-models',
                    kind: 'scopedEditor',
                    titleKey: 'pi.profile.externalCommands.modelsTitle',
                    editorTitleKey: 'pi.profile.externalCommands.modelsTitle',
                    doc: 'models',
                    path: null,
                    mode: 'table',
                    sensitive: true,
                    validator: 'pi-models-json',
                    emptyTemplate: '{\n  "providers": {}\n}\n',
                },
            ],
        },
        {
            id: 'instructions',
            sections: [
                // pi は候補の名前で候補の順にファイルを探し（大文字小文字の区別はファイルシステムに従う）、内容にかかわらず
                // 最初に存在するものだけを読む。AGENTS.MD と CLAUDE.MD は正式名の次に探す名前として、それぞれの行で扱う。
                {
                    id: 'instructions-context',
                    kind: 'fixedFileSet',
                    titleKey: 'pi.profile.instructions.contextTitle',
                    files: [
                        { key: 'override', rel: `${PI_AGENT_DIR}/AGENTS.override.md` },
                        { key: 'agents', rel: `${PI_AGENT_DIR}/AGENTS.md`, caseVariants: ['AGENTS.MD'] },
                        { key: 'claude', rel: `${PI_AGENT_DIR}/CLAUDE.md`, caseVariants: ['CLAUDE.MD'] },
                    ],
                    effective: 'firstExisting',
                    exactNames: true,
                    aggregateByIdentity: true,
                    variantsNoteKey: 'pi.profile.instructions.variants',
                },
                // SYSTEM.md は既定のシステムプロンプトを置き換え、APPEND_SYSTEM.md は末尾に追加する。pi はそれぞれの名前で
                // ファイルを探す。どちらも 0 文字のファイルは効果が無く、空白だけの本文は内容として扱われる。
                {
                    id: 'instructions-system',
                    kind: 'fixedFileSet',
                    titleKey: 'pi.profile.instructions.systemTitle',
                    files: [
                        { key: 'system', rel: `${PI_AGENT_DIR}/SYSTEM.md` },
                        { key: 'appendSystem', rel: `${PI_AGENT_DIR}/APPEND_SYSTEM.md` },
                    ],
                    effective: 'all',
                    blankCounts: true,
                    aggregateByIdentity: true,
                    exactNames: true,
                    variantsNoteKey: 'pi.profile.instructions.variants',
                },
            ],
        },
    ],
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
