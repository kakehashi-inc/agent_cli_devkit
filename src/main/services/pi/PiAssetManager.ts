import { posix } from 'path';
import { PI_SKILLS_REL, PI_WSL_CLI_TEST } from '../../../shared/agents/pi/constants';
import type {
    AssetEntry,
    AssetKind,
    AssetListReport,
    AssetNotLoadedReason,
    PiEnvironment,
} from '../../../shared/agents/pi/types';
import { RECURSIVE_ASSET_MAX_DEPTH } from '../common/assets/assetScan';
import type { AgentCliRunner } from '../common/cli/AgentCliRunner';
import { MarkdownAssetManager } from '../common/assets/MarkdownAssetManager';
import { readPiFrontmatter } from '../common/profile/profileValidators';
import type { HomeFs } from '../common/wsl/HomeFs';
import { WslDetector } from '../common/wsl/WslDetector';
import { piNativeAvailable } from './piCli';
import { isEnabledByPiOverrides, readPiResourceOverrides, type PiResourceOverrides } from './piResourceOverrides';

const SKILL_ENTRY_FILE = 'SKILL.md';
// ルート直下の SKILL.md があると、pi はスキルのフォルダー全体を 1 件のスキルとして読む。
const ROOT_ENTRY_REL = SKILL_ENTRY_FILE;
// name の無いルート直下の .md とルート直下の SKILL.md の名前（スキルのフォルダーの名前）。
const ROOT_SKILL_NAME = posix.basename(PI_SKILLS_REL);

/** 一覧の行の定義ファイルの、ホームからの相対パスとエージェントディレクトリからの相対パス。 */
function definitionPaths(entry: AssetEntry): { homeRel: string; agentRel: string } {
    const rel = entry.isFile ? entry.relPath : `${entry.relPath}/${SKILL_ENTRY_FILE}`;
    return { homeRel: `${PI_SKILLS_REL}/${rel}`, agentRel: `skills/${rel}` };
}

/** 行の場所と名前だけで決まる、pi が読み込まない理由。 */
function structuralReason(entry: AssetEntry, rootEntry: boolean): AssetNotLoadedReason | undefined {
    if (rootEntry && !(entry.isFile && entry.relPath === ROOT_ENTRY_REL)) return 'root-entry-file';
    const segments = entry.relPath.split('/');
    if (segments.some(segment => segment.startsWith('.'))) return 'hidden-name';
    if (segments.includes('node_modules')) return 'node-modules';
    return entry.notLoaded;
}

/**
 * pi（~/.pi/agent/skills）のスキルを管理する。エージェントの種別は無い。
 * - SKILL.md（大文字小文字まで一致）のあるフォルダーを 1 件とし、その下は読まない。目印の無いフォルダーは深さの上限まで探す。
 *   ルート直下の <name>.md も 1 件とする。
 * - pi が読み込まない行に理由を付ける（'.' で始まる名前、node_modules、frontmatter が YAML として読めない、
 *   description が無い、settings.json の skills 配列で止めている、ルート直下の SKILL.md がほかを隠す）。
 * - pi が使う名前（frontmatter の name、無ければフォルダーの名前）が重なる行に、その名前を付ける。
 */
export class PiAssetManager extends MarkdownAssetManager {
    constructor(detector: WslDetector, runner: AgentCliRunner) {
        super(detector, {
            id: 'pi',
            wslTest: PI_WSL_CLI_TEST,
            nativeAvailable: () => piNativeAvailable(runner),
            roots: {
                skills: [
                    {
                        rel: PI_SKILLS_REL,
                        scan: {
                            layout: 'directory',
                            entryFile: SKILL_ENTRY_FILE,
                            maxLevels: RECURSIVE_ASSET_MAX_DEPTH,
                            rootFiles: true,
                            rootEntryClaimsRoot: true,
                            exactNameCase: true,
                        },
                    },
                ],
            },
        });
    }

    async list(env: PiEnvironment, kind: AssetKind): Promise<AssetListReport> {
        const report = await super.list(env, kind);
        if (kind !== 'skills' || !report.available) return report;
        const fs = this.fsFor(env);
        const overrides = await readPiResourceOverrides(fs);
        await this.markSkills(fs, report.entries, overrides);
        return report;
    }

    /** スキルの行に、pi が読み込まない理由と、名前の重なりを記録する。 */
    private async markSkills(fs: HomeFs, entries: AssetEntry[], overrides: PiResourceOverrides): Promise<void> {
        const rows = entries.filter(entry => !entry.status);
        const rootEntry = rows.some(entry => entry.isFile && entry.relPath === ROOT_ENTRY_REL);
        for (const entry of rows) {
            const reason = structuralReason(entry, rootEntry);
            if (reason) entry.notLoaded = reason;
        }
        const candidates = rows.filter(entry => !entry.notLoaded);
        const reads = await fs.readTextStrictMany(candidates.map(entry => definitionPaths(entry).homeRel));
        const names = new Map<string, AssetEntry[]>();
        for (const entry of candidates) {
            const { homeRel, agentRel } = definitionPaths(entry);
            const read = reads.get(homeRel);
            // 読めないファイルは pi も読み込まないが、理由を示せないので印を付けない。
            if (read?.kind !== 'ok') continue;
            const frontmatter = readPiFrontmatter(read.text);
            if (frontmatter.invalid) entry.notLoaded = 'invalid-frontmatter';
            else if (!frontmatter.hasDescription) entry.notLoaded = 'no-description';
            else if (!isEnabledByPiOverrides(overrides, 'skills', agentRel)) entry.notLoaded = 'disabled-in-settings';
            if (entry.notLoaded) continue;
            const name = frontmatter.name ?? (entry.isFile ? ROOT_SKILL_NAME : posix.basename(entry.relPath));
            names.set(name, [...(names.get(name) ?? []), entry]);
        }
        await this.markDuplicateNames(fs, names);
    }

    /** 名前が同じで実体の違う行に、その名前を付ける（同じ実体へのリンクは pi も 1 件として読む）。 */
    private async markDuplicateNames(fs: HomeFs, names: ReadonlyMap<string, AssetEntry[]>): Promise<void> {
        for (const [name, group] of names) {
            if (group.length < 2) continue;
            const keys = await Promise.all(group.map(entry => fs.realPathKey(definitionPaths(entry).homeRel)));
            if (new Set(keys.map((key, index) => key ?? `#${index}`)).size < 2) continue;
            for (const entry of group) entry.duplicateName = name;
        }
    }
}
