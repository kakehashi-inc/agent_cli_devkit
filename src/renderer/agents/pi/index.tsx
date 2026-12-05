import {
    CleaningServices as CleanupIcon,
    Extension as PluginIcon,
    Hub as HubIcon,
    Settings as SettingsIcon,
    SmartToy as AssetIcon,
} from '@mui/icons-material';
import { AssetManagerView } from '../../components/agent/AssetManagerView';
import { CleanupManagerView } from '../../components/agent/CleanupManagerView';
import { McpManagerView } from '../../components/agent/McpManagerView';
import { SettingsManagerView } from '../../components/agent/SettingsManagerView';
import { PluginManagerView } from '../../components/plugins/PluginManagerView';
import type { AssetKind } from '@shared/agents/types';
import type { FmColumn } from '../../components/assets/assetColumns';
import type { AgentModule } from '../types';

const api = window.agentCliDevkit.pi;

// pi の Agent・Skill 画面はスキルのタブだけを持つ（pi にエージェントの定義は無い）。
const ASSET_KINDS: readonly AssetKind[] = ['skills'];

// スキルの一覧は、モデルからの自動選択を止める設定を説明列の下に補足表示する。
const ASSET_COLUMNS: Partial<Record<AssetKind, FmColumn[]>> = {
    skills: [
        { key: 'name', fit: true, maxWidthPct: 0.3 },
        {
            key: 'description',
            flex: true,
            detailKeys: [{ key: 'disable-model-invocation', defaultValue: 'false' }],
        },
    ],
};

export const piModule: AgentModule = {
    id: 'pi',
    labelKey: 'pi.nav.group',
    dashboardLabelKey: 'pi.dashboard.group',
    features: [
        {
            path: '/pi/mcp',
            titleKey: 'pi.mcp.title',
            navKey: 'pi.nav.mcp',
            descKey: 'pi.dashboard.mcpDesc',
            Icon: HubIcon,
            color: '#5b8def',
            element: <McpManagerView agentId='pi' api={api.mcp} />,
        },
        {
            path: '/pi/agent-skill',
            titleKey: 'pi.assets.title',
            navKey: 'pi.nav.assets',
            descKey: 'pi.dashboard.assetsDesc',
            Icon: AssetIcon,
            color: '#d98a3a',
            element: (
                <AssetManagerView
                    agentId='pi'
                    api={api.asset}
                    kinds={ASSET_KINDS}
                    columns={ASSET_COLUMNS}
                    profileApi={api.profile}
                />
            ),
        },
        {
            path: '/pi/plugins',
            titleKey: 'pi.plugins.title',
            navKey: 'pi.nav.plugins',
            descKey: 'pi.dashboard.pluginsDesc',
            Icon: PluginIcon,
            color: '#c85f8d',
            element: (
                <PluginManagerView
                    titleKey='pi.plugins.title'
                    descKey='pi.plugins.description'
                    api={api.plugin}
                    noEnvironmentKey='pi.noEnvironment'
                />
            ),
        },
        {
            path: '/pi/settings',
            titleKey: 'pi.settings.title',
            navKey: 'pi.nav.settings',
            descKey: 'pi.dashboard.settingsDesc',
            Icon: SettingsIcon,
            color: '#8a6df0',
            element: <SettingsManagerView agentId='pi' api={api.settings} profileApi={api.profile} />,
        },
        {
            path: '/pi/cleanup',
            titleKey: 'pi.cleanup.title',
            navKey: 'pi.nav.cleanup',
            descKey: 'pi.dashboard.cleanupDesc',
            Icon: CleanupIcon,
            color: '#3aa675',
            element: <CleanupManagerView agentId='pi' api={api.cleanup} />,
        },
    ],
};
