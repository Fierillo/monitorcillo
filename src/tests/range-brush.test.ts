import { describe, expect, it } from 'vitest';
import { chartIndexForX } from '../components/chart/utils';
import {
    brushKeyTarget,
    brushSeriesValues,
    brushSparklinePoints,
    moveBrushEnd,
    moveBrushStart,
    moveNearestBrushEdge,
    panBrushRange,
} from '../components/chart/range-brush';

const maxIndex = 99;

describe('range brush index mapping', () => {
    it('maps the track ends to the first and last index', () => {
        expect(chartIndexForX({ x: 0, count: maxIndex + 1, left: 0, right: 0, width: 100 })).toBe(0);
        expect(chartIndexForX({ x: 100, count: maxIndex + 1, left: 0, right: 0, width: 100 })).toBe(maxIndex);
    });

    it('rounds a fraction to the nearest index', () => {
        expect(chartIndexForX({ x: 50, count: maxIndex + 1, left: 0, right: 0, width: 100 })).toBe(50);
        expect(chartIndexForX({ x: 33.3, count: 3 + 1, left: 0, right: 0, width: 100 })).toBe(1);
    });

    it('clamps fractions outside the track', () => {
        expect(chartIndexForX({ x: -40, count: maxIndex + 1, left: 0, right: 0, width: 100 })).toBe(0);
        expect(chartIndexForX({ x: 170, count: maxIndex + 1, left: 0, right: 0, width: 100 })).toBe(maxIndex);
    });
});

describe('range brush handles', () => {
    it('moves the start handle without touching the end', () => {
        expect(moveBrushStart([20, 60], 35, maxIndex)).toEqual([35, 60]);
    });

    it('keeps the start handle at least one step before the end', () => {
        expect(moveBrushStart([20, 60], 60, maxIndex)).toEqual([59, 60]);
        expect(moveBrushStart([20, 60], 90, maxIndex)).toEqual([59, 60]);
    });

    it('keeps the start handle inside the series', () => {
        expect(moveBrushStart([20, 60], -5, maxIndex)).toEqual([0, 60]);
    });

    it('moves the end handle without touching the start', () => {
        expect(moveBrushEnd([20, 60], 45, maxIndex)).toEqual([20, 45]);
    });

    it('keeps the end handle at least one step after the start', () => {
        expect(moveBrushEnd([20, 60], 20, maxIndex)).toEqual([20, 21]);
        expect(moveBrushEnd([20, 60], 3, maxIndex)).toEqual([20, 21]);
    });

    it('keeps the end handle inside the series', () => {
        expect(moveBrushEnd([20, 60], 140, maxIndex)).toEqual([20, maxIndex]);
    });
});

describe('range brush window panning', () => {
    it('shifts both ends by the same amount', () => {
        expect(panBrushRange([20, 60], 10, maxIndex)).toEqual([30, 70]);
        expect(panBrushRange([20, 60], -15, maxIndex)).toEqual([5, 45]);
    });

    it('stops at the start of the series keeping the width', () => {
        expect(panBrushRange([20, 60], -50, maxIndex)).toEqual([0, 40]);
    });

    it('stops at the end of the series keeping the width', () => {
        expect(panBrushRange([20, 60], 80, maxIndex)).toEqual([59, 99]);
    });

    it('does not move a window that already spans the whole series', () => {
        expect(panBrushRange([0, maxIndex], 12, maxIndex)).toEqual([0, maxIndex]);
    });
});

describe('range brush track click', () => {
    it('moves the nearest edge to a click outside the window', () => {
        expect(moveNearestBrushEdge([20, 60], 10, maxIndex)).toEqual([10, 60]);
        expect(moveNearestBrushEdge([20, 60], 75, maxIndex)).toEqual([20, 75]);
    });

    it('leaves the window alone when the click lands inside it', () => {
        expect(moveNearestBrushEdge([20, 60], 40, maxIndex)).toEqual([20, 60]);
    });
});

describe('range brush keyboard', () => {
    it('moves the focused handle one step with the arrow keys', () => {
        expect(brushKeyTarget([20, 60], 'start', 'ArrowLeft', maxIndex)).toBe(19);
        expect(brushKeyTarget([20, 60], 'start', 'ArrowRight', maxIndex)).toBe(21);
        expect(brushKeyTarget([20, 60], 'end', 'ArrowLeft', maxIndex)).toBe(59);
        expect(brushKeyTarget([20, 60], 'end', 'ArrowRight', maxIndex)).toBe(61);
    });

    it('sends the focused handle to its outer limit with Home and End', () => {
        expect(brushKeyTarget([20, 60], 'start', 'Home', maxIndex)).toBe(0);
        expect(brushKeyTarget([20, 60], 'start', 'End', maxIndex)).toBe(59);
        expect(brushKeyTarget([20, 60], 'end', 'Home', maxIndex)).toBe(21);
        expect(brushKeyTarget([20, 60], 'end', 'End', maxIndex)).toBe(maxIndex);
    });

    it('ignores keys that do not move a handle', () => {
        expect(brushKeyTarget([20, 60], 'start', 'Enter', maxIndex)).toBeNull();
        expect(brushKeyTarget([20, 60], 'end', 'ArrowUp', maxIndex)).toBeNull();
    });
});

describe('range brush sparkline', () => {
    const rows = [
        { fecha: 'a', barras: 2, otra: 3, linea: 50 },
        { fecha: 'b', barras: 4, otra: null, linea: 40 },
        { fecha: 'c', linea: 30 },
    ];

    it('sums the drawn bars of each row', () => {
        const areas = [
            { key: 'barras', name: 'Barras', color: '#fff', type: 'bar' as const },
            { key: 'otra', name: 'Otra', color: '#fff', type: 'bar' as const },
            { key: 'linea', name: 'Linea', color: '#fff', type: 'line' as const },
        ];
        expect(brushSeriesValues(rows, areas, new Set())).toEqual([5, 4, null]);
    });

    it('uses the drawn lines when the chart has no bars', () => {
        const areas = [{ key: 'linea', name: 'Linea', color: '#fff', type: 'line' as const }];
        expect(brushSeriesValues(rows, areas, new Set())).toEqual([50, 40, 30]);
    });

    it('follows the legend selection', () => {
        const areas = [
            { key: 'barras', name: 'Barras', color: '#fff', type: 'bar' as const },
            { key: 'otra', name: 'Otra', color: '#fff', type: 'bar' as const },
        ];
        expect(brushSeriesValues(rows, areas, new Set(['otra']))).toEqual([3, null, null]);
    });

    it('spreads the points across the full width and height', () => {
        expect(brushSparklinePoints([0, 5, 10])).toEqual([{ x: 0, y: 100 }, { x: 50, y: 50 }, { x: 100, y: 0 }]);
    });

    it('keeps gaps where a row has no value', () => {
        expect(brushSparklinePoints([0, null, 10])).toEqual([{ x: 0, y: 100 }, null, { x: 100, y: 0 }]);
    });

    it('draws a flat series along the middle', () => {
        expect(brushSparklinePoints([7, 7])).toEqual([{ x: 0, y: 50 }, { x: 100, y: 50 }]);
    });

    it('returns no points without values', () => {
        expect(brushSparklinePoints([null, null])).toEqual([null, null]);
        expect(brushSparklinePoints([])).toEqual([]);
    });
});
