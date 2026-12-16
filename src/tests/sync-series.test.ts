import { describe, expect, it } from 'vitest';
import { seriesValueMap, valueAtOrBefore } from '@/lib/sync/series';

describe('seriesValueMap', () => {
    const rows: Array<[string, ...Array<number | string | null>]> = [
        ['2026-02-01', 2, null],
        ['2026-01-01', 1, 10],
        ['2026-03-01', null, 30],
    ];

    it('maps each fecha to the value of the first column by default, sorted and without missing values', () => {
        expect([...seriesValueMap(rows)]).toEqual([['2026-01-01', 1], ['2026-02-01', 2]]);
    });

    it('reads any other value column of a multi-series response', () => {
        expect([...seriesValueMap(rows, 2)]).toEqual([['2026-01-01', 10], ['2026-03-01', 30]]);
    });

    it('keeps an empty cell as 0, as it always did (validated datos.gob rows never carry one)', () => {
        expect([...seriesValueMap([['2026-01-01', '']])]).toEqual([['2026-01-01', 0]]);
    });
});

describe('valueAtOrBefore', () => {
    it('returns the value of the latest fecha on or before the given one, of any value type', () => {
        const values = new Map([['2026-03-01', [3]], ['2026-01-01', [1]]]);
        expect(valueAtOrBefore(values, '2026-02-15')).toEqual([1]);
        expect(valueAtOrBefore(values, '2026-03-01')).toEqual([3]);
        expect(valueAtOrBefore(values, '2025-12-31')).toBeNull();
    });
});
