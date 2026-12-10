import { describe, expect, it } from 'vitest';
import { githubHttpsUrl, isValidGithubRepoPath, isValidRemoteUrl, replaceRemoteUrl } from './remoteUrl';

describe('isValidRemoteUrl', () => {
    it('accepts http(s) and user@host:path forms', () => {
        expect(isValidRemoteUrl('https://github.com/org/repo.git')).toBe(true);
        expect(isValidRemoteUrl('http://example.com/repo')).toBe(true);
        expect(isValidRemoteUrl('git@github.com:org/repo.git')).toBe(true);
        expect(isValidRemoteUrl('ssh://git@example.com:2222/org/repo.git')).toBe(true);
        expect(isValidRemoteUrl('git://example.com/repo.git')).toBe(true);
    });

    it('rejects other forms', () => {
        expect(isValidRemoteUrl('')).toBe(false);
        expect(isValidRemoteUrl(' https://github.com/org/repo')).toBe(false);
        expect(isValidRemoteUrl('https://')).toBe(false);
        expect(isValidRemoteUrl('ftp://example.com/repo')).toBe(false);
        expect(isValidRemoteUrl('github.com:org/repo')).toBe(false);
        expect(isValidRemoteUrl('git@github.com:')).toBe(false);
        expect(isValidRemoteUrl('git@github.com org/repo')).toBe(false);
        expect(isValidRemoteUrl('ssh://git@/repo')).toBe(false);
        expect(isValidRemoteUrl('file:///srv/repo.git')).toBe(false);
        // git のオプションとして解釈される値
        expect(isValidRemoteUrl('--upload-pack=x@y:z')).toBe(false);
    });
});

describe('replaceRemoteUrl', () => {
    const rule = { from: 'old-org', to: 'new-org', addSuffix: '', removeSuffix: '' };

    it('replaces every occurrence', () => {
        expect(replaceRemoteUrl('https://github.com/old-org/old-org-tools', rule)).toBe(
            'https://github.com/new-org/new-org-tools'
        );
    });

    it('returns null when nothing matches or nothing changes', () => {
        expect(replaceRemoteUrl('https://github.com/other/repo', rule)).toBeNull();
        expect(replaceRemoteUrl('https://github.com/old-org/repo', { ...rule, to: 'old-org' })).toBeNull();
        expect(replaceRemoteUrl('https://github.com/old-org/repo', { ...rule, from: '' })).toBeNull();
    });

    it('appends a suffix', () => {
        expect(replaceRemoteUrl('https://github.com/old-org/repo', { ...rule, addSuffix: '.git' })).toBe(
            'https://github.com/new-org/repo.git'
        );
    });

    it('removes a suffix as a whole string, not as a set of characters', () => {
        const remove = { ...rule, removeSuffix: '.git' };
        expect(replaceRemoteUrl('https://github.com/old-org/repo.git', remove)).toBe('https://github.com/new-org/repo');
        // rstrip('.git') would also strip the trailing "it" of "toolkit"
        expect(replaceRemoteUrl('https://github.com/old-org/toolkit', remove)).toBe(
            'https://github.com/new-org/toolkit'
        );
    });
});

describe('GitHub repository paths', () => {
    it('validates owner/name and builds the URL', () => {
        expect(isValidGithubRepoPath('org/repo.name_1')).toBe(true);
        expect(isValidGithubRepoPath('repo')).toBe(false);
        expect(isValidGithubRepoPath('org/re po')).toBe(false);
        expect(githubHttpsUrl('org/repo')).toBe('https://github.com/org/repo');
    });
});
