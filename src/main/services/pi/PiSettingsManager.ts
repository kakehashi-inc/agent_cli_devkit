import {
    PI_SESSION_DIR_KEY,
    PI_SETTINGS_REL,
    PI_TIMEOUT_SETTING_KEYS,
    PI_WSL_CLI_TEST,
    SETTINGS_FIELDS,
} from '../../../shared/agents/pi/constants';
import type { SettingsFieldValue } from '../../../shared/agents/pi/types';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import { JsonSettingsManager } from '../common/json/JsonSettingsManager';
import { WslDetector } from '../common/wsl/WslDetector';
import { piNativeAvailable } from './piCli';
import { piSessionDirSetting } from './piPaths';

/**
 * タイムアウトの値を pi と同じ規則で読む。
 * - number: 0 以上の数値。
 * - text: "disabled"（0）か数字の文字列で、value は pi が使う値（小数点以下を切り捨てる）。
 * - invalid: 負の数、そのほかの文字列、数値と文字列以外。pi は起動時にエラーにする。
 */
type TimeoutState = { kind: 'absent' | 'number' | 'invalid' } | { kind: 'text'; value: number };

function timeoutState(value: unknown): TimeoutState {
    if (value === undefined) return { kind: 'absent' };
    if (typeof value === 'number') return value >= 0 ? { kind: 'number' } : { kind: 'invalid' };
    if (typeof value !== 'string') return { kind: 'invalid' };
    const trimmed = value.trim();
    if (trimmed.toLowerCase() === 'disabled') return { kind: 'text', value: 0 };
    const parsed = trimmed.length > 0 ? Number(trimmed) : Number.NaN;
    return Number.isFinite(parsed) && parsed >= 0 ? { kind: 'text', value: Math.floor(parsed) } : { kind: 'invalid' };
}

/** 文字列で書かれたタイムアウトを、pi が使う数値として見せる。 */
function withTimeoutNumbers(
    root: Record<string, unknown>,
    values: Record<string, SettingsFieldValue>
): Record<string, SettingsFieldValue> {
    const next = { ...values };
    for (const key of PI_TIMEOUT_SETTING_KEYS) {
        const state = timeoutState(root[key]);
        if (state.kind === 'text') next[key] = state.value;
    }
    return next;
}

/** 文字列で書かれたタイムアウト、pi が読めないタイムアウト、セッションの保存先の指定（空でない文字列）に注記を付ける。 */
function piFieldNotices(root: Record<string, unknown>): Record<string, string> {
    const notices: Record<string, string> = {};
    for (const key of PI_TIMEOUT_SETTING_KEYS) {
        const state = timeoutState(root[key]);
        if (state.kind === 'text') notices[key] = 'notice.timeoutText';
        if (state.kind === 'invalid') notices[key] = 'notice.timeoutInvalid';
    }
    if (piSessionDirSetting(root) !== null) notices[PI_SESSION_DIR_KEY] = 'notice.sessionDirNotFollowed';
    return notices;
}

/**
 * pi の全体設定（~/.pi/agent/settings.json）を編集する。pi と同じく先頭の BOM を除いた厳密な JSON として読み、
 * 空のファイルは空の設定とする。タイムアウトの文字列の値は pi が使う数値で表示する。
 */
export class PiSettingsManager extends JsonSettingsManager {
    constructor(detector: WslDetector, runner: AgentCliRunner) {
        super(detector, {
            configRel: PI_SETTINGS_REL,
            wslTest: PI_WSL_CLI_TEST,
            nativeAvailable: () => piNativeAvailable(runner),
            fields: SETTINGS_FIELDS,
            syntax: 'strict',
            displayValues: withTimeoutNumbers,
            fieldNotices: piFieldNotices,
        });
    }
}
