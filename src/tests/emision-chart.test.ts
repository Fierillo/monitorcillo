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
            { fecha: '7–10 DIC', iso_fecha: '2026-12-10', BCRA: 18, Licitaciones: 5, 'Efecto Tesoro': 1, 'Otros BCRA': 1, TC: 1030 },
            { fecha: '14 DIC', iso_fecha: '2026-12-14', BCRA: 3, Licitaciones: 2, 'Efecto Tesoro': null, 'Otros BCRA': null, TC: 1030 },
        ]);
    });

    it('splits the summed bar into its sign series instead of summing the daily ones', () => {
        expect(weeks[0]).toMatchObject({ BCRA_POS: 4, BCRA_NEG: null, Licitaciones_POS: null, Licitaciones_NEG: -4, OtrosBCRA_POS: null, OtrosBCRA_NEG: -2 });
    });

    it('keeps the sum of the weeks equal to the sum of the flows of every day, published or not', () => {
        const sumOf = (rows: ChartDataRow[], keys: string[]) => rows.reduce((total, item) => total + keys.reduce((inner, key) => inner + Number(item[key] ?? 0), 0), 0);

        expect(sumOf(weeks, barKeys)).toBe(sumOf(daily, barKeys));
    });

    it('adds the days past the publication cut to their weeks, which become preliminary', () => {
        expect(weeks.map(week => [week.iso_fecha, week.preliminary])).toEqual([['2026-12-03', false], ['2026-12-10', true], ['2026-12-14', true]]);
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

describe('prepareEmisionChartData preliminary weeks', () => {
    const published = (iso: string, [BCRA, Licitaciones, efectoTesoro, otros]: number[]): ChartDataRow =>
        row(iso, { BCRA, Licitaciones, 'Efecto Tesoro': efectoTesoro, 'Otros BCRA': otros, TOTAL: BCRA + Licitaciones + efectoTesoro + otros });
    /** BCRA and Licitaciones known, Tesoro effect, Otros and total not published yet. */
    const pending = (iso: string, BCRA: number, Licitaciones = 0): ChartDataRow =>
        row(iso, { BCRA, Licitaciones, 'Efecto Tesoro': null, 'Otros BCRA': null, TOTAL: null, ACUMULADO: null });

    it('marks a week whose days all have a total as not preliminary', () => {
        const chart = prepareEmisionChartData([
            published('2026-12-07', [8, 1, 0, 2]),
            published('2026-12-08', [4, 0, 1, -1]),
        ]);

        expect(chart.map(week => [week.iso_fecha, week.preliminary])).toEqual([['2026-12-08', false]]);
    });

    it('sums a mixed week, published days plus later days with only BCRA and Licitaciones, and marks it preliminary', () => {
        const chart = prepareEmisionChartData([
            published('2026-12-07', [8, 1, 0, 2]),
            published('2026-12-08', [4, 0, 1, -1]),
            pending('2026-12-09', -6, 2),
            pending('2026-12-10', 3),
        ]);

        expect(chart).toMatchObject([{
            fecha: '7–10 DIC', iso_fecha: '2026-12-10', preliminary: true,
            BCRA: 9, Licitaciones: 3, 'Efecto Tesoro': 1, 'Otros BCRA': 1,
            BCRA_POS: 9, BCRA_NEG: null,
        }]);
    });

    it('draws a new week with only BCRA and Licitaciones as a preliminary weekly bar, split by sign', () => {
        const chart = prepareEmisionChartData([
            published('2026-12-11', [4, 0, 1, -1]),
            pending('2026-12-14', -5, 2),
            pending('2026-12-15', -2, 1),
            pending('2026-12-16', 1, -4),
        ]);

        expect(chart.map(week => [week.iso_fecha, week.preliminary])).toEqual([['2026-12-11', false], ['2026-12-16', true]]);
        expect(chart[1]).toMatchObject({
            fecha: '14–16 DIC', BCRA: -6, Licitaciones: -1, 'Efecto Tesoro': null, 'Otros BCRA': null,
            BCRA_POS: null, BCRA_NEG: -6, Licitaciones_POS: null, Licitaciones_NEG: -1,
        });
    });

    it('does not draw a preliminary bar for pending days without intervention (BCRA 0 and no other flow)', () => {
        const chart = prepareEmisionChartData([
            published('2026-12-11', [4, 0, 1, -1]),
            pending('2026-12-14', 0),
            pending('2026-12-15', 0),
        ]);

        expect(chart.map(week => week.iso_fecha)).toEqual(['2026-12-11']);
    });

    it('keeps a pending day without intervention inside its week, so the week is preliminary', () => {
        const chart = prepareEmisionChartData([
            published('2026-12-07', [8, 1, 0, 2]),
            pending('2026-12-08', 5),
            pending('2026-12-09', 0),
        ]);

        expect(chart).toMatchObject([{ iso_fecha: '2026-12-09', BCRA: 13, preliminary: true }]);
    });
});

describe('prepareEmisionChartData weekly reserves variation', () => {
    const day = (iso: string, total: number | null, encajes: number | null, extra: Partial<ChartDataRow> = {}): ChartDataRow =>
        row(iso, { BCRA: total ?? 1, TOTAL: total, ACUMULADO: total, Encajes: encajes, ...extra });

    it('sums each week\'s daily reserves variations, counting 0 on the first day and the change across weekends', () => {
        // 2026-12-04 Friday, 12-07 Monday, 12-11 Friday.
        const chart = prepareEmisionChartData([
            day('2026-12-02', 1, 100),
            day('2026-12-03', 1, 130),
            day('2026-12-04', 1, 120),
            day('2026-12-07', 1, 150),
            day('2026-12-09', 1, 140),
            day('2026-12-11', 1, 145),
        ]);

        expect(chart.map(week => [week.iso_fecha, week.Encajes_POS, week.Encajes_NEG])).toEqual([['2026-12-04', null, -20], ['2026-12-11', null, -25]]);
    });

    it('skips days without a reserves figure (holidays, weekends), so the week still sums the changes between the stocks that exist', () => {
        // 2026-01-01 Thursday is a holiday: the series starts with it, without reserves.
        const chart = prepareEmisionChartData([
            day('2026-01-01', 0, null),
            day('2026-01-02', 1, 100),
            day('2026-01-05', 1, 110),
            day('2026-01-06', 1, 130),
            day('2026-01-09', 1, 125),
            day('2026-01-10', 0, null),
            day('2026-01-11', 0, null),
            day('2026-01-12', 1, 140),
        ]);

        expect(chart.map(week => [week.iso_fecha, week.Encajes_POS, week.Encajes_NEG])).toEqual([['2026-01-02', null, null], ['2026-01-09', null, -25], ['2026-01-12', null, -15]]);
    });

    it('leaves the weekly variation null when no day of the week has a reserves figure', () => {
        const chart = prepareEmisionChartData([
            day('2026-12-02', 1, 100),
            day('2026-12-03', 1, 130),
            day('2026-12-07', null, null, { 'Efecto Tesoro': null, 'Otros BCRA': null, ACUMULADO: null }),
            day('2026-12-08', null, null, { 'Efecto Tesoro': null, 'Otros BCRA': null, ACUMULADO: null }),
        ]);

        expect(chart.map(week => [week.Encajes_POS, week.Encajes_NEG])).toEqual([[null, -30], [null, null]]);
    });

    it('computes the variation of a preliminary week too, while marking it preliminary', () => {
        const chart = prepareEmisionChartData([
            day('2026-12-04', 1, 100),
            day('2026-12-07', null, 150, { 'Efecto Tesoro': null, 'Otros BCRA': null, ACUMULADO: null }),
        ]);

        expect(chart.map(week => [week.preliminary, week.Encajes_POS, week.Encajes_NEG])).toEqual([[false, null, null], [true, null, -50]]);
    });
});

describe('prepareEmisionChartData Encajes bar', () => {
    const day = (iso: string, encajes: number | null, extra: Partial<ChartDataRow> = {}): ChartDataRow =>
        row(iso, { BCRA: 1, TOTAL: 1, ACUMULADO: 1, Encajes: encajes, ...extra });

    it('draws the reserves effect with the opposite sign: rising reserves absorb (negative bar), falling reserves release (positive bar)', () => {
        // Stocks: 100 -> 130 (+30) in the first week, 130 -> 110 (-20) in the second, 110 -> 110 (0) in the third.
        const chart = prepareEmisionChartData([
            day('2026-12-02', 100),
            day('2026-12-04', 130),
            day('2026-12-07', 110),
            day('2026-12-14', 110),
        ]);

        expect(chart.map(week => [week.Encajes_POS, week.Encajes_NEG])).toEqual([
            [null, -30],
            [20, null],
            [null, null],
        ]);
        expect(chart.every(week => !Object.is(week.Encajes_POS, -0) && !Object.is(week.Encajes_NEG, -0))).toBe(true);
    });

    it('leaves both halves of the Encajes bar null when the week has no reserves variation', () => {
        const chart = prepareEmisionChartData([
            day('2026-12-02', 100),
            day('2026-12-03', 130),
            day('2026-12-07', null, { 'Efecto Tesoro': null, 'Otros BCRA': null, TOTAL: null, ACUMULADO: null }),
        ]);

        expect(chart.map(week => [week.Encajes_POS, week.Encajes_NEG])).toEqual([[null, -30], [null, null]]);
    });
});
