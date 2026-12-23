import { PI_INSTALL_REL } from '../../../shared/agents/pi/constants';
import {
    entriesResolver,
    homePath,
    inHomeDirs,
    type CleanupResolver,
    type ResolvedChild,
} from '../common/cleanup/resolvedCleanup';

const RELEASES_REL = `${PI_INSTALL_REL}/releases`;
const STAGING_REL = `${PI_INSTALL_REL}/staging`;
// 使っている版の番号を 1 行で持つファイル。
const CURRENT_VERSION_REL = `${PI_INSTALL_REL}/current-version`;
const CURRENT_VERSION_MAX_BYTES = 256;
// releases の直下のフォルダーの名前にする版の番号（pi の package-manager-cli.ts と同じ形）。
const RELEASE_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** current-version の内容から、使っている版の番号を読む。番号の形でなければ null。 */
export function parsePiCurrentVersion(content: Buffer | null | undefined): string | null {
    const version = content?.toString('utf8').trim() ?? '';
    return RELEASE_VERSION.test(version) ? version : null;
}

/** releases の直下のフォルダーのうち、使っている版ではない版。使っている版を特定できないか、そのフォルダーが無ければ空。 */
export const resolvePiOldReleases: CleanupResolver = async probe => {
    const [content] = await probe.readHeads([await homePath(probe, CURRENT_VERSION_REL)], CURRENT_VERSION_MAX_BYTES);
    const current = parsePiCurrentVersion(content);
    if (current === null) return [];
    const releases = await probe.list(await homePath(probe, RELEASES_REL), name => RELEASE_VERSION.test(name));
    if (!releases.some(entry => entry.name === current && entry.type === 'dir')) return [];
    return releases
        .filter(entry => entry.name !== current && entry.type === 'dir' && entry.ownedBySelf)
        .map((entry): ResolvedChild => ({
            name: entry.name,
            path: entry.path,
            type: 'dir',
            size: entry.size,
            fileCount: entry.fileCount,
        }));
};

/** pi の更新が新しい版を組み立てる作業フォルダー。 */
export const resolvePiUpdateStaging: CleanupResolver = entriesResolver(inHomeDirs(STAGING_REL), name =>
    name.startsWith('update-')
);
