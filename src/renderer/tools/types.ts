import type React from 'react';
import type { AgentFeature } from '../agents/types';

// 開発ツールの 1 機能（ルートパスは '/tools/<group>/<feature>' 形式で統一する）
export type ToolFeature = AgentFeature;

// 開発ツールの機能グループ。
// グループを追加する場合は renderer/tools/<group>/index.tsx で ToolGroup を定義し、
// renderer/tools/index.ts の TOOL_GROUPS に登録する。
export interface ToolGroup {
    // 識別子（'git' など）
    id: string;
    // グループ表示名の i18n キー
    labelKey: string;
    // 提供する機能一覧（開発ツール一覧画面・ルートに表示順で並ぶ）
    features: ToolFeature[];
    // 開発ツール一覧画面のグループ見出しの右に置く部品（グループ共通の設定ボタンなど）
    HeaderAction?: React.FC;
}
