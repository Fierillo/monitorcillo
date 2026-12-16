import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { describe, expect, it } from 'vitest';
import { SEMANTIC_COLORS, UI_COLORS } from '@/lib/theme/colors';

const SRC = join(process.cwd(), 'src');
const COLORS_MODULE = 'lib/theme/colors.ts';
const HEX_LITERAL = /#[0-9a-fA-F]{3,8}\b/g;

function sourceFiles(dir = SRC): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === 'tests' ? [] : sourceFiles(path);
        return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
    });
}

const kebab = (name: string) => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

function themeTokens(): Record<string, string> {
    const css = readFileSync(join(SRC, 'app/globals.css'), 'utf8');
    const theme = /@theme\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    return Object.fromEntries([...theme.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)].map(([, name, hex]) => [name, hex.toUpperCase()]));
}

describe('theme colors', () => {
    it('keeps every hex color literal in the colors module', () => {
        const offenders = sourceFiles()
            .map(path => relative(SRC, path))
            .filter(path => path !== COLORS_MODULE)
            .flatMap(path => (readFileSync(join(SRC, path), 'utf8').match(HEX_LITERAL) ?? []).map(hex => `${path}: ${hex}`));
        expect(offenders).toEqual([]);
    });

    it('defines the same UI and semantic tokens in @theme and in the colors module', () => {
        const expected = Object.fromEntries(
            Object.entries({ ...UI_COLORS, ...SEMANTIC_COLORS }).map(([name, hex]) => [kebab(name), hex.toUpperCase()]),
        );
        expect(themeTokens()).toEqual(expected);
    });

    it('uses theme variables instead of hex literals outside @theme in globals.css', () => {
        const css = readFileSync(join(SRC, 'app/globals.css'), 'utf8').replace(/@theme\s*\{[^}]*\}/, '');
        expect(css.match(HEX_LITERAL) ?? []).toEqual([]);
    });
});
