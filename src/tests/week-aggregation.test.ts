import { describe, expect, it } from 'vitest';
import { aggregateByWeek, isoRangeLabel } from '../lib/normalize/dates';
import type { ChartDataRow } from '@/types';

function day(iso: string, values: Partial<ChartDataRow>): ChartDataRow {
    return { fecha: iso, iso_fecha: iso, ...values };
}

describe('isoRangeLabel', () => {
    it('writes the days and months of the range, the month once when both ends share it', () => {
        expect(isoRangeLabel('2026-12-07', '2026-12-11')).toBe('7–11 DIC');
        expect(isoRangeLabel('2026-11-30', '2026-12-04')).toBe('30 NOV–4 DIC');
        expect(isoRangeLabel('2026-12-28', '2027-01-02')).toBe('28 DIC–2 ENE');
    });

    it('is a single day when the range is one day', () => {
        expect(isoRangeLabel('2026-12-07', '2026-12-07')).toBe('7 DIC');
    });
});

describe('aggregateByWeek', () => {
    const sum = ['flow'];
    const last = ['level'];

    it('sums the flow keys of each Monday-to-Sunday week, Sunday included, and takes the level of its last day, labelled with its range', () => {
        const rows = [
            day('2026-12-03', { flow: 5, level: 5 }),
            day('2026-12-04', { flow: -2, level: 3 }),
            day('2026-12-06', { flow: 1, level: 4 }),
            day('2026-12-07', { flow: 10, level: 13 }),
            day('2026-12-09', { flow: 1, level: 14 }),
        ];

        expect(aggregateByWeek(rows, { sum, last })).toEqual([
            { fecha: '30 NOV–6 DIC', iso_fecha: '2026-12-06', flow: 4, level: 4 },
            { fecha: '7–9 DIC', iso_fecha: '2026-12-09', flow: 11, level: 14 },
        ]);
    });

    it('conserves the total of the days', () => {
        const rows = [1, 2, 3, 4, 5, 8, 9, 15].map(n => day(`2026-12-${String(n).padStart(2, '0')}`, { flow: n * 1.5, level: 0 }));

        const total = (items: ChartDataRow[]) => items.reduce((acc, item) => acc + Number(item.flow), 0);

        expect(total(aggregateByWeek(rows, { sum, last }))).toBeCloseTo(total(rows));
    });

    it('skips nulls: a sum with no value is null and a level keeps the last value that exists', () => {
        const rows = [
            day('2026-12-07', { flow: null, level: 7 }),
            day('2026-12-08', { flow: null, level: null }),
            day('2026-12-14', { flow: 4, level: null }),
            day('2026-12-15', { flow: null, level: null }),
        ];

        expect(aggregateByWeek(rows, { sum, last })).toMatchObject([
            { iso_fecha: '2026-12-08', flow: null, level: 7 },
            { iso_fecha: '2026-12-15', flow: 4, level: null },
        ]);
    });

    it('ignores rows without a valid date instead of failing', () => {
        const rows = [day('', { flow: 1, level: 1 }), day('2026-12-07', { flow: 2, level: 2 })];

        expect(aggregateByWeek(rows, { sum, last })).toMatchObject([{ iso_fecha: '2026-12-07', flow: 2 }]);
    });

    it('is empty for no rows', () => {
        expect(aggregateByWeek([], { sum, last })).toEqual([]);
    });
});
