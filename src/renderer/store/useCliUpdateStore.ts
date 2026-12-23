import { create } from 'zustand';
import type { AgentEnvironment } from '@shared/agents/types';
import type { CliUpdateItem, CliUpdateOutcome } from '@shared/cliUpdate/types';
import { versionStateOf } from '@shared/cliUpdate/version';
import { envId } from '../utils/format';

export interface CliUpdateRow extends CliUpdateItem {
    // 環境と agent の組を表す鍵
    key: string;
    // 'queued': 順番待ち。'running': 更新中。
    phase: 'idle' | 'queued' | 'running';
    // 直前の更新の結果。更新していなければ null
    outcome: CliUpdateOutcome | null;
}

export interface CliUpdateSection {
    env: AgentEnvironment;
    label: string;
    // 確認中は null
    rows: CliUpdateRow[] | null;
    // 確認に失敗した理由
    error: string | null;
    // 'updating': 選んだ行を更新中。'stopping': 中止を受け付け、実行中の 1 つが終わるのを待っている
    run: 'idle' | 'updating' | 'stopping';
}

/** 更新の対象に選べる行か。更新が要らないと分かっている行だけを除き、版を取得できない行は選べる。 */
export function isUpdatable(row: CliUpdateRow): boolean {
    const state = versionStateOf(row);
    return state !== 'current' && state !== 'ahead';
}

/** どれかの環境で更新しているか。 */
export function isAnyUpdating(sections: readonly CliUpdateSection[]): boolean {
    return sections.some(section => section.run !== 'idle');
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface CliUpdateStore {
    sections: CliUpdateSection[];
    // 環境の一覧を取得中か
    loading: boolean;
    loadFailed: boolean;
    // 選択から外した行の鍵。ここに無い行は選択中として扱う（既定ですべて選択する）
    deselected: ReadonlySet<string>;
    // 環境ごとに版を確認し直す。どれかの環境で更新中なら何もしない
    load: (refresh?: boolean) => Promise<void>;
    // 確認の結果を破棄する。どれかの環境で更新中なら何もしない
    clear: () => void;
    setSelected: (keys: string[], selected: boolean) => void;
    // 環境 1 つの選んだ行を 1 つずつ更新する。ほかの環境の更新とは独立して進む
    update: (env: AgentEnvironment) => Promise<void>;
    // 環境 1 つの更新を、実行中の 1 つが終わったところで止める
    stop: (env: AgentEnvironment) => void;
}

/**
 * CLIアップデートの状態。画面を離れても更新を続け、戻ったときに進み具合と結果を表示できるように、画面の外で持つ。
 */
export const useCliUpdateStore = create<CliUpdateStore>((set, get) => {
    // 最後に始めた確認の番号。古い確認の結果を捨てるために使う
    let latestLoad = 0;

    const patchSection = (id: string, patch: Partial<CliUpdateSection>) =>
        set(state => ({
            sections: state.sections.map(section => (envId(section.env) === id ? { ...section, ...patch } : section)),
        }));
    const patchRows = (keys: ReadonlySet<string>, patch: Partial<CliUpdateRow>) =>
        set(state => ({
            sections: state.sections.map(section => ({
                ...section,
                rows: section.rows?.map(row => (keys.has(row.key) ? { ...row, ...patch } : row)) ?? null,
            })),
        }));

    const updateRow = async (env: AgentEnvironment, row: CliUpdateRow) => {
        const key = new Set([row.key]);
        patchRows(key, { phase: 'running' });
        let outcome: CliUpdateOutcome;
        try {
            outcome = await window.agentCliDevkit.cliUpdate.update(env, row.agentId);
        } catch (error) {
            console.error(`Failed to update ${row.agentId}:`, error);
            outcome = { status: 'failed', from: row.current, to: row.current, output: messageOf(error) };
        }
        patchRows(key, { phase: 'idle', outcome, current: outcome.to });
        get().setSelected([row.key], false);
    };

    return {
        sections: [],
        loading: false,
        loadFailed: false,
        deselected: new Set(),

        load: async (refresh = false) => {
            if (isAnyUpdating(get().sections)) return;
            const load = ++latestLoad;
            set({ sections: [], loading: true, loadFailed: false, deselected: new Set() });
            try {
                const environments = await window.agentCliDevkit.cliUpdate.getEnvironments(refresh);
                if (load !== latestLoad) return;
                set({
                    sections: environments.map(({ env, label }) => ({
                        env,
                        label,
                        rows: null,
                        error: null,
                        run: 'idle',
                    })),
                    loading: false,
                });
                await Promise.all(
                    environments.map(async ({ env }) => {
                        const id = envId(env);
                        try {
                            const items = await window.agentCliDevkit.cliUpdate.check(env);
                            if (load !== latestLoad) return;
                            patchSection(id, {
                                rows: items.map(item => ({
                                    ...item,
                                    key: `${id}/${item.agentId}`,
                                    phase: 'idle',
                                    outcome: null,
                                })),
                            });
                        } catch (error) {
                            console.error(`Failed to check CLI versions (${id}):`, error);
                            if (load === latestLoad) patchSection(id, { rows: [], error: messageOf(error) });
                        }
                    })
                );
            } catch (error) {
                console.error('Failed to load CLI update environments:', error);
                if (load === latestLoad) set({ loading: false, loadFailed: true });
            }
        },

        clear: () => {
            if (isAnyUpdating(get().sections)) return;
            latestLoad += 1;
            set({ sections: [], loading: false, loadFailed: false, deselected: new Set() });
        },

        setSelected: (keys, selected) =>
            set(state => {
                const deselected = new Set(state.deselected);
                for (const key of keys) {
                    if (selected) deselected.delete(key);
                    else deselected.add(key);
                }
                return { deselected };
            }),

        update: async env => {
            const id = envId(env);
            const sectionOf = () => get().sections.find(section => envId(section.env) === id);
            const section = sectionOf();
            if (!section || section.run !== 'idle') return;
            const { deselected } = get();
            const rows = (section.rows ?? []).filter(row => isUpdatable(row) && !deselected.has(row.key));
            if (rows.length === 0) return;
            const keys = new Set(rows.map(row => row.key));
            patchSection(id, { run: 'updating' });
            patchRows(keys, { phase: 'queued', outcome: null });
            for (const row of rows) {
                if (sectionOf()?.run === 'stopping') break;
                await updateRow(env, row);
            }
            // 中止で始めなかった行を、選択を保ったまま待機から戻す
            patchRows(keys, { phase: 'idle' });
            patchSection(id, { run: 'idle' });
        },

        stop: env => {
            const id = envId(env);
            const updating = get().sections.some(section => envId(section.env) === id && section.run === 'updating');
            if (updating) patchSection(id, { run: 'stopping' });
        },
    };
});
