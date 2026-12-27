import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    APP_VERSION,
    CHANGELOG_STORAGE_KEY,
    CHANGELOG_VERSION,
    markChangelogSeen,
    shouldShowChangelog,
} from '@/lib/version';

function memory(initial: Record<string, string> = {}) {
    const data = { ...initial };
    return {
        data,
        getItem: (key: string) => (key in data ? data[key] : null),
        setItem: (key: string, value: string) => { data[key] = value; },
    };
}

const blocked = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
};

describe('changelog seen state', () => {
    it('shows the changelog until the current changelog version is marked as seen', () => {
        const storage = memory();
        expect(shouldShowChangelog(storage)).toBe(true);
        markChangelogSeen(storage);
        expect(storage.data[CHANGELOG_STORAGE_KEY]).toBe(CHANGELOG_VERSION);
        expect(shouldShowChangelog(storage)).toBe(false);
    });

    it('shows it again only when the changelog version changes', () => {
        const storage = memory({ [CHANGELOG_STORAGE_KEY]: '0.1.0' });
        expect(shouldShowChangelog(storage)).toBe(true);
        markChangelogSeen(storage);
        expect(storage.data[CHANGELOG_STORAGE_KEY]).toBe(CHANGELOG_VERSION);
        expect(shouldShowChangelog(storage)).toBe(false);
    });

    it('never auto-opens when storage is missing or blocked', () => {
        expect(shouldShowChangelog(null)).toBe(false);
        expect(shouldShowChangelog(undefined)).toBe(false);
        expect(shouldShowChangelog(blocked)).toBe(false);
    });

    it('ignores a missing or blocked storage when marking as seen', () => {
        expect(() => markChangelogSeen(blocked)).not.toThrow();
        expect(() => markChangelogSeen(null)).not.toThrow();
        expect(() => markChangelogSeen(undefined)).not.toThrow();
    });
});

describe('version numbers', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

    it('keeps APP_VERSION equal to package.json', () => {
        expect(APP_VERSION).toBe(pkg.version);
        expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    });

    it('keys the changelog by the major.minor.0 of APP_VERSION', () => {
        const [major, minor] = APP_VERSION.split('.');
        expect(CHANGELOG_VERSION).toBe(`${major}.${minor}.0`);
    });
});
