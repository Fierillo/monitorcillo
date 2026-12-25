import { describe, expect, it } from 'vitest';
import { columnIndexAt, expandedColumnWidths, fitColumnWidths } from '@/components/IndicatorsTable';

describe('IndicatorsTable column expansion widths', () => {
    const resting = [300, 150, 120, 120, 200, 110];

    it('finds the column under a horizontal offset from the resting widths, whatever the current widths are', () => {
        expect(columnIndexAt(0, resting)).toBe(0);
        expect(columnIndexAt(299, resting)).toBe(0);
        expect(columnIndexAt(300, resting)).toBe(1);
        expect(columnIndexAt(999, resting)).toBe(5);
        expect(columnIndexAt(1000, resting)).toBe(5);
        expect(columnIndexAt(-1, resting)).toBeNull();
        expect(columnIndexAt(1001, resting)).toBeNull();
    });

    it('grows the hovered column to the width its content needs and takes the rest from the others in proportion', () => {
        const needed = [300, 250, 120, 120, 200, 110];
        const widths = expandedColumnWidths(resting, needed, 1);
        expect(widths[1]).toBe(250);
        expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1000);
        // The other columns give up 100px in proportion to 300, 120, 120, 200 and 110.
        expect(widths[0]).toBeCloseTo(300 - 100 * 300 / 850);
        expect(widths[5]).toBeCloseTo(110 - 100 * 110 / 850);
    });

    it('keeps the resting widths when the hovered column already shows all its content', () => {
        expect(expandedColumnWidths(resting, [...resting], 3)).toEqual(resting);
    });

    it('never grows the hovered column beyond the table, so the table does not need horizontal scrolling', () => {
        const widths = expandedColumnWidths(resting, [300, 150, 120, 120, 5000, 110], 4);
        expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1000);
        expect(widths[4]).toBeLessThan(1000);
        expect(widths.filter((_, index) => index !== 4).every(width => width > 0)).toBe(true);
    });
});

describe('IndicatorsTable fitting into its container', () => {
    it('shrinks the natural column widths in proportion when the table is wider than its container', () => {
        const fitted = fitColumnWidths([350, 250, 160, 140, 270, 254], 1200);
        expect(fitted.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1200);
        expect(fitted[0] / fitted[1]).toBeCloseTo(350 / 250);
        expect(fitted[5]).toBeCloseTo(254 * 1200 / 1424);
    });

    it('keeps the natural widths when the table already fits its container', () => {
        expect(fitColumnWidths([350, 250, 160, 140, 270, 254], 1800)).toEqual([350, 250, 160, 140, 270, 254]);
    });
});
