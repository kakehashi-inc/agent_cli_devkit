// 開発ツールの機能グループの一覧（表示順）。
// グループを追加する場合はここに 1 行追加する。
import type { ToolGroup } from './types';
import { gitToolGroup } from './git/index';

export const TOOL_GROUPS: ToolGroup[] = [gitToolGroup];

// 開発ツール一覧画面のルートパス
export const TOOLS_HOME_PATH = '/tools';
