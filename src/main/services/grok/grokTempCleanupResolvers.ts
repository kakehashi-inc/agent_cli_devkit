import { GROK_TEMP_CLEANUP_KEYS } from '../../../shared/agents/grok/constants';
import { entriesResolver, inTempDirs, type CleanupResolver } from '../common/cleanup/resolvedCleanup';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
// 名前の数字は、プロセス ID、作成時刻（ナノ秒）、連番の順
const GOAL_DIR = /^grok-goal-[0-9a-f]{12}$/;
const SNAPSHOT_INDEX = /^grok-snapshot-index-\d+-\d+-\d+(?:\.lock)?$/;
const VIDEO_DIR = /^grok-video-\d+-\d+$/;
const EDITOR_FILE = new RegExp(`^grok-(?:prompt-${UUID}\\.md|transcript-${UUID}\\.(?:md|ansi))$`);
const EDIT_FILE = /^grok-edit-/;
const GIT_WORK = /^grok-git-/;
const WORKSPACE = /^grok-(?:workspace-ephemeral|thin)-/;
const SEARCH_FILE = /^grok-cursor-rg-/;

/** 一時フォルダ直下の、名前が pattern に一致するものを対象にする。 */
function namedResolver(pattern: RegExp): CleanupResolver {
    return entriesResolver(inTempDirs, name => pattern.test(name));
}

/** Grok の一時物の特別候補のリゾルバ（候補キー → リゾルバ）。 */
export const GROK_TEMP_CLEANUP_RESOLVERS: Record<string, CleanupResolver> = {
    [GROK_TEMP_CLEANUP_KEYS.GOAL_SCRATCH]: namedResolver(GOAL_DIR),
    [GROK_TEMP_CLEANUP_KEYS.SNAPSHOT_INDEX]: namedResolver(SNAPSHOT_INDEX),
    [GROK_TEMP_CLEANUP_KEYS.VIDEO_FRAMES]: namedResolver(VIDEO_DIR),
    [GROK_TEMP_CLEANUP_KEYS.EDITOR_FILES]: namedResolver(EDITOR_FILE),
    [GROK_TEMP_CLEANUP_KEYS.EDIT_FILES]: namedResolver(EDIT_FILE),
    [GROK_TEMP_CLEANUP_KEYS.GIT_WORK]: namedResolver(GIT_WORK),
    [GROK_TEMP_CLEANUP_KEYS.WORKSPACES]: namedResolver(WORKSPACE),
    [GROK_TEMP_CLEANUP_KEYS.SEARCH_FILES]: namedResolver(SEARCH_FILE),
};
