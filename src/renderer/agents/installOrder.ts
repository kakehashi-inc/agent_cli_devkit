import type { AgentInstallState } from '@shared/agents/types';
import { AGENT_MODULES } from './index';
import type { AgentModule } from './types';

/**
 * 入っている agent のグループを先に、入っていないグループを後に並べる（それぞれの中は registry の順）。
 * 判定の結果が無い間（installed が null）は registry の順のまま返す。
 */
export function modulesByInstall(installed: AgentInstallState | null): AgentModule[] {
    if (!installed) return AGENT_MODULES;
    return [
        ...AGENT_MODULES.filter(module => installed[module.id] !== false),
        ...AGENT_MODULES.filter(module => installed[module.id] === false),
    ];
}
