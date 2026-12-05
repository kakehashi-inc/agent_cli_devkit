import { PI_TRUST_REL } from '../../../shared/agents/pi/constants';
import type { AgentEnvironment, CleanupChildBadge } from '../../../shared/agents/types';
import { removeJsoncProperty } from '../../utils/jsoncEdit';
import { strictDeepEqual } from '../../utils/strictDeepEqual';
import { createCleanupProbe } from '../common/cleanup/CleanupProbe';
import type { CleanupHandler, HandledChild } from '../common/cleanup/handledCleanup';
import { withBom } from '../common/fs/atomicFile';
import { HomeFs } from '../common/wsl/HomeFs';
import type { WslDetector } from '../common/wsl/WslDetector';
import { isPiAbsolutePath, piPathKey, type PiPathOs } from './piProjectPaths';

// 書き込みの直前に内容が変わった場合に読み直す回数。
const WRITE_ATTEMPTS = 2;

type TrustValue = boolean | null;

/** trust.json のキー 1 件。 */
interface TrustRecord {
    key: string;
    value: TrustValue;
}

/**
 * trust.json のテキストを pi と同じ規則で解析する（BOM は読み取りで除いてある）。JSON のオブジェクトで、
 * すべての値が true・false・null でなければ、pi も読み込めないので例外を投げる。
 */
function parseTrust(text: string): Record<string, TrustValue> {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(`${PI_TRUST_REL} is not a JSON object`);
    }
    for (const value of Object.values(parsed)) {
        if (value !== true && value !== false && value !== null) {
            throw new Error(`${PI_TRUST_REL} has a value that is not true, false, or null`);
        }
    }
    return parsed as Record<string, TrustValue>;
}

/** trust.json のキーを読む。ファイルが無ければ空。読めない・pi が読み込めない内容の場合は例外を投げる。 */
async function readTrustRecords(fs: HomeFs): Promise<TrustRecord[]> {
    const read = await fs.readTextStrict(PI_TRUST_REL);
    if (read.kind === 'missing' || read.kind === 'dangling-link') return [];
    if (read.kind === 'error') throw new Error(`Failed to read ${PI_TRUST_REL}: ${read.code}`);
    return Object.entries(parseTrust(read.text)).map(([key, value]) => ({ key, value }));
}

/** キーの行の名前。絶対パスの形のキーは比較キー、それ以外はキーの原文。 */
function recordRowName(os: PiPathOs, key: string): string {
    return piPathKey(os, key) || key;
}

/**
 * trust.json のうち selectKey が真を返すキーを切り取る。ロックは取らない。
 * 直前に読み直して pi と同じ規則で解析できなければ何も書かない。該当キーだけを切り取るので、他のキーと形式は変わらない。
 * 結果を厳密な JSON として読み直して確かめ、同じディレクトリの一時ファイルと rename で置き換える。
 * 書き込みの直前に内容が変わっていれば読み直してやり直す。切り取れなかった場合は例外を投げる。
 */
async function removeTrustKeys(fs: HomeFs, selectKey: (key: string) => boolean): Promise<void> {
    const rel = PI_TRUST_REL;
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
        const read = await fs.readTextStrict(rel);
        if (read.kind === 'missing') return;
        if (read.kind !== 'ok') {
            throw new Error(`Failed to read ${rel}: ${read.kind === 'error' ? read.code : read.kind}`);
        }
        if (!read.utf8Clean) throw new Error(`${rel} is not valid UTF-8`);
        const records = parseTrust(read.text);
        const keys = Object.keys(records).filter(selectKey);
        if (keys.length === 0) return;

        let next = read.text;
        for (const key of keys) next = removeJsoncProperty(next, [key], { cascade: false });
        const expected = { ...records };
        for (const key of keys) delete expected[key];
        if (!strictDeepEqual(parseTrust(next), expected)) {
            throw new Error(`Removing keys from ${rel} changed other values`);
        }

        const written = await fs.writeTextAtomic(rel, withBom(next, read.hadBom), {
            expectedRevision: read.revision,
        });
        if (written.kind === 'ok') return;
        if (written.kind !== 'conflict') {
            throw new Error(`Failed to write ${rel}: ${written.kind === 'error' ? written.code : written.kind}`);
        }
    }
    throw new Error(`${rel} kept changing while removing keys`);
}

/**
 * pi のプロジェクトの信頼の記録（~/.pi/agent/trust.json）のキーごとの行。比較キーが同じキー（Windows で大文字小文字の
 * 違うものなど）は 1 行にまとめ、値ごとの件数を trusted・untrusted・trustUnset で示す。絶対パスの形でないキーは原文を
 * パス不明として表示する。値そのものは renderer へ送らない。
 * 削除は行の名前に一致するキーをすべて切り取り、ファイル自体は残す。一致するキーが無い名前は消せなかったものとして返し、
 * 書き込めなかった場合は選択した名前（'all' はその時点の行の名前）とファイルのパスを報告する。
 */
export function createPiTrustRecordsHandler(detector: WslDetector): CleanupHandler {
    return {
        async listChildren(env: AgentEnvironment): Promise<HandledChild[]> {
            const { os } = createCleanupProbe(env, detector);
            const groups = new Map<string, { raw: string; keys: number; trusted: number; untrusted: number }>();
            for (const record of await readTrustRecords(new HomeFs(env, detector))) {
                const name = recordRowName(os, record.key);
                const group = groups.get(name) ?? { raw: record.key, keys: 0, trusted: 0, untrusted: 0 };
                group.keys += 1;
                if (record.value === true) group.trusted += 1;
                if (record.value === false) group.untrusted += 1;
                groups.set(name, group);
            }
            return [...groups].map(([name, group]): HandledChild => {
                const countOf = (count: number) => (group.keys > 1 ? { count } : {});
                const unset = group.keys - group.trusted - group.untrusted;
                const badges: CleanupChildBadge[] = [
                    ...(group.trusted > 0 ? [{ key: 'trusted' as const, ...countOf(group.trusted) }] : []),
                    ...(group.untrusted > 0 ? [{ key: 'untrusted' as const, ...countOf(group.untrusted) }] : []),
                    ...(unset > 0 ? [{ key: 'trustUnset' as const, ...countOf(unset) }] : []),
                    ...(group.keys > 1 ? [{ key: 'duplicateKeys' as const, count: group.keys }] : []),
                ];
                return {
                    name,
                    ...(isPiAbsolutePath(os, group.raw) ? { displayName: group.raw } : { pathUnknown: true }),
                    badges,
                    size: 0,
                    fileCount: 1,
                    sizeUnknown: true,
                };
            });
        },
        async remove(env, names, _approved, failedPaths = []) {
            const fs = new HomeFs(env, detector);
            const { os } = createCleanupProbe(env, detector);
            const wanted = names === 'all' ? null : new Set(names);
            const matched = new Set<string>();
            let present: string[] = [];
            try {
                present = [...new Set((await readTrustRecords(fs)).map(record => recordRowName(os, record.key)))];
                await removeTrustKeys(fs, key => {
                    const name = recordRowName(os, key);
                    const hit = !wanted || wanted.has(name);
                    if (hit) matched.add(name);
                    return hit;
                });
            } catch (error) {
                console.error(`Failed to remove pi trust records (${JSON.stringify(env)}):`, error);
                failedPaths.push(await fs.displayPath(PI_TRUST_REL));
                return names === 'all' ? present : [...names];
            }
            return names === 'all' ? [] : names.filter(name => !matched.has(name));
        },
    };
}
