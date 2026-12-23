import { createHash } from 'crypto';
import { describe, expect, it } from 'vitest';
import {
    grokDaemonKeySessionIds,
    grokProjectFolderName,
    grokSessionIdOfName,
    parseGrokWorkspacePath,
    removeGrokWorkspacePaths,
} from './grokHostFormat';

const ID = 'c74e30c4-f465-476d-a457-63ea8749de9e';
const ROOT_ID = '11111111-1111-4111-8111-111111111111';

describe('grokProjectFolderName', () => {
    it('英数字以外を 1 つの - にし、両端の - を除く', () => {
        expect(grokProjectFolderName('win32', 'C:\\Users\\me\\my app_1\\')).toBe('C-Users-me-my-app-1');
        expect(grokProjectFolderName('linux', '/home/me/.config//x')).toBe('home-me-config-x');
    });

    it('名前が残らないパスはハッシュ、長すぎるパスは末尾とハッシュにする', () => {
        const hash = (path: string) => createHash('sha256').update(path).digest('hex');
        expect(grokProjectFolderName('linux', '/')).toBe(hash('/').slice(0, 7));
        const long = `/${'a'.repeat(300)}`;
        const name = grokProjectFolderName('linux', long);
        expect(name).toHaveLength(255);
        expect(name).toBe(`${'a'.repeat(238)}-${hash(long).slice(0, 16)}`);
    });
});

describe('セッションの ID', () => {
    it('ID だけの名前と、ID に拡張子が付いた名前から取り出す', () => {
        expect(grokSessionIdOfName(ID)).toBe(ID);
        expect(grokSessionIdOfName(`${ID}.jsonl.lock`)).toBe(ID);
        expect(grokSessionIdOfName(`daemon-1-${ID}.log`)).toBeNull();
        expect(grokSessionIdOfName(`${ID}0`)).toBeNull();
    });

    it('データベースのキーから取り出し、別の形のキーは対象にしない', () => {
        expect(grokDaemonKeySessionIds(`agentHostDaemon:execConfig:${ID}`)).toEqual([ID]);
        expect(grokDaemonKeySessionIds(`agentHostDaemon:sessionHost:${ID}:42`)).toEqual([ID]);
        expect(grokDaemonKeySessionIds(`agentHostDaemon:subagentInvocation:${ID}:${ROOT_ID}:t`)).toEqual([ID, ROOT_ID]);
        expect(grokDaemonKeySessionIds(`agentHostDaemon:subagentChild:${ID}:${ROOT_ID}`)).toEqual([ID]);
        expect(grokDaemonKeySessionIds('agentHostDaemon:settings')).toEqual([]);
        expect(grokDaemonKeySessionIds(`other:execConfig:${ID}`)).toEqual([]);
    });
});

describe('ワークスペースのパス', () => {
    it('先頭の絶対パスを読み、無ければ null', () => {
        expect(parseGrokWorkspacePath('linux', '{"workspacePaths":["/a","/b"]}')).toBe('/a');
        expect(parseGrokWorkspacePath('win32', '{"workspacePaths":["C:\\\\a"]}')).toBe('C:\\a');
        for (const text of ['{"workspacePaths":[]}', '{"workspacePaths":["a"]}', '{}', 'null', '{']) {
            expect(parseGrokWorkspacePath('linux', text)).toBeNull();
        }
    });

    it('一覧から一致するパスだけを除き、形が違うものは書き換えない', () => {
        const matches = (path: string) => path === '/a';
        expect(removeGrokWorkspacePaths('["/a","/b"]', matches)).toBe('["/b"]');
        expect(removeGrokWorkspacePaths('{\n  "/a": "/a",\n  "/b": "/b"\n}\n', matches)).toBe('{\n  "/b": "/b"\n}\n');
        for (const text of ['["/b"]', '{"/b":"/b"}', '"/a"', 'null', '[']) {
            expect(removeGrokWorkspacePaths(text, matches)).toBeNull();
        }
    });
});
