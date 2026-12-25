import { describe, expect, it } from 'vitest';
import type { AreaConfig, ChartDataRow } from '@/types';
import { axisTickRange, formatValueByType, selectRoundTickDivisions, ticksForRange, type AxisRangeInput } from '../components/chart/utils';

const emisionAreas: AreaConfig[] = [
    { key: 'ACUMULADO', name: 'TOTAL', color: '#f00', type: 'line', cumulativeOf: 'stack' },
    { key: 'TC', name: 'TC oficial', color: '#0f0', type: 'line', yAxisId: 'right', valueFormat: 'index' },
    { key: 'BCRA_POS', name: 'BCRA', color: '#fc0', type: 'bar', stackId: 'stack', legendKey: 'bcra' },
    { key: 'Licitaciones_POS', name: 'Licitaciones', color: '#00f', type: 'bar', stackId: 'stack', legendKey: 'licitaciones' },
    { key: 'Encajes_POS', name: 'Encajes', color: '#999', type: 'bar', stackId: 'stack', legendKey: 'encajes' },
];

const emisionRows: ChartDataRow[] = [
    { fecha: 'ENE 26', ACUMULADO: 1000, BCRA_POS: 1000, Licitaciones_POS: 0, Encajes_POS: 0, TC: 1050 },
    { fecha: 'FEB 26', ACUMULADO: 2500, BCRA_POS: 1500, Licitaciones_POS: 0, Encajes_POS: 0, TC: 1200 },
    { fecha: 'MAR 26', ACUMULADO: 1800, BCRA_POS: -700, Licitaciones_POS: 0, Encajes_POS: 0, TC: 1410 },
];

function input(highlighted: string[], visibleData = emisionRows, areas = emisionAreas): AxisRangeInput {
    return {
        visibleData,
        areas,
        highlightedAreas: new Set(highlighted),
        referenceLines: [],
        leftAxisDomain: 'auto',
        secondaryYAxis: { label: 'TC oficial', includeZero: false },
    };
}

/** Same pairing the chart does: both axes share a division count, and Emisión formats values in millions. */
function axisTicks(props: AxisRangeInput, axisId: 'left' | 'right'): number[] {
    const leftRange = axisTickRange(props, 'left', true);
    const rightRange = axisTickRange(props, 'right', props.secondaryYAxis?.includeZero ?? true);
    const divisions = selectRoundTickDivisions([[leftRange.min, leftRange.max], [rightRange.min, rightRange.max]], 12);
    return ticksForRange(axisId === 'left' ? leftRange : rightRange, 'millions', divisions);
}

const labels = (ticks: number[]) => ticks.map(tick => formatValueByType(tick, undefined));

describe('right axis ticks', () => {
    it('keeps the TC scale when the legend leaves only bars selected', () => {
        const all = axisTicks(input([]), 'right');
        const barsOnly = axisTicks(input(['bcra', 'licitaciones', 'encajes']), 'right');
        expect(Math.min(...all)).toBeGreaterThan(500);
        // Selecting bars rescales the left axis, and both axes share a tick division count, so the right ticks may shift a step.
        expect(Math.min(...barsOnly)).toBeGreaterThan(500);
        expect(new Set(labels(barsOnly)).size).toBe(barsOnly.length);
        expect(all.length).toBeGreaterThan(1);
    });

    it('keeps the TC scale when a single bar is selected', () => {
        expect(Math.min(...axisTicks(input(['encajes']), 'right'))).toBeGreaterThan(500);
    });

    it('reports no values for the right axis when TC is null across the visible range', () => {
        const rows = emisionRows.map(row => ({ ...row, TC: null }));
        expect(axisTickRange(input([], rows), 'right', false).hasValues).toBe(false);
        expect(axisTickRange(input(['bcra'], rows), 'right', false).hasValues).toBe(false);
        expect(axisTickRange(input([]), 'right', false).hasValues).toBe(true);
    });

    it('keeps the left scale when the legend leaves only TC selected', () => {
        expect(axisTicks(input(['TC']), 'left')).toEqual(axisTicks(input([]), 'left'));
    });

    it('still rescales the left axis to the selected bars', () => {
        const selected = axisTicks(input(['encajes']), 'left');
        expect(Math.max(...selected)).toBeLessThan(Math.max(...axisTicks(input([]), 'left')));
    });
});
