import { Hub as HubIcon } from '@mui/icons-material';
import { McpManagerView } from '../../components/agent/McpManagerView';
import type { AgentModule } from '../types';

const api = window.agentCliDevkit.pi;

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
    ],
};
