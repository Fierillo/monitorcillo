import { describe, expect, it } from 'vitest';
import { brushRangeChangedExternally } from '../components/chart/range-brush';
import { clampChartRange } from '../components/chart/useCompositeChartData';
import { moveBrushStart } from '../components/chart/range-brush';

describe('stored chart range clamp', () => {
    it('shows the whole series when nothing is stored', () => {
        expect(clampChartRange(undefined, 11)).toEqual([0, 11]);
    });

    it('keeps a stored range that already spans at least one step', () => {
        expect(clampChartRange([2, 9], 11)).toEqual([2, 9]);
    });

    it('widens a stored range whose ends coincide to one step', () => {
        expect(clampChartRange([0, 0], 11)).toEqual([0, 1]);
        expect(clampChartRange([4, 2], 11)).toEqual([4, 5]);
        expect(clampChartRange([11, 11], 11)).toEqual([10, 11]);
    });

    it('keeps a single-point series as it is', () => {
        expect(clampChartRange([0, 0], 0)).toEqual([0, 0]);
    });
});

describe('brush start handle on a degenerate range', () => {
    it('never returns a negative start', () => {
        expect(moveBrushStart([0, 0], 0, 11)[0]).toBeGreaterThanOrEqual(0);
        expect(moveBrushStart([0, 0], 5, 0)[0]).toBeGreaterThanOrEqual(0);
    });
});

describe('brush external range changes', () => {
    it('treats a view change as external even when the stored range is the same', () => {
        expect(brushRangeChangedExternally({ viewKey: 'emision', range: [2, 9] }, { viewKey: 'deuda', range: [2, 9] })).toBe(true);
    });

    it('treats a different range in the same view as external', () => {
        expect(brushRangeChangedExternally({ viewKey: 'emision', range: [2, 9] }, { viewKey: 'emision', range: [0, 9] })).toBe(true);
    });

    it('recognises the echo of the brush own commit in the same view', () => {
        expect(brushRangeChangedExternally({ viewKey: 'emision', range: [2, 9] }, { viewKey: 'emision', range: [2, 9] })).toBe(false);
    });
});
