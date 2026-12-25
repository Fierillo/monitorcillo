import { describe, expect, it } from 'vitest';
import { hideSeries } from '../components/chart/seriesInteraction';

const sorted = (keys: Iterable<string>) => [...keys].sort();

describe('hideSeries (chainsaw Ctrl + click)', () => {
    const all = ['a', 'b', 'c'];

    it('hides one series when every series is visible, leaving the rest visible', () => {
        expect(sorted(hideSeries(new Set(), 'b', all))).toEqual(['a', 'c']);
    });

    it('removes a visible series from a partial selection', () => {
        expect(sorted(hideSeries(new Set(['a', 'b']), 'a', all))).toEqual(['b']);
    });

    it('returns to showing every series when hiding leaves all the others visible', () => {
        expect(sorted(hideSeries(new Set(['a', 'b', 'c']), 'a', all))).toEqual(['b', 'c']);
    });

    it('keeps the selection when the series is already hidden', () => {
        const highlighted = new Set(['a']);
        expect(hideSeries(highlighted, 'b', all)).toBe(highlighted);
    });

    it('keeps the last visible series instead of emptying the chart', () => {
        const highlighted = new Set(['a']);
        expect(hideSeries(highlighted, 'a', all)).toBe(highlighted);
        const single = new Set<string>();
        expect(hideSeries(single, 'a', ['a'])).toBe(single);
    });

    it('does not mutate the input selection', () => {
        const highlighted = new Set(['a', 'b']);
        hideSeries(highlighted, 'a', all);
        expect(sorted(highlighted)).toEqual(['a', 'b']);
    });
});
