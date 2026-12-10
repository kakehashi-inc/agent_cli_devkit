import path from 'path';
import { describe, expect, it } from 'vitest';
import { buildDiscovery, normalizeRootInputs } from './discovery';
import { buildDiscoveryScript, parseDiscoveryOutput, shellPathWord } from './WslGitExecutor';

describe('buildDiscovery', () => {
    it('sorts repositories, sets paths relative to the input and drops repositories found under an earlier root', () => {
        const discovery = buildDiscovery(
            [
                {
                    input: '~/src',
                    resolved: '/home/me/src',
                    repos: ['/home/me/src/b', '/home/me/src', '/home/me/src/a'],
                },
                { input: '/missing', resolved: null, repos: [] },
                { input: '/home/me/src/a', resolved: '/home/me/src/a', repos: ['/home/me/src/a'] },
            ],
            [],
            path.posix
        );
        expect(discovery.repos.map(repo => [repo.root, repo.relative])).toEqual([
            ['~/src', 'src'],
            ['~/src', 'a'],
            ['~/src', 'b'],
        ]);
        expect(discovery.roots.map(root => root.repoCount)).toEqual([3, 0, 0]);
    });
});

describe('normalizeRootInputs', () => {
    it('trims and removes empty and duplicate inputs', () => {
        expect(normalizeRootInputs([' /a ', '', '/b', '/a'])).toEqual(['/a', '/b']);
    });
});

describe('WSL discovery script', () => {
    it('expands a leading ~ and quotes other paths', () => {
        expect(shellPathWord('~')).toBe('"$HOME"');
        expect(shellPathWord('~/src')).toBe(`"$HOME"/'src'`);
        expect(shellPathWord("/it's")).toBe(`'/it'\\''s'`);
        expect(buildDiscoveryScript(['~/src'])).toContain(`cd -- "$HOME"/'src'`);
    });

    it('parses the script output per root', () => {
        const output = [
            'S0\t/home/me/src',
            'R/home/me/src/a',
            'R/home/me/src/b',
            'M1',
            'S2\t/opt/x',
            'R/opt/x',
            '',
        ].join('\0');
        expect(parseDiscoveryOutput(output, ['~/src', '/missing', '/opt/x'])).toEqual([
            { input: '~/src', resolved: '/home/me/src', repos: ['/home/me/src/a', '/home/me/src/b'] },
            { input: '/missing', resolved: null, repos: [] },
            { input: '/opt/x', resolved: '/opt/x', repos: ['/opt/x'] },
        ]);
    });
});
