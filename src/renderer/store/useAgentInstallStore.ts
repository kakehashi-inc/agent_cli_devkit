import { create } from 'zustand';
import type { AgentInstallState } from '@shared/agents/types';

// agent ごとのインストールの判定結果。
// 判定が終わるまでは installed が null。判定に失敗した場合は failed を true にする。
interface AgentInstallStore {
    installed: AgentInstallState | null;
    failed: boolean;
    // main に判定を依頼して結果を反映する
    load: () => Promise<void>;
}

export const useAgentInstallStore = create<AgentInstallStore>(set => ({
    installed: null,
    failed: false,
    load: async () => {
        try {
            set({ installed: await window.agentCliDevkit.agents.getInstalled(), failed: false });
        } catch (error) {
            console.error('Failed to detect installed agents:', error);
            set({ failed: true });
        }
    },
}));
