// CLIアップデートの対象の一覧（画面の表示順）。
// agent を追加する場合は services/<agent>/ に CliUpdateSpec を定義し、ここに 1 行追加する。
import { AGY_CLI_UPDATE } from '../agy/agyCliUpdate';
import { CLAUDE_CLI_UPDATE } from '../claude/claudeCliUpdate';
import { CODEX_CLI_UPDATE } from '../codex/codexCliUpdate';
import { GROK_CLI_UPDATE } from '../grok/grokCliUpdate';
import { OPENCODE_CLI_UPDATE } from '../opencode/openCodeCliUpdate';
import { PI_CLI_UPDATE } from '../pi/piCliUpdate';
import type { CliUpdateSpec } from './CliUpdateSpec';

export const CLI_UPDATE_SPECS: CliUpdateSpec[] = [
    CLAUDE_CLI_UPDATE,
    CODEX_CLI_UPDATE,
    AGY_CLI_UPDATE,
    GROK_CLI_UPDATE,
    OPENCODE_CLI_UPDATE,
    PI_CLI_UPDATE,
];
