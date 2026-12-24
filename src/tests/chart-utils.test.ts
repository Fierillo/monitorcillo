import { describe, expect, it, vi } from 'vitest';
import type { AreaConfig, ChartDataRow } from '@/types';
import { chartTickShapes } from './chart-tick-shapes';
import { calculateTooltipVerticalPosition, chartIndexForX, chartXForIndex, collectAxisExtentValues, createRoundTicks, paddedAxisDomain, parseActiveTooltipIndex, placeExportCrosshair, resolveLeftAxisDomain, resolveChartHoverPoint, selectMonthAlignedXTicks, selectRoundTickDivisions, targetXTickCount, withCumulativeLines, xTickEdgeSpacingPx, xTickLabelWidthPx, xTickSpacingPx } from '../components/chart/utils';

describe('collectAxisExtentValues', () => {
    it('uses positive and negative stack totals for mixed-sign columns', () => {
        expect(collectAxisExtentValues(
            [{ fecha: 'ENE 26', exportaciones: 6500, importaciones: -5800 }],
            [
                { key: 'exportaciones', name: 'Exportaciones', color: '#22C55E', type: 'bar', stackId: 'balanza' },
                { key: 'importaciones', name: 'Importaciones', color: '#EF4444', type: 'bar', stackId: 'balanza' },
            ],
        )).toEqual([6500, -5800]);
    });
});

describe('withCumulativeLines', () => {
    const areas: AreaConfig[] = [
        { key: 'total', name: 'Total', color: '#f00', type: 'line', cumulativeOf: 'stack' },
        { key: 'a_pos', name: 'A', color: '#111', type: 'bar', stackId: 'stack', legendKey: 'a' },
        { key: 'a_neg', name: 'A', color: '#111', type: 'bar', stackId: 'stack', legendKey: 'a', hideInLegend: true },
        { key: 'b_pos', name: 'B', color: '#222', type: 'bar', stackId: 'stack', legendKey: 'b' },
        { key: 'b_neg', name: 'B', color: '#222', type: 'bar', stackId: 'stack', legendKey: 'b', hideInLegend: true },
    ];
    const rows: ChartDataRow[] = [
        { iso_fecha: '2026-12-04', a_pos: 5, a_neg: null, b_pos: null, b_neg: -2 },
        { iso_fecha: '2026-12-11', a_pos: null, a_neg: -3, b_pos: 4, b_neg: null },
        { iso_fecha: '2026-12-18', a_pos: 1, a_neg: null, b_pos: null, b_neg: null },
    ];
    const totals = (highlighted: string[]) => withCumulativeLines(rows, areas, new Set(highlighted)).map(row => row.total);

    it('draws the running sum of every bar of the stack while none is picked in the legend', () => {
        expect(totals([])).toEqual([3, 4, 5]);
    });

    it('sums only the picked bars, both halves of each, and keeps adding from the first row', () => {
        expect(totals(['total', 'a'])).toEqual([5, 2, 3]);
        expect(totals(['total', 'b'])).toEqual([-2, 2, 2]);
    });

    it('sums every bar when only the line is picked', () => {
        expect(totals(['total'])).toEqual([3, 4, 5]);
    });

    it('leaves the other values of each row untouched and does not mutate the input', () => {
        const [first] = withCumulativeLines(rows, areas, new Set());

        expect(first).toMatchObject({ iso_fecha: '2026-12-04', a_pos: 5, b_neg: -2 });
        expect(rows[0]).not.toHaveProperty('total');
    });

    it('leaves a cumulative line that declares preliminaryKey undrawn on preliminary rows, without adding their bars', () => {
        const preliminaryAreas = areas.map(area => ({ ...area, preliminaryKey: 'preliminary' }));
        const preliminaryRows = rows.map((row, index) => ({ ...row, preliminary: index === 1 }));

        expect(withCumulativeLines(preliminaryRows, preliminaryAreas, new Set()).map(row => row.total)).toEqual([3, null, 4]);
        expect(withCumulativeLines(preliminaryRows, preliminaryAreas, new Set(['total', 'a'])).map(row => row.total)).toEqual([5, null, 6]);
    });

    it('subtracts the running sum of the row key a cumulative line declares in cumulativeMinusKey, and stops for good at the first row without it', () => {
        const minusAreas = [...areas, { key: 'net', name: 'Net', color: '#faa', type: 'line' as const, cumulativeOf: 'stack', cumulativeMinusKey: 'minus' }];
        const minusRows = [
            { ...rows[0], minus: 1 },
            { ...rows[1], minus: -2 },
            { ...rows[2], minus: null },
            { iso_fecha: '2026-12-25', a_pos: 2, minus: 1 },
        ];

        const result = withCumulativeLines(minusRows, minusAreas, new Set());
        expect(result.map(row => row.total)).toEqual([3, 4, 5, 7]);
        expect(result.map(row => row.net)).toEqual([2, 5, null, null]);
        expect(withCumulativeLines(minusRows, minusAreas, new Set(['total', 'a'])).map(row => row.net)).toEqual([4, 3, null, null]);
    });

    it('leaves the bars of cumulativeExcludeLegendKey out of the sum, while a legend pick of only those bars still counts as a pick', () => {
        const excludeAreas = [...areas, { key: 'net', name: 'Net', color: '#faa', type: 'line' as const, cumulativeOf: 'stack', cumulativeExcludeLegendKey: 'b' }];
        const net = (highlighted: string[]) => withCumulativeLines(rows, excludeAreas, new Set(highlighted)).map(row => row.net);

        expect(net([])).toEqual([5, 2, 3]);
        expect(net(['b'])).toEqual([0, 0, 0]);
        expect(net(['a', 'b'])).toEqual([5, 2, 3]);
    });

    it('returns the same rows when no line is cumulative', () => {
        expect(withCumulativeLines(rows, areas.slice(1), new Set(['a']))).toBe(rows);
    });
});

describe('calculateTooltipVerticalPosition', () => {
    it('moves the tooltip away from data grouped at either vertical edge', () => {
        expect(calculateTooltipVerticalPosition([0.8, 0.9], 100, 500, 120)).toBe(110);
        expect(calculateTooltipVerticalPosition([0.1, 0.3], 400, 500, 120)).toBe(220);
    });

    it('clears the farthest active series before rendering the tooltip', () => {
        expect(calculateTooltipVerticalPosition([0.7, 0.85], 20, 500, 100)).toBeCloseTo(160);
        expect(calculateTooltipVerticalPosition([0.15, 0.3], 480, 500, 100)).toBeCloseTo(240);
    });

    it('keeps native positioning for spread or centered data', () => {
        expect(calculateTooltipVerticalPosition([0.1, 0.9], 250, 500, 120)).toBeUndefined();
        expect(calculateTooltipVerticalPosition([0.45, 0.55], 250, 500, 120)).toBeUndefined();
    });
});

describe('createRoundTicks', () => {
    it('creates equally sized axes with round tick steps', () => {
        const left = createRoundTicks(31, 97, 8);
        const right = createRoundTicks(-0.8, 4.3, 8);

        expect(left).toHaveLength(9);
        expect(right).toHaveLength(9);
        expect(left).toEqual([30, 40, 50, 60, 70, 80, 90, 100, 110]);
        expect(right).toEqual([-1, 0, 1, 2, 3, 4, 5, 6, 7]);
    });

    it('covers constant and decimal ranges without irregular tick values', () => {
        expect(createRoundTicks(2.4, 2.4, 4)).toEqual([1, 2, 3, 4, 5]);
        expect(createRoundTicks(0.12, 0.34, 4)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
    });

    it('selects a shared division count that minimizes unused axis space', () => {
        const divisions = selectRoundTickDivisions([[31, 97], [-0.8, 4.3]], 8);
        const left = createRoundTicks(31, 97, divisions);
        const right = createRoundTicks(-0.8, 4.3, divisions);

        expect(divisions).toBe(7);
        expect(left).toEqual([30, 40, 50, 60, 70, 80, 90, 100]);
        expect(right).toHaveLength(left.length);
        expect(right.at(-1)).toBe(6);
    });
});

describe('resolveChartHoverPoint', () => {
    const rows = [
        { fecha: 'ENE 26', iso_fecha: '2026-01-01', valor: 1 },
        { fecha: 'FEB 26', iso_fecha: '2026-02-01', valor: 2 },
    ];

    it('parses numeric and string tooltip indexes', () => {
        expect(parseActiveTooltipIndex(1)).toBe(1);
        expect(parseActiveTooltipIndex('1')).toBe(1);
        expect(parseActiveTooltipIndex(null)).toBeNull();
        expect(parseActiveTooltipIndex('[0]')).toBeNull();
    });

    it('resolves hover points from Recharts 3 mouse state without activePayload', () => {
        expect(resolveChartHoverPoint({
            activeTooltipIndex: '1',
            activeCoordinate: { x: 120, y: 80 },
        }, rows)).toEqual({
            x: 120,
            y: 80,
            label: 'FEB 26',
            row: rows[1],
            activeIndex: 1,
        });
    });

    it('returns null when activePayload is present but the tooltip index is missing', () => {
        expect(resolveChartHoverPoint({
            activeCoordinate: { x: 120, y: 80 },
            activePayload: [{ payload: rows[0], value: 1, name: 'valor', dataKey: 'valor' }],
        }, rows)).toBeNull();
    });
});

describe('targetXTickCount', () => {
    it('packs ticks using the minimum label spacing instead of a fixed wide gap', () => {
        expect(targetXTickCount(320, 16)).toBe(7);
        expect(targetXTickCount(600, 20)).toBe(14);
        expect(targetXTickCount(900, 20)).toBe(21);
    });

    it('never proposes fewer than two ticks on a very narrow chart', () => {
        expect(targetXTickCount(40, 0)).toBe(2);
        expect(targetXTickCount(120, 80)).toBe(2);
    });

    it('fills the available width while keeping ticks evenly spaced', () => {
        const dates = Array.from({ length: 121 }, (_, index) => {
            const total = 2016 * 12 + 8 + index;
            return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`;
        });
        const ticks = selectMonthAlignedXTicks(dates, targetXTickCount(600, 20));
        const toIndex = (iso: string) => {
            const [year, month] = iso.split('-').map(Number);
            return year * 12 + month - 1;
        };

        expect(ticks).toHaveLength(11);
        const interior = ticks.slice(1, -1);
        const step = toIndex(interior[1]) - toIndex(interior[0]);
        expect(step).toBe(12);
        for (let index = 1; index < interior.length; index += 1) {
            expect(toIndex(interior[index]) - toIndex(interior[index - 1])).toBe(step);
        }
    });
});

describe('chart point geometry', () => {
    it('maps data and range selection to the full plot even with bar series', () => {
        const geometry = { count: 4, left: 50, right: 10, width: 350 };
        expect(chartXForIndex({ ...geometry, index: 0 })).toBe(geometry.left);
        expect(chartXForIndex({ ...geometry, index: geometry.count - 1 })).toBe(geometry.width - geometry.right);
        for (let index = 0; index < geometry.count; index++) {
            const x = chartXForIndex({ ...geometry, index });
            expect(chartIndexForX({ ...geometry, x })).toBe(index);
        }
    });
});

describe('selectMonthAlignedXTicks', () => {
    it('fills a short daily range with ticks on a repeating weekday and keeps both endpoints', () => {
        const dates = Array.from({ length: 28 }, (_, index) =>
            new Date(Date.UTC(2026, 4, index + 1)).toISOString().slice(0, 10));
        const ticks = selectMonthAlignedXTicks(dates, 6);
        const interior = ticks.slice(1, -1);

        expect(ticks[0]).toBe(dates[0]);
        expect(ticks.at(-1)).toBe(dates.at(-1));
        expect(ticks.length).toBeGreaterThanOrEqual(5);
        expect(new Set(interior.map(date => new Date(date).getUTCDay())).size).toBe(1);
        const indices = interior.map(date => dates.indexOf(date));
        for (let index = 1; index < indices.length; index++) {
            expect(indices[index] - indices[index - 1]).toBe(7);
        }
    });

    it('always includes the first and last observation of the visible range', () => {
        for (const dates of [monthlyRange('2017-03-01', 98), monthlyRange('2026-01-01', 3), ['Inicio', 'Medio', 'Fin']]) {
            const ticks = selectMonthAlignedXTicks(dates, 8);
            expect(ticks[0]).toBe(dates[0]);
            expect(ticks.at(-1)).toBe(dates.at(-1));
        }
    });

    it('keeps ticks separated when a daily series ends in a partial month', () => {
        const dates = Array.from({ length: 275 }, (_, index) =>
            new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10));
        const budget = 12;
        const ticks = selectMonthAlignedXTicks(dates, budget);
        const indices = ticks.map(tick => dates.indexOf(tick));

        expect(ticks.length).toBeGreaterThan(1);
        for (let index = 1; index < indices.length; index++) {
            expect(indices[index] - indices[index - 1]).toBeGreaterThanOrEqual(dates.length / budget);
        }
    });

    it('uses a regular index step for labels without ISO dates', () => {
        const labels = Array.from({ length: 25 }, (_, index) => `Periodo ${index}`);
        const ticks = selectMonthAlignedXTicks(labels, 6);
        const indices = ticks.slice(1, -1).map(tick => labels.indexOf(tick));

        expect(ticks.length).toBeGreaterThan(1);
        expect(ticks.length).toBeLessThanOrEqual(6);
        const step = indices[1] - indices[0];
        for (let index = 1; index < indices.length; index++) {
            expect(indices[index] - indices[index - 1]).toBe(step);
        }
    });

    function monthlyRange(startIso: string, months: number): string[] {
        const [year, month] = startIso.split('-').map(Number);
        return Array.from({ length: months }, (_, index) => {
            const total = year * 12 + (month - 1) + index;
            const nextYear = Math.floor(total / 12);
            const nextMonth = (total % 12) + 1;
            return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
        });
    }

    function monthStep(ticks: string[]): number {
        const toIndex = (iso: string) => {
            const [year, month] = iso.split('-').map(Number);
            return year * 12 + month - 1;
        };
        return toIndex(ticks[1]) - toIndex(ticks[0]);
    }

    it('repeats the chosen month every year', () => {
        const dates = monthlyRange('2017-06-01', 12 * 8 + 1);
        const ticks = selectMonthAlignedXTicks(dates, 9);
        const interior = ticks.slice(1, -1);
        const step = monthStep(interior);

        expect(ticks.length).toBeGreaterThanOrEqual(2);
        expect(12 % step).toBe(0);
        expect(new Set(interior.map(tick => tick.slice(5, 7))).size).toBe(1);
    });

    it('keeps a half year pattern on two fixed months when the width allows it', () => {
        const dates = monthlyRange('2017-06-01', 12 * 8 + 1);
        const ticks = selectMonthAlignedXTicks(dates, 17);
        const interior = ticks.slice(1, -1);
        const months = new Set(interior.map(tick => tick.slice(5, 7)));

        expect(ticks.length).toBeGreaterThan(12);
        expect(months.size).toBe(2);
        expect(12 % monthStep(interior)).toBe(0);
    });

    it('keeps ticks on a fixed month phase from the latest date', () => {
        const dates = monthlyRange('2020-03-01', 36);
        const ticks = selectMonthAlignedXTicks(dates, 8);
        const toIndex = (iso: string) => {
            const [year, month] = iso.split('-').map(Number);
            return year * 12 + month - 1;
        };

        expect(ticks.at(-1)).toBe('2023-02-01');
        expect(ticks.length).toBeGreaterThanOrEqual(2);
        const interior = ticks.slice(1, -1);
        const step = toIndex(interior[1]) - toIndex(interior[0]);
        expect(step).toBeGreaterThan(0);
        for (let index = 1; index < interior.length; index += 1) {
            expect(toIndex(interior[index]) - toIndex(interior[index - 1])).toBe(step);
        }
    });

    it('returns all dates when the series is shorter than the target tick count', () => {
        const dates = monthlyRange('2026-01-01', 4);
        expect(selectMonthAlignedXTicks(dates, 8)).toEqual(dates);
    });

    it('never exceeds the target tick count even for dense monthly ranges', () => {
        const dates = monthlyRange('2024-01-01', 12);
        const ticks = selectMonthAlignedXTicks(dates, 6);

        expect(ticks.length).toBeLessThanOrEqual(6);
        expect(ticks.length).toBeGreaterThanOrEqual(2);
    });

    it('skips missing months instead of drifting to another month', () => {
        const dates = monthlyRange('2020-06-01', 61).filter(date => date !== '2022-06-01');
        const ticks = selectMonthAlignedXTicks(dates, 6);

        expect(new Set(ticks.slice(1, -1).map(tick => tick.slice(5, 7))).size).toBe(1);
        expect(ticks.every(tick => dates.includes(tick))).toBe(true);
        expect(ticks).not.toContain('2022-06-01');
    });
});

describe('xTickEdgeSpacingPx', () => {
    it('reserves half of the widest label in addition to the normal spacing at each endpoint', () => {
        expect(xTickEdgeSpacingPx(10, ['ENE 26'])).toBe(xTickSpacingPx(10, ['ENE 26']) + Math.ceil(xTickLabelWidthPx(10, ['ENE 26']) / 2));
    });
});

describe('xTickLabelWidthPx', () => {
    it('measures glyphs with the chart font instead of guessing from character count', () => {
        const context = { font: '', measureText: vi.fn((label: string) => ({ width: label === 'WWW' ? 47.2 : 12.1 })) };
        vi.stubGlobal('document', { fonts: {}, body: {}, createElement: () => ({ getContext: () => context }) });
        vi.stubGlobal('getComputedStyle', () => ({ fontFamily: 'Chart Font, serif' }));
        try {
            expect(xTickLabelWidthPx(10, ['III', 'WWW'])).toBe(48);
            expect(context.font).toBe('10px Chart Font, serif');
            expect(context.measureText).toHaveBeenCalledWith('III');
            expect(context.measureText).toHaveBeenCalledWith('WWW');
        } finally {
            vi.unstubAllGlobals();
        }
    });
});

describe('xTickSpacingPx', () => {
    it('keeps one full label plus a gap between neighbouring ticks', () => {
        expect(xTickSpacingPx(10, ['ENE 26'])).toBe(Math.max(44, xTickLabelWidthPx(10, ['ENE 26']) + 8));
    });

    it('does not ask for a wider spacing than a very short label needs', () => {
        expect(xTickSpacingPx(10, ['E'])).toBe(44);
    });
});

function isoMonths(count: number): string[] {
    return Array.from({ length: count }, (_, index) => {
        const total = 2016 * 12 + index;
        return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`;
    });
}

describe('x tick density on a wide chart', () => {
    it('uses the available width instead of falling back to a coarser month step', () => {
        const shape = chartTickShapes().find(item => item.name === 'desktop wide range')!;
        const budget = targetXTickCount(shape.plotWidth, 0, xTickSpacingPx(shape.fontSize, shape.labels));
        const ticks = selectMonthAlignedXTicks(isoMonths(shape.months), budget);

        expect(ticks.length).toBeGreaterThanOrEqual(Math.floor(budget * 0.85));
    });

    it('keeps every tick on a month of the series', () => {
        const shape = chartTickShapes().find(item => item.name === 'desktop wide range')!;
        const months = isoMonths(shape.months);
        const budget = targetXTickCount(shape.plotWidth, 0, xTickSpacingPx(shape.fontSize, shape.labels));

        expect(selectMonthAlignedXTicks(months, budget).every(tick => months.includes(tick))).toBe(true);
    });

    it('keeps the pattern on fixed months instead of drifting through the year', () => {
        const shape = chartTickShapes().find(item => item.name === 'desktop wide range')!;
        const budget = targetXTickCount(shape.plotWidth, 0, xTickSpacingPx(shape.fontSize, shape.labels));
        const ticks = selectMonthAlignedXTicks(isoMonths(shape.months), budget);
        const step = (() => {
            const toIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
            return toIndex(ticks[1]) - toIndex(ticks[0]);
        })();

        expect(ticks.length).toBeGreaterThan(12);
        expect(12 % step).toBe(0);
        expect(new Set(ticks.map(tick => tick.slice(5, 7))).size).toBe(12 / step);
    });
});

describe('placeExportCrosshair', () => {
    const rows = [{ fecha: 'MES 0' }, { fecha: 'MES 1' }, { fecha: 'MES 2' }];
    const exportSize = { width: 1000, height: 780 };
    const plot = { left: 60, right: 40 };
    const pinned = { x: 160, y: 100, locked: true, label: 'MES 1', chartHeight: 360, tooltipPosition: { x: 5, y: 50 } };

    it('re-places a pinned crosshair on its data point and relative height of the export chart', () => {
        expect(placeExportCrosshair(pinned, rows, exportSize, plot)).toEqual({
            x: 60 + (1000 - 60 - 40) / 2,
            y: 100 * 780 / 360,
            locked: true,
            label: 'MES 1',
            chartHeight: 780,
        });
    });

    it('never exports a crosshair that is not pinned', () => {
        expect(placeExportCrosshair({ ...pinned, locked: false }, rows, exportSize, plot)).toBeNull();
        expect(placeExportCrosshair(null, rows, exportSize, plot)).toBeNull();
    });

    it('drops a pinned crosshair whose data point is not in the exported rows', () => {
        expect(placeExportCrosshair({ ...pinned, label: 'OTRO' }, rows, exportSize, plot)).toBeNull();
        expect(placeExportCrosshair({ ...pinned, label: undefined }, rows, exportSize, plot)).toBeNull();
    });

    it('keeps the height when the pinned crosshair did not record its chart height', () => {
        expect(placeExportCrosshair({ ...pinned, chartHeight: undefined }, rows, exportSize, plot)?.y).toBe(100);
    });
});

describe('paddedAxisDomain', () => {
    it('falls back to a fixed domain without values', () => {
        expect(paddedAxisDomain('auto', [])).toEqual([0, 10]);
    });

    it('anchors at zero with 5% headroom by default, and follows negatives down', () => {
        expect(paddedAxisDomain(undefined, [10, 110])).toEqual([0, 115]);
        expect(paddedAxisDomain('auto', [-20, 80])).toEqual([-25, 85]);
    });

    it('pads both ends by 10% in auto-pad, and keeps a flat series visible', () => {
        expect(paddedAxisDomain('auto-pad', [10, 110])).toEqual([0, 120]);
        expect(paddedAxisDomain('auto-pad', [50, 50])).toEqual([45, 55]);
    });
});

describe('resolveLeftAxisDomain', () => {
    const rows = [{ fecha: 'A', a: 10, b: 500 }, { fecha: 'B', a: 110, b: 500 }];
    const areas: AreaConfig[] = [
        { key: 'a', name: 'A', color: '#111', type: 'line' },
        { key: 'b', name: 'B', color: '#222', type: 'line' },
    ];

    it('returns a fixed domain as given, by reference', () => {
        const fixed: [number, number] = [0, 7];
        expect(resolveLeftAxisDomain(fixed, rows, areas, new Set(), [])).toBe(fixed);
    });

    it('spans the visible rows of every series plus the reference lines', () => {
        expect(resolveLeftAxisDomain('auto', rows, areas, new Set(), [{ value: 800 }])).toEqual([0, 800 + 790 * 0.05]);
    });

    it('rescales to the highlighted series only', () => {
        expect(resolveLeftAxisDomain('auto', rows, areas, new Set(['a']), [])).toEqual([0, 110 + 100 * 0.05]);
    });
});
