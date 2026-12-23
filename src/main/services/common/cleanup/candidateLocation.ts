import type { AgentEnvironment, CleanupCandidate, CleanupCandidateSpec } from '../../../../shared/agents/types';

/** パスの書き方を決める OS。 */
export type LocationOs = 'win32' | 'darwin' | 'linux';

// 候補の定義の location で、複数の場所の区切りと、OS の一時フォルダを表す部分（場所の先頭に書く）。
const LOCATION_SEPARATOR = ', ';
const TEMP_TOKEN = '{temp}';

// 一時フォルダの、OS ごとの書き方。
const TEMP_PREFIX: Record<LocationOs, string> = {
    win32: '%TEMP%\\',
    darwin: '$TMPDIR/',
    linux: '/tmp/',
};

/** 環境の OS（WSL は linux）。 */
export function locationOs(env: AgentEnvironment): LocationOs {
    if (env.kind === 'wsl') return 'linux';
    return process.platform === 'win32' || process.platform === 'darwin' ? process.platform : 'linux';
}

/** 場所 1 つを表示の形にする。一時フォルダの下は OS の区切り文字で書き、それ以外は定義のまま返す。 */
function formatLocation(location: string, os: LocationOs): string {
    if (!location.startsWith(TEMP_TOKEN)) return location;
    const rest = location.slice(TEMP_TOKEN.length);
    return TEMP_PREFIX[os] + (os === 'win32' ? rest.replaceAll('/', '\\') : rest);
}

/** 候補の名前の下に表示する、対象の場所。 */
export function candidateLocation(
    spec: Pick<CleanupCandidateSpec, 'key' | 'path' | 'location'>,
    os: LocationOs
): string {
    return (spec.location ?? spec.path ?? spec.key)
        .split(LOCATION_SEPARATOR)
        .map(location => formatLocation(location, os))
        .join(LOCATION_SEPARATOR);
}

/** 走査した候補に、定義から求めた対象の場所を付ける。 */
export function withLocations(
    candidates: readonly CleanupCandidate[],
    specs: readonly CleanupCandidateSpec[],
    env: AgentEnvironment
): CleanupCandidate[] {
    const os = locationOs(env);
    const byKey = new Map(specs.map(spec => [spec.key, spec]));
    return candidates.map(candidate => {
        const spec = byKey.get(candidate.key);
        return spec ? { ...candidate, location: candidateLocation(spec, os) } : candidate;
    });
}
