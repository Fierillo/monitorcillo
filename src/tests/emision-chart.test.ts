import { describe, expect, it } from 'vitest';
import { prepareEmisionChartData } from '../lib/emision-chart';
import type { ChartDataRow } from '@/types';

function row(iso: string, values: Partial<ChartDataRow> = {}): ChartDataRow {
    const BCRA = values.BCRA ?? 0;
    const CompraDolares = values.CompraDolares ?? 0;
    const Licitaciones = values.Licitaciones ?? 0;
    const efectoTesoro = values['Efecto Tesoro'] ?? 0;
    const TOTAL = values.TOTAL ?? (Number(BCRA) + Number(Licitaciones) + Number(efectoTesoro));
    return {
        fecha: iso,
        iso_fecha: iso,
        BCRA,
        CompraDolares,
        Licitaciones,
        'Efecto Tesoro': efectoTesoro,
        TOTAL,
        ACUMULADO: values.ACUMULADO ?? TOTAL,
        TC: values.TC ?? 1000,
        ...values,
    };
}

describe('prepareEmisionChartData', () => {
    it('keeps a weekday whose activity is all zeros as a 0 point', () => {
        const thursday = row('2026-11-19', { BCRA: 10, CompraDolares: 1, TOTAL: 10, ACUMULADO: 10 });
        const wednesday = row('2026-11-25', { BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 10, TC: 1400 });

        const chart = prepareEmisionChartData([thursday, wednesday]);

        expect(chart.map(item => item.iso_fecha)).toEqual(['2026-11-19', '2026-11-25']);
        expect(chart.at(-1)).toMatchObject({ iso_fecha: '2026-11-25', BCRA: 0, CompraDolares: 0, TOTAL: 0, ACUMULADO: 10, TC: 1400 });
    });

    it('still skips a weekend whose activity is all zeros', () => {
        const friday = row('2026-11-20', { BCRA: 8, TOTAL: 8, ACUMULADO: 8 });
        const saturday = row('2026-11-21', { BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 8 });
        const sunday = row('2026-11-22', { BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 8 });
        const monday = row('2026-11-23', { BCRA: 2, TOTAL: 2, ACUMULADO: 10 });

        const chart = prepareEmisionChartData([friday, saturday, sunday, monday]);

        expect(chart.map(item => item.iso_fecha)).toEqual(['2026-11-20', '2026-11-23']);
    });

    it('skips an inactive weekend after the last Treasury day, without Tesoro effect or red line', () => {
        const friday = row('2026-12-04', { BCRA: 8, 'Efecto Tesoro': null, TOTAL: null, ACUMULADO: null });
        const saturday = row('2026-12-05', { BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': null, TOTAL: null, ACUMULADO: null });

        expect(prepareEmisionChartData([friday, saturday]).map(item => item.iso_fecha)).toEqual(['2026-12-04']);
    });

    it('keeps a weekend that has activity', () => {
        const saturday = row('2026-11-21', { BCRA: 5, TOTAL: 5, ACUMULADO: 5 });

        expect(prepareEmisionChartData([saturday])).toEqual([expect.objectContaining({ iso_fecha: '2026-11-21', BCRA: 5, TOTAL: 5 })]);
    });

    it('does not invent missing days, including holidays without a row', () => {
        // 16-17 Feb 2026 are Carnival in the admin calendar; if Neon has no row, the chart must not invent one.
        const friday = row('2026-02-13', { BCRA: 4, TOTAL: 4, ACUMULADO: 4 });
        const wednesday = row('2026-02-18', { BCRA: 1, TOTAL: 1, ACUMULADO: 5 });

        const chart = prepareEmisionChartData([wednesday, friday]);

        expect(chart.map(item => item.iso_fecha)).toEqual(['2026-02-13', '2026-02-18']);
    });

    it('leaves accumulated totals unchanged when a weekday zero sits between active days', () => {
        const first = row('2026-11-19', { BCRA: 10, TOTAL: 10, ACUMULADO: 10 });
        const zeroWeekday = row('2026-11-20', { BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 10 });
        const later = row('2026-11-23', { BCRA: 5, TOTAL: 5, ACUMULADO: 15 });

        const chart = prepareEmisionChartData([later, zeroWeekday, first]);

        expect(chart.map(item => [item.iso_fecha, item.TOTAL, item.ACUMULADO])).toEqual([
            ['2026-11-19', 10, 10],
            ['2026-11-20', 0, 10],
            ['2026-11-23', 5, 15],
        ]);
        expect(chart.at(-1)?.ACUMULADO).toBe(15);
        expect(chart.at(-1)?.iso_fecha).toBe('2026-11-23');
    });

    it('nulls a TC of 0 but keeps a real TC on a zero-activity weekday', () => {
        const withRate = row('2026-11-25', { TOTAL: 0, TC: 1400 });
        const withoutRate = row('2026-11-24', { TOTAL: 0, TC: 0 });

        const chart = prepareEmisionChartData([withRate, withoutRate]);

        expect(chart.find(item => item.iso_fecha === '2026-11-25')?.TC).toBe(1400);
        expect(chart.find(item => item.iso_fecha === '2026-11-24')?.TC).toBeNull();
    });
});
