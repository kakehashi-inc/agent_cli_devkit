// CLI の版の取り出しと比較

const VERSION = /\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/;

/** 文字列に最初に現れる版（1.2.3 や 1.2.3-beta.1）を返す。無ければ null。 */
export function parseVersion(text: string): string | null {
    return VERSION.exec(text)?.[0] ?? null;
}

/** プレリリースの識別子 1 つを、数字だけのものは数値として、それ以外は文字列として比べる（数値の方が小さい）。 */
function compareIdentifier(left: string, right: string): number {
    const leftNumeric = /^\d+$/.test(left);
    const rightNumeric = /^\d+$/.test(right);
    if (leftNumeric && rightNumeric) return Number(left) - Number(right);
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
    if (left === right) return 0;
    return left < right ? -1 : 1;
}

/** semver の順序で比べ、left が古ければ負、同じなら 0、新しければ正の数を返す。 */
export function compareVersions(left: string, right: string): number {
    const split = (version: string) => {
        const dash = version.indexOf('-');
        return {
            core: (dash === -1 ? version : version.slice(0, dash)).split('.').map(Number),
            pre: dash === -1 ? [] : version.slice(dash + 1).split('.'),
        };
    };
    const a = split(left);
    const b = split(right);
    for (let index = 0; index < 3; index++) {
        if (a.core[index] !== b.core[index]) return a.core[index] - b.core[index];
    }
    // プレリリースの付かない版は、同じ番号のプレリリースより新しい
    if (a.pre.length === 0 || b.pre.length === 0) return b.pre.length - a.pre.length;
    for (let index = 0; index < Math.min(a.pre.length, b.pre.length); index++) {
        const order = compareIdentifier(a.pre[index], b.pre[index]);
        if (order !== 0) return order;
    }
    return a.pre.length - b.pre.length;
}

// 'available': 更新がある。'current': 最新。'ahead': 配信中の版より新しい。
// 'unknown': 最新版を取得できない。'error': 入っている版を取得できない。
export type CliVersionState = 'available' | 'current' | 'ahead' | 'unknown' | 'error';

/** 入っている版と配信中の最新版から、更新の有無を判定する。 */
export function versionStateOf({
    current,
    latest,
}: {
    current: string | null;
    latest: string | null;
}): CliVersionState {
    if (current === null) return 'error';
    if (latest === null) return 'unknown';
    const order = compareVersions(current, latest);
    if (order === 0) return 'current';
    return order < 0 ? 'available' : 'ahead';
}
