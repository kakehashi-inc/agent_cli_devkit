import { CLAUDE_DIR } from '../../../shared/agents/claude/constants';
import type { CleanupProbe, ProbeEntry } from '../common/cleanup/CleanupProbe';
import { withBom } from '../common/fs/atomicFile';
import type { HomeFs } from '../common/wsl/HomeFs';

// 直下のエントリの名前にセッション ID を持つ、~/.claude 配下のディレクトリ。
const SESSION_DIRS = [
    'file-history',
    'session-env',
    'debug',
    'uploads',
    'image-cache',
    'dev-mods',
    'child-logs',
] as const;
// チームの状態（<チーム名>/config.json にリーダーのセッション ID を持つ）と、タスクの一覧（名前はセッション ID かチーム名）
const TEAMS_DIR = 'teams';
const TASKS_DIR = 'tasks';
const TEAM_CONFIG_FILE = 'config.json';
const TEAM_CONFIG_MAX_BYTES = 1024 * 1024;
// 既定のチーム名（session-<リーダーのセッション ID の先頭 8 桁>）
const DEFAULT_TEAM_NAME = /^session-([0-9a-f]{8})$/i;
const SESSION_ID_IN_NAME = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

// 入力履歴。1 行が入力 1 件の JSON で、入力したセッションの ID を持つ。
const HISTORY_REL = `${CLAUDE_DIR}/history.jsonl`;
const HISTORY_SESSION_KEY = 'sessionId';
// 書き込みの直前に内容が変わった場合に読み直す回数。
const WRITE_ATTEMPTS = 3;

/** 名前に含まれるセッション ID のうち、known にあるもの（小文字）。無ければ undefined。 */
export function knownSessionIn(name: string, known: ReadonlySet<string>): string | undefined {
    return (name.match(SESSION_ID_IN_NAME) ?? []).map(id => id.toLowerCase()).find(id => known.has(id));
}

/** チームの状態（config.json）の内容から、リーダーのセッション ID（小文字）を読む。読めなければ undefined。 */
export function teamLeadSession(config: string): string | undefined {
    try {
        const parsed: unknown = JSON.parse(config);
        const id =
            parsed !== null && typeof parsed === 'object' ? (parsed as Record<string, unknown>).leadSessionId : null;
        return typeof id === 'string' ? id.toLowerCase() : undefined;
    } catch {
        return undefined;
    }
}

/** 既定のチーム名に対応するセッション ID。先頭 8 桁が同じセッションが複数あれば、決められないので undefined。 */
export function sessionOfTeamName(name: string, known: ReadonlySet<string>): string | undefined {
    const prefix = DEFAULT_TEAM_NAME.exec(name)?.[1]?.toLowerCase();
    if (!prefix) return undefined;
    const matched = [...known].filter(id => id.startsWith(`${prefix}-`));
    return matched.length === 1 ? matched[0] : undefined;
}

/**
 * ~/.claude 配下のセッションごとの保存物（ファイルの控え・環境変数・デバッグログ・添付・作成した mod・タスク・チームなど）を、
 * known のセッション ID（小文字）ごとに返す。どのセッションのものか分からないものは含めない。
 */
export async function listClaudeSessionArtifacts(
    probe: CleanupProbe,
    claudeDir: string,
    known: ReadonlySet<string>
): Promise<Map<string, ProbeEntry[]>> {
    const artifacts = new Map<string, ProbeEntry[]>();
    if (known.size === 0) return artifacts;
    const add = (sessionId: string | undefined, entry: ProbeEntry) => {
        if (sessionId) artifacts.set(sessionId, [...(artifacts.get(sessionId) ?? []), entry]);
    };
    const [teams, tasks, ...others] = (
        await probe.listEach([TEAMS_DIR, TASKS_DIR, ...SESSION_DIRS].map(dir => probe.join(claudeDir, dir)))
    ).map(entries => entries ?? []);

    const teamDirs = teams.filter(entry => entry.type === 'dir');
    const configs = await probe.readHeads(
        teamDirs.map(entry => probe.join(entry.path, TEAM_CONFIG_FILE)),
        TEAM_CONFIG_MAX_BYTES
    );
    const teamSessions = new Map<string, string>();
    teamDirs.forEach((entry, i) => {
        const lead = teamLeadSession(configs[i]?.toString('utf8') ?? '');
        const sessionId = lead ? (known.has(lead) ? lead : undefined) : sessionOfTeamName(entry.name, known);
        if (sessionId) teamSessions.set(entry.name, sessionId);
        add(sessionId, entry);
    });
    for (const entry of tasks) {
        add(
            knownSessionIn(entry.name, known) ?? teamSessions.get(entry.name) ?? sessionOfTeamName(entry.name, known),
            entry
        );
    }
    for (const entry of others.flat()) add(knownSessionIn(entry.name, known), entry);
    return artifacts;
}

/**
 * JSON Lines のテキストから、セッション ID が ids（小文字）にある行を取り除く。解析できない行と、ID の無い行は残す。
 * 残す行の内容と改行は変えない。
 */
export function removeHistoryLines(text: string, ids: ReadonlySet<string>): { text: string; removed: number } {
    let removed = 0;
    const kept = text.split(/(?<=\n)/).filter(line => {
        let sessionId: unknown;
        try {
            sessionId = (JSON.parse(line) as Record<string, unknown> | null)?.[HISTORY_SESSION_KEY];
        } catch {
            return true;
        }
        const matched = typeof sessionId === 'string' && ids.has(sessionId.toLowerCase());
        if (matched) removed++;
        return !matched;
    });
    return { text: removed > 0 ? kept.join('') : text, removed };
}

/**
 * 入力履歴から、ids（小文字のセッション ID）のセッションで入力した行を取り除く。ファイルが無ければ何もしない。
 * 同じディレクトリの一時ファイルと rename で置き換え、書き込みの直前に内容が変わっていれば読み直してやり直す。
 * 取り除けなかった場合は例外を投げる。
 */
export async function removeClaudeHistoryLines(fs: HomeFs, ids: ReadonlySet<string>): Promise<void> {
    if (ids.size === 0) return;
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
        const read = await fs.readTextStrict(HISTORY_REL);
        if (read.kind === 'missing') return;
        if (read.kind !== 'ok') {
            throw new Error(`Failed to read ${HISTORY_REL}: ${read.kind === 'error' ? read.code : read.kind}`);
        }
        if (!read.utf8Clean) throw new Error(`${HISTORY_REL} is not valid UTF-8`);
        const next = removeHistoryLines(read.text, ids);
        if (next.removed === 0) return;
        const written = await fs.writeTextAtomic(HISTORY_REL, withBom(next.text, read.hadBom), {
            expectedRevision: read.revision,
        });
        if (written.kind === 'ok') return;
        if (written.kind !== 'conflict') {
            throw new Error(
                `Failed to write ${HISTORY_REL}: ${written.kind === 'error' ? written.code : written.kind}`
            );
        }
    }
    throw new Error(`${HISTORY_REL} kept changing while removing prompts`);
}

/** 入力履歴の表示用のパス。 */
export function claudeHistoryPath(fs: HomeFs): Promise<string> {
    return fs.displayPath(HISTORY_REL);
}
