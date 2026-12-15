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
    function flows(iso: string, [BCRA, Licitaciones, efectoTesoro, otros]: number[], ACUMULADO: number, TC: number): ChartDataRow {
        return row(iso, { BCRA, Licitaciones, 'Efecto Tesoro': efectoTesoro, 'Otros BCRA': otros, TOTAL: BCRA + Licitaciones + efectoTesoro + otros, ACUMULADO, TC });
    }
    /** BCRA and Licitaciones are known for days whose Tesoro effect, Otros and totals are not published yet. */
    function unpublished(iso: string): ChartDataRow {
        return row(iso, { BCRA: 3, Licitaciones: 2, 'Efecto Tesoro': null, 'Otros BCRA': null, TOTAL: null, ACUMULADO: null, TC: 1030 });
    }
    const daily = [
        flows('2026-12-03', [-6, 0, 2, -7], 3, 1010),
        flows('2026-12-02', [10, -4, 3, 5], 14, 1000),
        flows('2026-12-07', [8, 1, 0, 2], 14, 1015),
        flows('2026-12-08', [4, 0, 1, -1], 18, 1020),
        unpublished('2026-12-09'),
        unpublished('2026-12-10'),
        unpublished('2026-12-14'),
    ];
    const weeks = prepareEmisionChartData(daily);
    const barKeys = ['BCRA', 'Licitaciones', 'Efecto Tesoro', 'Otros BCRA'];

    it('sums each Monday-to-Sunday week of bars, whatever the input order, labelled by its range and with the last TC', () => {
        expect(weeks).toMatchObject([
            { fecha: '30 NOV–3 DIC', iso_fecha: '2026-12-03', BCRA: 4, Licitaciones: -4, 'Efecto Tesoro': 5, 'Otros BCRA': -2, TC: 1010 },
            { fecha: '7–8 DIC', iso_fecha: '2026-12-08', BCRA: 12, Licitaciones: 1, 'Efecto Tesoro': 1, 'Otros BCRA': 1, TC: 1020 },
        ]);
    });

    it('splits the summed bar into its sign series instead of summing the daily ones', () => {
        expect(weeks[0]).toMatchObject({ BCRA_POS: 4, BCRA_NEG: null, Licitaciones_POS: null, Licitaciones_NEG: -4, OtrosBCRA_POS: null, OtrosBCRA_NEG: -2 });
    });

    it('keeps the sum of the weeks equal to the sum of the published days', () => {
        const sumOf = (rows: ChartDataRow[], keys: string[]) => rows.reduce((total, item) => total + keys.reduce((inner, key) => inner + Number(item[key] ?? 0), 0), 0);

        expect(sumOf(weeks, barKeys)).toBe(daily.filter(day => day.TOTAL !== null).reduce((total, day) => total + Number(day.TOTAL), 0));
    });

    it('leaves out the days past the publication cut, so a week there draws nothing', () => {
        expect(weeks.map(week => week.iso_fecha)).toEqual(['2026-12-03', '2026-12-08']);
    });

    it('counts an active weekend in its own week and does not invent missing days', () => {
        const chart = prepareEmisionChartData([
            flows('2026-11-20', [8, 0, 0, 0], 8, 1000),
            flows('2026-11-21', [5, 0, 0, 0], 13, 1000),
            flows('2026-11-23', [2, 0, 0, 0], 15, 1000),
        ]);

        expect(chart.map(week => [week.iso_fecha, week.BCRA])).toEqual([['2026-11-21', 13], ['2026-11-23', 2]]);
    });

    it('nulls a TC of 0, so the week keeps the last real TC', () => {
        const chart = prepareEmisionChartData([
            row('2026-11-24', { TOTAL: 0, TC: 1400 }),
            row('2026-11-25', { TOTAL: 0, TC: 0 }),
        ]);

        expect(chart.map(week => [week.iso_fecha, week.TC])).toEqual([['2026-11-25', 1400]]);
    });
});
