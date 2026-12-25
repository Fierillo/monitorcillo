import { describe, expect, it } from 'vitest';
import type { AreaConfig, ChartDataRow, ChartReferenceLine } from '@/types';
import { axisTickRange, resolveLeftAxisDomain, type AxisRangeInput } from '../components/chart/utils';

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

/** The chart receives the left domain already resolved by resolveLeftAxisDomain, as useCompositeChartData does. */
function input(highlighted: string[], { visibleData = emisionRows, referenceLines = [] as ChartReferenceLine[], configured = 'auto' as 'auto' | [number, number] } = {}): AxisRangeInput {
    const highlightedAreas = new Set(highlighted);
    return {
        visibleData,
        areas: emisionAreas,
        highlightedAreas,
        referenceLines,
        leftAxisDomain: resolveLeftAxisDomain(configured, visibleData, emisionAreas, highlightedAreas, referenceLines),
        secondaryYAxis: { label: 'TC oficial', includeZero: false },
    };
}

const hasValues = (props: AxisRangeInput, axisId: 'left' | 'right') => axisTickRange(props, axisId, axisId === 'left').hasValues;

describe('axis visibility with the legend selection', () => {
    it('shows both axes when nothing is selected', () => {
        expect(hasValues(input([]), 'left')).toBe(true);
        expect(hasValues(input([]), 'right')).toBe(true);
    });

    it('reports no right axis values when the legend leaves only bars selected', () => {
        expect(hasValues(input(['bcra', 'licitaciones', 'encajes']), 'right')).toBe(false);
        expect(hasValues(input(['encajes']), 'right')).toBe(false);
        expect(hasValues(input(['bcra']), 'left')).toBe(true);
    });

    it('reports no left axis values when the legend leaves only TC selected', () => {
        expect(hasValues(input(['TC']), 'left')).toBe(false);
        expect(hasValues(input(['TC']), 'right')).toBe(true);
    });

    it('does not keep the left axis alive with reference lines or a resolved domain alone', () => {
        expect(hasValues(input(['TC'], { referenceLines: [{ value: 0 }] }), 'left')).toBe(false);
        expect(hasValues(input(['TC'], { configured: [0, 5000] }), 'left')).toBe(false);
    });

    it('keeps the right axis when TC is selected together with a bar', () => {
        expect(hasValues(input(['TC', 'bcra']), 'right')).toBe(true);
        expect(hasValues(input(['TC', 'bcra']), 'left')).toBe(true);
    });

    it('reports no right axis values when TC is null across the visible range', () => {
        const rows = emisionRows.map(row => ({ ...row, TC: null }));
        expect(hasValues(input([], { visibleData: rows }), 'right')).toBe(false);
        expect(hasValues(input(['bcra'], { visibleData: rows }), 'right')).toBe(false);
    });

    it('still scales the left axis to the selected bars', () => {
        const selected = axisTickRange(input(['encajes']), 'left', true);
        expect(selected.max).toBeLessThan(axisTickRange(input([]), 'left', true).max);
    });
});
