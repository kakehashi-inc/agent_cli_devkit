import { existsSync } from 'fs';
import { extname, posix } from 'path';
import { formatConfigDetail } from '../../../shared/agents/configFileFailure';
import {
    PI_AGENT_DIR,
    PI_CLI_COMMAND,
    PI_DISABLED_EXTENSIONS_DIR,
    PI_DISABLED_PACKAGES_REL,
    PI_EXTENSIONS_DIR,
    PI_PACKAGES_KEY,
    PI_PLUGIN_CAPABILITIES,
    PI_SETTINGS_REL,
    PI_WSL_CLI_TEST,
} from '../../../shared/agents/pi/constants';
import type {
    OSType,
    PiEnvironment,
    PluginCatalogReport,
    PluginEntry,
    PluginEnvReport,
    PluginOpResult,
} from '../../../shared/agents/pi/types';
import {
    deleteJsoncProperty,
    insertJsoncArrayElements,
    readJsoncArray,
    removeJsoncArrayElements,
    setJsoncProperty,
} from '../../utils/jsoncEdit';
import { insertByOrder, insertionPoints } from '../../utils/orderedInsert';
import { AgentCliRunner, validateOperand, type CliRunResult } from '../common/cli/AgentCliRunner';
import type { ListedEntry } from '../common/fs/atomicFile';
import {
    commitConfigChanges,
    fileError,
    withFinalEol,
    type ConfigChange,
    type ConfigFile,
} from '../common/fs/configFile';
import { guardEdit, isJsonRecord, readStrictJsonFile, sidecarChange } from '../common/json/jsonConfigFile';
import { HomeFs } from '../common/wsl/HomeFs';
import { WslDetector } from '../common/wsl/WslDetector';
import { piCliVersion } from './piCli';
import {
    hasOptionLikeValue,
    isAcceptedInstallSource,
    parsePiPackageSource,
    piPackageIdentity,
} from './piPackageSource';
import { readPiPathContext, resolvePiPath, toPosixPath, type PiPathContext } from './piPaths';
import { isEnabledByPiOverrides, piOverridePatterns, type PiResourceOverrides } from './piResourceOverrides';

// packages 配列（設定ファイルと退避ファイルで同じ位置）。
interface PackagesState {
    file: ConfigFile;
    // 編集の起点のテキスト。未作成と空のファイルは空のオブジェクト。
    raw: string;
    // packages 配列の全要素（解釈できない要素も位置を保って保持する）と、同じ並びの要素の原文。
    items: unknown[];
    rawItems: string[];
}

interface DisabledState extends PackagesState {
    // パッケージの同一性 → 無効化した時点の settings.json の packages の並び。配列以外の値は記録が無いものとして扱う。
    positions: Record<string, unknown>;
}

// ローカルの拡張の、pi が読み込まない理由。
type ExtensionNotLoadedReason = 'root-entry' | 'file-name-case' | 'no-entry' | 'disabled-in-settings';

// 拡張の入口のファイル。homeRel はホームからの相対パスで、ホームの外のパスは null。
interface ExtensionEntryPath {
    homeRel: string | null;
}

const PACKAGES_PATH = [PI_PACKAGES_KEY];
const POSITIONS_KEY = 'positions';
const PACKAGE_ID_PREFIX = 'package:';
const LOCAL_ID_PREFIX = 'local:';
const LOCAL_DIRS = [PI_EXTENSIONS_DIR, PI_DISABLED_EXTENSIONS_DIR];
// pi が拡張として読むファイルの拡張子（pi は大文字小文字まで一致するものだけを読む）。
const EXTENSION_FILE_SUFFIXES = ['.ts', '.js'];
// フォルダーを拡張とみなす入口（pi は package.json の pi.extensions、無ければ index.ts、index.js の順に探す）。
const MANIFEST_FILE = 'package.json';
const INDEX_FILES = ['index.ts', 'index.js'];
// npm のパッケージの導入先（エージェントディレクトリの npm/node_modules/<name>）。
const NPM_MODULES_REL = `${PI_AGENT_DIR}/npm/node_modules`;
// アプリが起動する pi のパッケージ操作に必ず付け、プロジェクト（ホーム）の .pi の設定と拡張を使わせない。
const NO_APPROVE = '--no-approve';
// pi install / remove は npm・git の取得と削除まで行うため長めに待つ。
const PACKAGE_COMMAND_TIMEOUT_MS = 5 * 60_000;
// 退避ファイルが壊れていて操作を止めたときの結果（文言にファイル名を埋め込む）。
const INVALID_DISABLED_FILE: PluginOpResult = {
    ok: false,
    message: 'invalid-disabled-file',
    messageParams: { file: posix.basename(PI_DISABLED_PACKAGES_REL) },
};
// ファイルが使用中か、アクセスが拒否されたため、OS が移動・削除を拒んだことを表すエラーコード。
const LOCKED_CODES = ['EPERM', 'EBUSY', 'EACCES'];

/** packages の要素のソース（文字列か、オブジェクトの source）。解釈できない要素は null。 */
function sourceOf(item: unknown): string | null {
    if (typeof item === 'string') return item.trim().length > 0 ? item : null;
    if (isJsonRecord(item) && typeof item.source === 'string' && item.source.trim().length > 0) return item.source;
    return null;
}

/** ファイルが使用中か、アクセスが拒否されたため、OS が移動・削除を拒んだことを表すエラーか。 */
function isLockedError(error: unknown): boolean {
    return LOCKED_CODES.includes(String((error as NodeJS.ErrnoException).code));
}

/**
 * pi（~/.pi/agent）のパッケージとローカルの拡張を管理する。
 * - settings.json の packages（文字列か { source, ... }）: 一覧は settings.json を厳密な JSON として直接読む。
 *   導入は `pi install <source> --no-approve`、削除は `pi remove <source> --no-approve` で行い、実行の前に settings.json を
 *   読めることを確かめる（pi は読めない settings.json への保存を黙って飛ばすため）。同じパッケージ（npm は名前、Git は
 *   ホストとパス、ローカルは解決したパス）の要素はまとめて 1 行にし、まとめて操作する。
 *   無効化は要素を原文のまま settings-disabled-packages.json へ移し、無効化した時点の並びを記録して、有効化で元の位置へ戻す。
 *   無効化中のパッケージの削除も `pi remove` で行う。pi は導入された実体を消したあと、settings.json に無いため
 *   「No matching package found」で終了コード 1 を返すので、それを成功として扱い、退避ファイルの要素を除く。
 *   接頭辞の後ろの値が `-` で始まるソースは pi に渡せないので、削除では pi を実行せずに要素だけを除く。
 *   退避ファイルが壊れている場合は、一覧では空として扱って警告を添え、パッケージの操作は行わない。
 * - ~/.pi/agent/extensions のローカルの拡張（直下の .ts / .js ファイルと入口のあるフォルダー）: 無効化すると
 *   extensions-disabled へ移動し、削除はファイルかフォルダーを消す。pi が読み込まない行（settings.json の extensions の
 *   指定で止めているものを含む）には理由の注記を付ける。
 */
export class PiPluginManager {
    constructor(
        private readonly detector: WslDetector,
        private readonly runner: AgentCliRunner
    ) {}

    private nativeLabel(): string {
        const platform = process.platform as OSType;
        if (platform === 'win32') return 'Windows';
        if (platform === 'darwin') return 'macOS';
        return 'Linux';
    }

    private fsFor(env: PiEnvironment): HomeFs {
        return new HomeFs(env, this.detector);
    }

    async getEnvironments(): Promise<{ env: PiEnvironment; label: string }[]> {
        const result: { env: PiEnvironment; label: string }[] = [];
        if ((await piCliVersion(this.runner, { kind: 'native' })) !== null) {
            result.push({ env: { kind: 'native' }, label: this.nativeLabel() });
        }
        for (const distro of await this.detector.getDistrosWithTest(PI_WSL_CLI_TEST)) {
            const env: PiEnvironment = { kind: 'wsl', distro: distro.distro };
            if ((await piCliVersion(this.runner, env)) !== null) result.push({ env, label: distro.distro });
        }
        return result;
    }

    // ---- packages 配列 ----

    /** packages 配列を読む。packages があって配列でなければ invalid-file を投げる。 */
    private packagesState(file: ConfigFile): PackagesState {
        const raw = file.text.length > 0 ? file.text : '{}\n';
        const scope = readJsoncArray(raw, PACKAGES_PATH);
        if (scope.present && !scope.isArray) {
            throw fileError('invalid-file', file.rel, formatConfigDetail({ code: 'packages-not-array' }));
        }
        return {
            file,
            raw,
            items: scope.elements.map(element => element.value),
            rawItems: scope.elements.map(element => element.rawText),
        };
    }

    /** settings.json を pi と同じく厳密な JSON として読む。読めなければ例外を投げる。 */
    private async readSettings(fs: HomeFs): Promise<{ state: PackagesState; root: Record<string, unknown> }> {
        const { file, root } = await readStrictJsonFile(fs, PI_SETTINGS_REL, { allowEmpty: true });
        return { state: this.packagesState(file), root };
    }

    /** 退避ファイルを読む。厳密な JSON として読めないか、packages が配列でなければ null。 */
    private async readDisabled(fs: HomeFs): Promise<DisabledState | null> {
        try {
            const { file, root } = await readStrictJsonFile(fs, PI_DISABLED_PACKAGES_REL, { allowEmpty: true });
            const positions = root[POSITIONS_KEY];
            return { ...this.packagesState(file), positions: isJsonRecord(positions) ? positions : {} };
        } catch (error) {
            console.warn(`Failed to read ${PI_DISABLED_PACKAGES_REL}:`, error);
            return null;
        }
    }

    /** 要素の同一性を返す関数。解釈できない要素は null。 */
    private identityFn(context: PiPathContext): (item: unknown) => string | null {
        return item => {
            const source = sourceOf(item);
            return source === null ? null : piPackageIdentity(parsePiPackageSource(source), context);
        };
    }

    /** isTarget の要素の位置の一覧。 */
    private indexesOf(state: PackagesState, isTarget: (item: unknown) => boolean): number[] {
        return state.items.flatMap((item, index) => (isTarget(item) ? [index] : []));
    }

    /** 編集の結果が pi の読める厳密な JSON であることを確かめて、設定ファイルの変更にする。 */
    private strictChange(file: ConfigFile, next: string): ConfigChange {
        guardEdit(file.rel, () => JSON.parse(next));
        return { file, next: withFinalEol(next, file.eol) };
    }

    /**
     * 退避ファイルの変更を組み立てる。isTarget の要素を除き、append を末尾へ原文のまま足し、位置の記録を positions にする。
     * 位置の記録は退避中の要素の分だけを残し、中身が空のオブジェクトになったらファイルごと削除する。
     */
    private disabledChange(
        state: DisabledState,
        isTarget: (item: unknown) => boolean,
        append: { value: unknown; raw: string }[],
        positions: Record<string, unknown>,
        identityOf: (item: unknown) => string | null
    ): ConfigChange {
        const removed = this.indexesOf(state, isTarget);
        const items = [...state.items.filter((_, index) => !removed.includes(index)), ...append.map(a => a.value)];
        const remaining = new Set(items.map(identityOf));
        const kept = Object.fromEntries(Object.entries(positions).filter(([key]) => remaining.has(key)));
        const next = guardEdit(state.file.rel, () => {
            const withoutRemoved = removeJsoncArrayElements(state.raw, PACKAGES_PATH, removed);
            const withItems = insertJsoncArrayElements(
                withoutRemoved,
                PACKAGES_PATH,
                append.map(element => ({ index: state.items.length - removed.length, rawText: element.raw }))
            );
            return Object.keys(kept).length === 0
                ? deleteJsoncProperty(withItems, [POSITIONS_KEY])
                : setJsoncProperty(withItems, [POSITIONS_KEY], kept);
        });
        const change = sidecarChange(state.file, withFinalEol(next, state.file.eol));
        return change.next === null ? change : this.strictChange(state.file, change.next);
    }

    /**
     * settings.json の要素に、退避中の他のパッケージを記録した並びに沿って戻した並び（無効化した時点の並びとして記録する）。
     * 位置の記録が無いパッケージは、戻す位置が分からないため含めない。
     */
    private mergedOrder(
        settings: PackagesState,
        disabled: DisabledState,
        exclude: string,
        identityOf: (item: unknown) => string | null
    ): unknown[] {
        const keys = new Set(disabled.items.map(identityOf));
        let merged = settings.items;
        for (const key of keys) {
            if (key === null || key === exclude) continue;
            const record = disabled.positions[key];
            if (!Array.isArray(record)) continue;
            const isGroup = (item: unknown) => identityOf(item) === key;
            merged = insertByOrder(merged, disabled.items.filter(isGroup), record, isGroup);
        }
        return merged;
    }

    /** 無効化: settings.json の key の要素を退避ファイルへ移す。退避ファイルに残っていた同じパッケージの古い要素は置き換える。 */
    private disableChanges(
        settings: PackagesState,
        disabled: DisabledState,
        key: string,
        identityOf: (item: unknown) => string | null
    ): ConfigChange[] {
        const isTarget = (item: unknown) => identityOf(item) === key;
        const moving = this.indexesOf(settings, isTarget).map(index => ({
            value: settings.items[index],
            raw: settings.rawItems[index],
        }));
        const order = this.mergedOrder(settings, disabled, key, identityOf);
        const next = guardEdit(settings.file.rel, () =>
            removeJsoncArrayElements(settings.raw, PACKAGES_PATH, this.indexesOf(settings, isTarget))
        );
        // 移動先を先に書き込むので、途中で失敗しても要素は消えない。
        return [
            this.disabledChange(disabled, isTarget, moving, { ...disabled.positions, [key]: order }, identityOf),
            this.strictChange(settings.file, next),
        ];
    }

    /** 有効化: 退避中の key の要素を、記録した並びに沿って settings.json の元の位置へ原文のまま戻す。 */
    private enableChanges(
        settings: PackagesState,
        disabled: DisabledState,
        key: string,
        identityOf: (item: unknown) => string | null
    ): ConfigChange[] {
        const isTarget = (item: unknown) => identityOf(item) === key;
        const indexes = this.indexesOf(disabled, isTarget);
        const values = indexes.map(index => disabled.items[index]);
        const points = insertionPoints(settings.items, values, disabled.positions[key], isTarget);
        const next = guardEdit(settings.file.rel, () =>
            insertJsoncArrayElements(
                settings.raw,
                PACKAGES_PATH,
                indexes.map((index, m) => ({ index: points[m], rawText: disabled.rawItems[index] }))
            )
        );
        // 移動先を先に書き込むので、途中で失敗しても要素は消えない。
        return [
            this.strictChange(settings.file, next),
            this.disabledChange(disabled, isTarget, [], disabled.positions, identityOf),
        ];
    }

    /** 登録だけを外す: settings.json と退避ファイルから isTarget の要素を除く（退避ファイルの位置の記録も整理する）。 */
    private registrationRemovalChanges(
        settings: PackagesState,
        disabled: DisabledState,
        isTarget: (item: unknown) => boolean,
        identityOf: (item: unknown) => string | null
    ): ConfigChange[] {
        const changes: ConfigChange[] = [];
        const indexes = this.indexesOf(settings, isTarget);
        if (indexes.length > 0) {
            const next = guardEdit(settings.file.rel, () =>
                removeJsoncArrayElements(settings.raw, PACKAGES_PATH, indexes)
            );
            changes.push(this.strictChange(settings.file, next));
        }
        if (disabled.items.some(isTarget)) {
            changes.push(this.disabledChange(disabled, isTarget, [], disabled.positions, identityOf));
        }
        return changes;
    }

    /** npm のパッケージの導入先の package.json の version。名前が導入先のパスにできない形なら読まない。 */
    private async installedNpmVersions(fs: HomeFs, names: string[]): Promise<Map<string, string>> {
        const safe = names.filter(name => /^(?:@[^/\\]+\/)?[^/\\]+$/.test(name) && !name.split('/').includes('..'));
        const rels = new Map(safe.map(name => [name, `${NPM_MODULES_REL}/${name}/${MANIFEST_FILE}`]));
        const reads = await fs.readTextStrictMany([...rels.values()]);
        const versions = new Map<string, string>();
        for (const [name, rel] of rels) {
            const read = reads.get(rel);
            if (read?.kind !== 'ok') continue;
            try {
                const manifest: unknown = JSON.parse(read.text);
                if (isJsonRecord(manifest) && typeof manifest.version === 'string') {
                    versions.set(name, manifest.version);
                }
            } catch {
                // 読めない package.json のバージョンは表示しない。
            }
        }
        return versions;
    }

    /** packages の要素の一覧の行。 */
    private packageEntry(
        item: unknown,
        source: string,
        enabled: boolean,
        context: PiPathContext,
        versions: Map<string, string>
    ): PluginEntry {
        const parsed = parsePiPackageSource(source);
        const id = `${PACKAGE_ID_PREFIX}${source}`;
        const note = isJsonRecord(item) ? { noteKey: 'pi.plugins.filteredNote' } : {};
        if (parsed.type === 'npm') {
            const version = versions.get(parsed.name) ?? parsed.version;
            return { id, name: parsed.name, version, marketplace: 'npm', enabled, ...note };
        }
        if (parsed.type === 'git') {
            return {
                id,
                name: `${parsed.host}/${parsed.path}`,
                version: parsed.ref,
                marketplace: 'git',
                enabled,
                ...note,
            };
        }
        const name = resolvePiPath(parsed.path, context) ?? source;
        return { id, name, version: null, marketplace: 'file', enabled, ...note };
    }

    // ---- ローカルの拡張 ----

    private localRel(dir: string, name?: string): string {
        return name === undefined ? `${PI_AGENT_DIR}/${dir}` : `${PI_AGENT_DIR}/${dir}/${name}`;
    }

    /** フォルダーの直下のエントリ。無いフォルダーとリンク切れは空、読めなければ例外を投げる。 */
    private async listDir(fs: HomeFs, rel: string): Promise<ListedEntry[]> {
        const listed = await fs.listEntries(rel);
        if (listed.kind === 'ok') return listed.entries;
        if (listed.kind === 'error') throw fileError('read-failed', rel, listed.code);
        return [];
    }

    /** 一覧に出す拡張の候補（pi が見る直下の .ts / .js ファイルとフォルダー。`.` で始まる名前と node_modules は除く）。 */
    private isExtensionCandidate(entry: ListedEntry): boolean {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') return false;
        if (entry.kind === 'dir') return true;
        return entry.kind === 'file' && EXTENSION_FILE_SUFFIXES.includes(extname(entry.name).toLowerCase());
    }

    /** package.json の pi.extensions（文字列の配列）。無い・読めなければ null。 */
    private async manifestExtensions(fs: HomeFs, rel: string): Promise<string[] | null> {
        const read = await fs.readTextStrict(rel);
        if (read.kind !== 'ok') return null;
        try {
            const manifest: unknown = JSON.parse(read.text);
            if (!isJsonRecord(manifest) || !isJsonRecord(manifest.pi)) return null;
            const extensions = manifest.pi.extensions;
            if (!Array.isArray(extensions) || !extensions.every(entry => typeof entry === 'string')) return null;
            return extensions as string[];
        } catch {
            return null;
        }
    }

    /**
     * マニフェストに書かれた入口が在るか。ホームの中のパスは確かめ、ホームの外のパスは native だけ確かめる
     * （WSL では在るものとする）。
     */
    private async manifestEntryPath(
        fs: HomeFs,
        dirRel: string,
        entry: string,
        context: PiPathContext
    ): Promise<ExtensionEntryPath | null> {
        const path = toPosixPath(entry, context.windows);
        const absolute = context.windows ? /^(?:[A-Za-z]:)?\//.test(path) : path.startsWith('/');
        if (!absolute) {
            const homeRel = posix.normalize(posix.join(dirRel, path));
            if (!homeRel.startsWith('../') && homeRel !== '..') {
                return (await fs.exists(homeRel)) ? { homeRel } : null;
            }
        }
        if (fs.usesDistro) return { homeRel: null };
        const home = context.home ?? '';
        const abs = absolute ? path : posix.join(home, dirRel, path);
        if (!existsSync(abs)) return null;
        const inHome = home.length > 0 && abs.startsWith(`${home}/`);
        return { homeRel: inHome ? abs.slice(home.length + 1) : null };
    }

    /**
     * フォルダー（entries はその直下）の拡張の入口を pi と同じ順で探す。package.json の pi.extensions のうち在るもの、
     * 無ければ index.ts、index.js。どれも無ければ null。
     */
    private async extensionEntries(
        fs: HomeFs,
        dirRel: string,
        entries: ListedEntry[],
        context: PiPathContext
    ): Promise<ExtensionEntryPath[] | null> {
        const present = (name: string) => entries.some(entry => entry.name === name && entry.kind !== 'dangling');
        if (present(MANIFEST_FILE)) {
            const manifest = (await this.manifestExtensions(fs, `${dirRel}/${MANIFEST_FILE}`)) ?? [];
            const found: ExtensionEntryPath[] = [];
            for (const entry of manifest) {
                const path = await this.manifestEntryPath(fs, dirRel, entry, context);
                if (path) found.push(path);
            }
            if (found.length > 0) return found;
        }
        const index = INDEX_FILES.find(present);
        return index === undefined ? null : [{ homeRel: `${dirRel}/${index}` }];
    }

    /** 入口が settings.json の extensions の指定のうえで読み込まれるか。エージェントディレクトリの外は指定を比べない。 */
    private isEntryEnabled(path: ExtensionEntryPath, overrides: PiResourceOverrides): boolean {
        if (path.homeRel === null) return true;
        return isEnabledByPiOverrides(overrides, 'extensions', posix.relative(PI_AGENT_DIR, path.homeRel));
    }

    /**
     * extensions の行ごとに、pi が読み込まない理由を返す（読み込まれる行は含めない）。
     * extensions 自身に入口があれば pi はそれだけを読み、無ければ直下の .ts / .js ファイル（大文字小文字まで一致）と
     * 入口のあるフォルダーを読む。どの入口も settings.json の extensions の指定で止めている行は disabled-in-settings。
     * .gitignore などの無視ファイルは判定しない。
     */
    private async extensionReasons(
        fs: HomeFs,
        entries: ListedEntry[],
        overrides: PiResourceOverrides
    ): Promise<Map<string, ExtensionNotLoadedReason>> {
        const dirRel = this.localRel(PI_EXTENSIONS_DIR);
        const rootEntries = await this.extensionEntries(fs, dirRel, entries, overrides);
        const reasons = new Map<string, ExtensionNotLoadedReason>();
        for (const entry of entries.filter(candidate => this.isExtensionCandidate(candidate))) {
            const rel = `${dirRel}/${entry.name}`;
            let paths: ExtensionEntryPath[] | null;
            let reason: ExtensionNotLoadedReason;
            if (rootEntries) {
                paths = rootEntries.filter(
                    path => path.homeRel !== null && (path.homeRel === rel || path.homeRel.startsWith(`${rel}/`))
                );
                reason = 'root-entry';
            } else if (entry.kind === 'file') {
                paths = EXTENSION_FILE_SUFFIXES.some(suffix => entry.name.endsWith(suffix)) ? [{ homeRel: rel }] : null;
                reason = 'file-name-case';
            } else {
                // 読めないフォルダーは pi も入口を見つけられないので、入口の無いフォルダーとして扱う。
                const listed = await fs.listEntries(rel);
                const children = listed.kind === 'ok' ? listed.entries : [];
                paths = await this.extensionEntries(fs, rel, children, overrides);
                reason = 'no-entry';
            }
            if (!paths || paths.length === 0) {
                reasons.set(entry.name, reason);
            } else if (!paths.some(path => this.isEntryEnabled(path, overrides))) {
                reasons.set(entry.name, 'disabled-in-settings');
            }
        }
        return reasons;
    }

    /** dir の拡張の行。enabled の行には pi が読み込まない理由を注記する。 */
    private localEntries(
        dir: string,
        entries: ListedEntry[],
        enabled: boolean,
        reasons: Map<string, ExtensionNotLoadedReason>
    ): PluginEntry[] {
        return entries
            .filter(entry => this.isExtensionCandidate(entry))
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(entry => {
                const reason = reasons.get(entry.name);
                return {
                    id: `${LOCAL_ID_PREFIX}${dir}/${entry.name}`,
                    name: entry.name,
                    version: null,
                    marketplace: 'local',
                    enabled,
                    ...(reason ? { noteKey: `pi.plugins.notLoaded.${reason}` } : {}),
                };
            });
    }

    /** `local:<dir>/<name>` を検証して分解する。管理対象外のフォルダーやパス区切りを含む名前は拒否する。 */
    private parseLocalId(id: string): { dir: string; name: string } | null {
        const rest = id.slice(LOCAL_ID_PREFIX.length);
        const slash = rest.indexOf('/');
        if (slash <= 0) return null;
        const dir = rest.slice(0, slash);
        const name = rest.slice(slash + 1);
        if (!LOCAL_DIRS.includes(dir)) return null;
        if (name.length === 0 || name.includes('/') || name.includes('\\') || name.includes('..')) return null;
        return { dir, name };
    }

    // ---- 一覧 ----

    async list(env: PiEnvironment): Promise<PluginEnvReport> {
        const version = await piCliVersion(this.runner, env);
        const base: PluginEnvReport = {
            env,
            label: env.kind === 'wsl' ? (env.distro ?? 'WSL') : this.nativeLabel(),
            cliAvailable: version !== null,
            cliVersion: version,
            plugins: [],
            marketplaces: [],
            capabilities: PI_PLUGIN_CAPABILITIES,
        };
        if (version === null) return base;
        try {
            const fs = this.fsFor(env);
            const { state: settings, root } = await this.readSettings(fs);
            const disabled = await this.readDisabled(fs);
            if (!disabled) base.warningKey = 'pi.plugins.disabledFileInvalid';
            const context = await readPiPathContext(fs);
            const identityOf = this.identityFn(context);
            const packages = [
                ...settings.items.map(item => ({ item, enabled: true })),
                ...(disabled?.items ?? []).map(item => ({ item, enabled: false })),
            ].flatMap(({ item, enabled }) => {
                const source = sourceOf(item);
                return source === null ? [] : [{ item, source, enabled }];
            });
            const npmNames = packages.flatMap(({ source }) => {
                const parsed = parsePiPackageSource(source);
                return parsed.type === 'npm' ? [parsed.name] : [];
            });
            const versions = await this.installedNpmVersions(fs, npmNames);
            // 同じパッケージの要素は 1 行にまとめる（先に現れた有効側を残す）。
            const rows = new Map<string, PluginEntry>();
            for (const { item, source, enabled } of packages) {
                const key = identityOf(item) as string;
                if (!rows.has(key)) rows.set(key, this.packageEntry(item, source, enabled, context, versions));
            }
            const enabledEntries = await this.listDir(fs, this.localRel(PI_EXTENSIONS_DIR));
            const overrides: PiResourceOverrides = { patterns: piOverridePatterns(root), ...context };
            const reasons = await this.extensionReasons(fs, enabledEntries, overrides);
            base.plugins = [
                ...rows.values(),
                ...this.localEntries(PI_EXTENSIONS_DIR, enabledEntries, true, reasons),
                ...this.localEntries(
                    PI_DISABLED_EXTENSIONS_DIR,
                    await this.listDir(fs, this.localRel(PI_DISABLED_EXTENSIONS_DIR)),
                    false,
                    new Map()
                ),
            ];
        } catch (error) {
            base.error = String(error);
        }
        return base;
    }

    async catalog(_env: PiEnvironment): Promise<PluginCatalogReport> {
        return { ok: true, entries: [] };
    }

    // ---- 導入 ----

    async install(env: PiEnvironment, id: string): Promise<PluginOpResult> {
        return this.installFromSource(env, id);
    }

    /**
     * `pi install <source> --no-approve` でパッケージを導入する（pi が settings.json の packages へ追加する）。
     * ソースは npm:・git:・http(s)・ssh の URL と絶対パスだけを受け付ける（接頭辞の無い値は pi がホームを基準の
     * ローカルのパスとして扱うため）。接頭辞の後ろの値が `-` で始まるもの（npm の引数でオプションになる）は受け付けない。
     * settings.json を読めない場合と、退避ファイルが壊れている場合は実行しない。
     * 導入に成功したら、退避ファイルに残る同じパッケージの要素を除く。
     */
    async installFromSource(env: PiEnvironment, source: string): Promise<PluginOpResult> {
        const trimmed = source.trim();
        const fs = this.fsFor(env);
        try {
            const windows = !fs.usesDistro && process.platform === 'win32';
            if (!isAcceptedInstallSource(trimmed, windows) || !validateOperand(trimmed)) {
                return { ok: false, message: 'invalid-package-source' };
            }
            if ((await piCliVersion(this.runner, env)) === null) return { ok: false, message: 'cli-unavailable' };
            await this.readSettings(fs);
            if (!(await this.readDisabled(fs))) return INVALID_DISABLED_FILE;
            const result = await this.runPackageCommand(env, 'install', trimmed);
            if (!result.ok) return { ok: false, message: (result.stderr || result.stdout).trim() };
            const identityOf = this.identityFn(await readPiPathContext(fs));
            const key = identityOf(trimmed) as string;
            const isTarget = (item: unknown) => identityOf(item) === key;
            // 導入には時間がかかるため、退避ファイルは導入のあとで読み直す。
            const disabled = await this.readDisabled(fs);
            if (disabled?.items.some(isTarget)) {
                await commitConfigChanges(fs, [
                    this.disabledChange(disabled, isTarget, [], disabled.positions, identityOf),
                ]);
            }
            return { ok: true };
        } catch (error) {
            return { ok: false, message: String(error) };
        }
    }

    private runPackageCommand(
        env: PiEnvironment,
        command: 'install' | 'remove',
        source: string
    ): Promise<CliRunResult> {
        return this.runner.run(env, PI_CLI_COMMAND, [command, source, NO_APPROVE], PACKAGE_COMMAND_TIMEOUT_MS);
    }

    /** `pi remove` が、settings.json に一致する要素が無いことだけを理由に終了コード 1 で終わったか。 */
    private isNoMatchingPackage(result: CliRunResult, source: string): boolean {
        return (
            result.exitCode === 1 &&
            `${result.stderr}\n${result.stdout}`.includes(`No matching package found for ${source}`)
        );
    }

    // ---- 削除・有効化 ----

    async uninstall(env: PiEnvironment, id: string): Promise<PluginOpResult> {
        const fs = this.fsFor(env);
        try {
            if (id.startsWith(LOCAL_ID_PREFIX)) return await this.removeLocal(fs, id);
            if (!id.startsWith(PACKAGE_ID_PREFIX)) return { ok: false, message: 'invalid-id' };
            return await this.removePackage(env, fs, id.slice(PACKAGE_ID_PREFIX.length));
        } catch (error) {
            return { ok: false, message: String(error) };
        }
    }

    /**
     * `pi remove <source> --no-approve` でパッケージを削除する（ローカルのパスは、pi がホームを基準に解決するため
     * 絶対パスにして渡す）。pi は導入された実体（npm・Git）を消してから settings.json の要素を除く。
     * 無効化中のパッケージは settings.json に無いため、pi は実体を消したうえで「No matching package found」で
     * 終了コード 1 を返す。これを成功として扱い、退避ファイルの要素を除く。それ以外の失敗は pi の出力を返す。
     * 接頭辞の後ろの値が `-` で始まるソース（npm の引数でオプションになる）は pi を実行せず、settings.json と退避ファイルの
     * 要素だけを除き、導入された実体を消していないことを noticeKey で知らせる。
     */
    private async removePackage(env: PiEnvironment, fs: HomeFs, source: string): Promise<PluginOpResult> {
        const { state: settings } = await this.readSettings(fs);
        const disabled = await this.readDisabled(fs);
        if (!disabled) return INVALID_DISABLED_FILE;
        const context = await readPiPathContext(fs);
        const identityOf = this.identityFn(context);
        const key = identityOf(source);
        if (key === null) return { ok: false, message: 'invalid-id' };
        const isTarget = (item: unknown) => identityOf(item) === key;
        const inSettings = settings.items.some(isTarget);
        const inDisabled = disabled.items.some(isTarget);
        if (!inSettings && !inDisabled) return { ok: false, message: 'not-found' };
        if (hasOptionLikeValue(source)) {
            await commitConfigChanges(fs, this.registrationRemovalChanges(settings, disabled, isTarget, identityOf));
            return { ok: true, noticeKey: 'pi.plugins.registrationOnlyRemoved' };
        }
        if ((await piCliVersion(this.runner, env)) === null) return { ok: false, message: 'cli-unavailable' };
        const parsed = parsePiPackageSource(source);
        const cliSource = parsed.type === 'local' ? resolvePiPath(parsed.path, context) : source;
        if (cliSource === null || !validateOperand(cliSource)) return { ok: false, message: 'invalid-id' };
        const result = await this.runPackageCommand(env, 'remove', cliSource);
        if (!result.ok && (inSettings || !this.isNoMatchingPackage(result, cliSource))) {
            return { ok: false, message: (result.stderr || result.stdout).trim() };
        }
        if (inDisabled) {
            await commitConfigChanges(fs, [
                this.disabledChange(disabled, isTarget, [], disabled.positions, identityOf),
            ]);
        }
        return { ok: true };
    }

    /**
     * ローカルの拡張のファイルかフォルダーを削除する。リンクはリンク自体だけを外し、フォルダーの中のリンクも
     * リンク自体だけを外す。使用中などで残った分があれば in-use を返す。
     */
    private async removeLocal(fs: HomeFs, id: string): Promise<PluginOpResult> {
        const local = this.parseLocalId(id);
        if (!local) return { ok: false, message: 'invalid-id' };
        const entry = (await this.listDir(fs, this.localRel(local.dir))).find(item => item.name === local.name);
        if (!entry) return { ok: false, message: 'not-found' };
        const rel = this.localRel(local.dir, local.name);
        if (entry.kind === 'dir' && !entry.isLink) {
            return (await fs.removeDirBestEffort(rel)).removedAll ? { ok: true } : { ok: false, message: 'in-use' };
        }
        try {
            await fs.deleteFile(rel);
            return { ok: true };
        } catch (error) {
            if (isLockedError(error)) return { ok: false, message: 'in-use' };
            throw error;
        }
    }

    async setEnabled(env: PiEnvironment, id: string, enabled: boolean): Promise<PluginOpResult> {
        const fs = this.fsFor(env);
        try {
            if (id.startsWith(LOCAL_ID_PREFIX)) return await this.setLocalEnabled(fs, id, enabled);
            if (!id.startsWith(PACKAGE_ID_PREFIX)) return { ok: false, message: 'invalid-id' };
            const { state: settings } = await this.readSettings(fs);
            const disabled = await this.readDisabled(fs);
            if (!disabled) return INVALID_DISABLED_FILE;
            const identityOf = this.identityFn(await readPiPathContext(fs));
            const key = identityOf(id.slice(PACKAGE_ID_PREFIX.length));
            if (key === null) return { ok: false, message: 'invalid-id' };
            const isTarget = (item: unknown) => identityOf(item) === key;
            const inSettings = settings.items.some(isTarget);
            const inDisabled = disabled.items.some(isTarget);
            if (enabled ? !inDisabled : !inSettings) {
                return (enabled ? inSettings : inDisabled) ? { ok: true } : { ok: false, message: 'not-found' };
            }
            const changes = enabled
                ? this.enableChanges(settings, disabled, key, identityOf)
                : this.disableChanges(settings, disabled, key, identityOf);
            await commitConfigChanges(fs, changes);
            return { ok: true };
        } catch (error) {
            return { ok: false, message: String(error) };
        }
    }

    /**
     * ローカルの拡張を extensions と extensions-disabled の間で移動する（リンクはリンク自体を移す）。
     * 移動先に同じ名前があれば already-exists、使用中などで移動できなければ move-in-use を返し、移動元を残す。
     */
    private async setLocalEnabled(fs: HomeFs, id: string, enabled: boolean): Promise<PluginOpResult> {
        const local = this.parseLocalId(id);
        if (!local) return { ok: false, message: 'invalid-id' };
        if ((local.dir !== PI_DISABLED_EXTENSIONS_DIR) === enabled) return { ok: true };
        const to = this.localRel(enabled ? PI_EXTENSIONS_DIR : PI_DISABLED_EXTENSIONS_DIR, local.name);
        const moved = await fs.moveEntry(this.localRel(local.dir, local.name), to);
        if (moved.kind === 'ok') return { ok: true };
        if (moved.kind === 'exists') return { ok: false, message: 'already-exists' };
        if (moved.kind === 'missing') return { ok: false, message: 'not-found' };
        if (LOCKED_CODES.includes(moved.code)) return { ok: false, message: 'move-in-use' };
        throw fileError('write-failed', to, moved.code);
    }

    async addMarketplace(_env: PiEnvironment, _source: string): Promise<PluginOpResult> {
        return { ok: false, message: 'unsupported' };
    }

    async removeMarketplace(_env: PiEnvironment, _name: string): Promise<PluginOpResult> {
        return { ok: false, message: 'unsupported' };
    }
}
