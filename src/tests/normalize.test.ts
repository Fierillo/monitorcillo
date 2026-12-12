import { describe, it, expect } from 'vitest';
import { emisionTotals } from '../lib/normalize/emision';
import { isoToFecha, isoToMonthLabel, normalizeEmision, normalizeBma, normalizeEmae, normalizePoderAdquisitivo } from '../lib/normalize';

describe('normalizePoderAdquisitivo', () => {
    it('shifts informal salaries five months back before rebasing them', () => {
        const rawData = [
            { fecha: '2017-01-01', ipc_nucleo: 100, salario_registrado: 1000, salario_no_registrado: 500, salario_privado: 1000, salario_publico: 1000, ripte: 1000, jubilacion_minima: 1000 },
            { fecha: '2017-02-01', ipc_nucleo: 105 },
            { fecha: '2017-03-01', ipc_nucleo: 110 },
            { fecha: '2017-04-01', ipc_nucleo: 115 },
            { fecha: '2017-05-01', ipc_nucleo: 118 },
            { fecha: '2017-06-01', ipc_nucleo: 120, salario_registrado: 1200, salario_no_registrado: 800, salario_privado: 1200, salario_publico: 1200, ripte: 1200, jubilacion_minima: 1200 },
            { fecha: '2017-07-01', ipc_nucleo: 125 },
            { fecha: '2017-08-01', ipc_nucleo: 130 },
            { fecha: '2017-09-01', ipc_nucleo: 135 },
            { fecha: '2017-10-01', ipc_nucleo: 140 },
            { fecha: '2017-11-01', ipc_nucleo: 150, salario_no_registrado: 1000 },
        ];

        const normalized = normalizePoderAdquisitivo(rawData);
        const jan17 = normalized.find(r => r.iso_fecha === '2017-01-01');
        
        expect(jan17).toBeDefined();
        expect(jan17!.blanco).toBe(100);
        expect(jan17!.negro).toBe(100);
        expect(normalized.find(r => r.iso_fecha === '2017-02-01')!.negro).toBeNull();
        expect(normalized.find(r => r.iso_fecha === '2017-06-01')!.negro).toBeCloseTo(104.17, 2);
        expect(normalized.find(r => r.iso_fecha === '2017-11-01')!.negro).toBeNull();
        expect(normalized.filter(r => r.negro !== null).at(-1)?.iso_fecha).toBe('2017-06-01');
    });
});

describe('normalize.ts formatting helpers', () => {
    it('isoToFecha converts YYYY-MM-DD to DD MMM YY format', () => {
        expect(isoToFecha('2026-02-25')).toBe('25 FEB 26');
        expect(isoToFecha('2026-01-01')).toBe('1 ENE 26');
    });

    it('isoToMonthLabel converts YYYY-MM-DD to MMM YY format', () => {
        expect(isoToMonthLabel('2026-02-25')).toBe('FEB 26');
        expect(isoToMonthLabel('2026-01-01')).toBe('ENE 26');
    });
});

describe('normalizeEmision', () => {
    it('splits each bar into its positive and negative series: zero and a missing value draw neither', () => {
        const [zero, positive, negative, missing] = normalizeEmision([
            { fecha: '2026-01-05', bcra: 0, vencimientos: 100, licitado: 100, tesoro: 0, otros_bcra: 0 },
            { fecha: '2026-01-06', bcra: 10, vencimientos: 20, licitado: 0, tesoro: 5, otros_bcra: 3 },
            { fecha: '2026-01-07', bcra: -10, vencimientos: 0, licitado: 20, tesoro: -5, otros_bcra: -3 },
            { fecha: '2026-01-08', bcra: 4 },
        ]);

        expect([zero.BCRA_POS, zero.BCRA_NEG, zero.Licitaciones_POS, zero.Licitaciones_NEG, zero.EfectoTesoro_POS, zero.EfectoTesoro_NEG, zero.OtrosBCRA_POS, zero.OtrosBCRA_NEG]).toEqual(Array(8).fill(null));
        expect([positive.BCRA_POS, positive.Licitaciones_POS, positive.EfectoTesoro_POS, positive.OtrosBCRA_POS]).toEqual([10, 20, 5, 3]);
        expect([positive.BCRA_NEG, positive.Licitaciones_NEG, positive.EfectoTesoro_NEG, positive.OtrosBCRA_NEG]).toEqual([null, null, null, null]);
        expect([negative.BCRA_NEG, negative.Licitaciones_NEG, negative.EfectoTesoro_NEG, negative.OtrosBCRA_NEG]).toEqual([-10, -20, -5, -3]);
        expect([negative.BCRA_POS, negative.Licitaciones_POS, negative.EfectoTesoro_POS, negative.OtrosBCRA_POS]).toEqual([null, null, null, null]);
        expect(missing).toMatchObject({ BCRA: 4, 'Efecto Tesoro': null, EfectoTesoro_POS: null, EfectoTesoro_NEG: null, 'Otros BCRA': null, OtrosBCRA_POS: null, OtrosBCRA_NEG: null });
    });

    it('calculates derived columns and separates positive/negative values', () => {
        const rawData = [
            {
                fecha: '2026-01-01',
                compra_dolares: 100,
                tc: 1000,
                bcra: 100000,
                vencimientos: 5000,
                licitado: 6000, // licitaciones should be -1000
                tesoro: -2000, // the auction settles two business days later, so none of it is netted here
                otros_bcra: 500,
            }
        ];

        const normalized = normalizeEmision(rawData);
        
        expect(normalized).toHaveLength(1);
        expect(normalized[0]).toMatchObject({
            fecha: '1 ENE 26',
            iso_fecha: '2026-01-01',
            BCRA: 100000,
            BCRA_POS: 100000,
            BCRA_NEG: null,
            Licitaciones: -1000,
            Licitaciones_POS: null,
            Licitaciones_NEG: -1000,
            Tesoro: -2000,
            'Efecto Tesoro': -2000,
            EfectoTesoro_POS: null,
            EfectoTesoro_NEG: -2000,
            'Otros BCRA': 500,
            OtrosBCRA_POS: 500,
            OtrosBCRA_NEG: null,
            TOTAL: 97500, // 100000 - 1000 - 2000 + 500
            ACUMULADO: 97500,
        });
    });

    it('nets each auction out of the Tesoro effect on its settlement day, two business days after it', () => {
        const [auction, friday, settlement] = normalizeEmision([
            { fecha: '2026-11-26', bcra: 0, vencimientos: 4_000, licitado: 5_000, tesoro: 0, otros_bcra: 0 }, // Thursday: the auction absorbs 1000
            { fecha: '2026-11-27', bcra: 0, tesoro: 10, otros_bcra: 0 },
            { fecha: '2026-11-30', bcra: 0, tesoro: -1_050, otros_bcra: 0 }, // Monday: the 1000 reach the Treasury account, plus 50 of other operations
        ]);

        expect(auction).toMatchObject({ Licitaciones: -1_000, 'Efecto Tesoro': 0, TOTAL: -1_000, ACUMULADO: -1_000 });
        expect(friday).toMatchObject({ 'Efecto Tesoro': 10, ACUMULADO: -990 });
        expect(settlement).toMatchObject({ Licitaciones: 0, 'Efecto Tesoro': -50, EfectoTesoro_NEG: -50, ACUMULADO: -1_040 });
    });

    it('nets an auction whose settlement day has no BCRA data (a holiday) on the next day BCRA published', () => {
        const rows = normalizeEmision([
            { fecha: '2026-10-08', bcra: 0, vencimientos: 4_000, licitado: 5_000, tesoro: 0, otros_bcra: 0 }, // Thursday auction
            { fecha: '2026-10-09', bcra: 0, tesoro: 0, otros_bcra: 0 },
            { fecha: '2026-10-12', bcra: 0 }, // holiday: nothing from BCRA
            { fecha: '2026-10-13', bcra: 0, tesoro: -1_000, otros_bcra: 0 },
        ]);

        expect(rows.map(row => row['Efecto Tesoro'])).toEqual([0, 0, null, 0]);
        expect(rows.map(row => row.ACUMULADO)).toEqual([-1_000, -1_000, -1_000, -1_000]);
        expect(rows[2]).toMatchObject({ EfectoTesoro_POS: null, EfectoTesoro_NEG: null, TOTAL: 0 });
    });

    it('cuts the red line after the last day with BCRA Treasury data while the BCRA and auction bars keep going', () => {
        const [published, pending] = normalizeEmision([
            { fecha: '2026-12-01', bcra: 1, tesoro: 5, otros_bcra: 3 },
            { fecha: '2026-12-02', bcra: 50, vencimientos: 10, licitado: 4 },
        ]);

        expect(published).toMatchObject({ TOTAL: 9, ACUMULADO: 9 });
        expect(pending).toMatchObject({ BCRA: 50, Licitaciones: 6, Tesoro: null, 'Efecto Tesoro': null, EfectoTesoro_POS: null, EfectoTesoro_NEG: null, 'Otros BCRA': null, OtrosBCRA_POS: null, OtrosBCRA_NEG: null, TOTAL: null, ACUMULADO: null });
    });

    it('cuts the red line at the earlier of the last Treasury day and the last day of the other BCRA operations', () => {
        const published = { fecha: '2026-12-01', bcra: 1, tesoro: 5, otros_bcra: 3 };
        const withoutOtros = normalizeEmision([published, { fecha: '2026-12-02', bcra: 1, tesoro: 5 }]);
        const withoutTesoro = normalizeEmision([published, { fecha: '2026-12-02', bcra: 1, otros_bcra: 3 }]);

        expect(withoutOtros.map(row => [row.TOTAL, row.ACUMULADO])).toEqual([[9, 9], [null, null]]);
        expect(withoutTesoro.map(row => [row.TOTAL, row.ACUMULADO])).toEqual([[9, 9], [null, null]]);
    });

    it('draws the red line as the running sum of the four bars', () => {
        const rows = normalizeEmision([
            { fecha: '2026-11-26', bcra: 100, vencimientos: 4_000, licitado: 5_000, tesoro: 20, otros_bcra: -7 },
            { fecha: '2026-11-27', bcra: 50, tesoro: -3, otros_bcra: 40 },
            { fecha: '2026-11-30', bcra: 10, tesoro: -1_050, otros_bcra: -300 },
        ]);

        const bars = rows.map(row => Number(row.BCRA) + row.Licitaciones + Number(row['Efecto Tesoro']) + Number(row['Otros BCRA']));
        expect(rows.map(row => row.ACUMULADO)).toEqual(bars.map((_, index) => bars.slice(0, index + 1).reduce((sum, bar) => sum + bar, 0)));
        expect(rows.map(row => row['Otros BCRA'])).toEqual([-7, 40, -300]);
    });

    it('accumulates running total correctly across multiple days', () => {
        const rawData = [
            { fecha: '2026-01-01', bcra: 10, vencimientos: 0, licitado: 0, tesoro: 0, otros_bcra: 0 },
            { fecha: '2026-01-02', bcra: 20, vencimientos: 0, licitado: 0, tesoro: 0, otros_bcra: 0 }
        ];

        const normalized = normalizeEmision(rawData);
        
        expect(normalized[0].ACUMULADO).toBe(10);
        expect(normalized[1].ACUMULADO).toBe(30);
    });

    it('reads a stored TC of 0 or less as missing', () => {
        const normalized = normalizeEmision([
            { fecha: '2026-01-01', tc: 0 },
            { fecha: '2026-01-02', tc: -1 },
            { fecha: '2026-01-05', tc: 1_400 },
        ]);

        expect(normalized.map(row => row.TC)).toEqual([null, null, 1_400]);
    });
});

describe('normalizeBma', () => {
    it('averages daily values, calculates % PBI, and strictly calculates BMAmplia', () => {
        const rawData = [
            {
                fecha: '2017-01-01',
                emae_desestacionalizado: 1.0,
                ipc_nucleo: 1.0
            },
            {
                fecha: '2026-02-05',
                base_monetaria: 150, 
                pases: 50, 
                leliq: 0,
                lefi: 50, 
                otros: 20, 
                depositos_tesoro: null,
                pbi_trimestral: 45000,
                emae_desestacionalizado: 1.0,
                ipc_nucleo: 1.25
            },
            {
                fecha: '2026-02-15',
                base_monetaria: 150, 
                pases: 50, 
                leliq: 0,
                lefi: 50, 
                otros: 20, 
                depositos_tesoro: 300,
                pbi_trimestral: null,
                emae_desestacionalizado: null,
                ipc_nucleo: null
            }
        ];

        const normalized = normalizeBma(rawData);
        
        expect(normalized).toHaveLength(2);
        
        const bmaRow = normalized.find(r => r.iso_fecha === '2026-02-01');
        expect(bmaRow).toBeDefined();
        
        expect(bmaRow!.BaseMonetaria).toBeCloseTo(0.26667, 4);
        expect(bmaRow!.PasivosRemunerados).toBeCloseTo(0.21333, 4);
        expect(bmaRow!.DepositosTesoro).toBeCloseTo(0.53333, 4);
        expect(bmaRow!.BMAmplia).toBeCloseTo(1.01333, 4);
        expect(bmaRow!.BaseMonetariaMillones).toBe(150);
        expect(bmaRow!.PasivosRemuneradosMillones).toBe(120);
        expect(bmaRow!.DepositosTesoroMillones).toBe(300);
        expect(bmaRow!.BMAmpliaMillones).toBe(570);
    });

    it('returns BMAmplia as null if DepositosTesoro is missing for the entire month', () => {
        const rawData = [
            {
                fecha: '2026-03-01',
                base_monetaria: 100,
                pases: 50,
                leliq: null,
                lefi: null,
                otros: null,
                depositos_tesoro: null,
                pbi_trimestral: 36000,
                emae_desestacionalizado: 1.0,
                ipc_nucleo: 1.0
            }
        ];

        const normalized = normalizeBma(rawData);
        expect(normalized[0].BMAmplia).toBeNull();
    });
});

describe('normalizeEmae', () => {
    it('normalizes sector series and calculates trailing logarithmic MM12', () => {
        const rawData = Array.from({ length: 24 }, (_, index) => {
            const date = new Date(Date.UTC(2016, index, 1)).toISOString().split('T')[0];
            return {
                fecha: date,
                emae: 100,
                emae_desestacionalizado: 100,
                emae_tendencia: 100,
                industria: 100 + index,
            };
        });

        const normalized = normalizeEmae(rawData);

        expect(normalized.find(row => row.iso_fecha === '2016-11-01')?.industria_mm12).toBeNull();
        expect(normalized.find(row => row.iso_fecha === '2017-01-01')?.industria_mm12).toBe(100);
        const base = Array.from({ length: 12 }, (_, index) => 101 + index);
        const following = Array.from({ length: 12 }, (_, index) => 102 + index);
        const geometricMean = (values: number[]) => Math.exp(values.reduce((sum, value) => sum + Math.log(value), 0) / values.length);
        expect(normalized.find(row => row.iso_fecha === '2017-02-01')?.industria_mm12).toBeCloseTo(geometricMean(following) / geometricMean(base) * 100, 6);
    });

    it('uses a trailing logarithmic MM12 for fishing', () => {
        const rawData = Array.from({ length: 24 }, (_, index) => ({
            fecha: new Date(Date.UTC(2016, index, 1)).toISOString().split('T')[0],
            emae: 100,
            emae_desestacionalizado: 100,
            emae_tendencia: 100,
            pesca: index === 12 || index === 13 ? 4 : 1,
        }));

        const normalized = normalizeEmae(rawData);

        expect(normalized.find(row => row.iso_fecha === '2017-01-01')?.pesca_mm12).toBe(100);
        expect(normalized.find(row => row.iso_fecha === '2017-02-01')?.pesca_mm12).toBeCloseTo(4 ** (1 / 12) * 100, 6);
    });

    it('computes sector contributions that sum to seasonally adjusted EMAE', () => {
        const rawData = Array.from({ length: 2 }, (_, index) => {
            const month = index + 1;
            return {
                fecha: `2017-0${month}-01`,
                emae: 100 + index * 10,
                emae_desestacionalizado: 100 + index * 8,
                emae_tendencia: 100,
                agro: 100 + index * 20,
                industria: 100 + index * 5,
                comercio: 100,
            };
        });

        const normalized = normalizeEmae(rawData);
        const row = normalized.find(item => item.iso_fecha === '2017-02-01');
        expect(row?.emae).toBeCloseTo(110, 6);
        expect(row?.emae_desestacionalizado).toBeCloseTo(108, 6);

        const aportes = [
            row?.agro_aporte,
            row?.industria_aporte,
            row?.comercio_aporte,
        ].filter((value): value is number => typeof value === 'number');

        expect(aportes.length).toBe(3);
        expect(aportes.reduce((sum, value) => sum + value, 0)).toBeCloseTo(108, 6);
        expect(row?.agro_aporte).toBeGreaterThan(0);
        expect(row?.industria_aporte).toBeGreaterThan(0);
    });

    it('normalizes seasonally adjusted EMAE per capita', () => {
        const normalized = normalizeEmae([
            { fecha: '2017-01-01', emae: 100, emae_desestacionalizado: 100, emae_tendencia: 100, poblacion: 1_000 },
            { fecha: '2017-02-01', emae: 110, emae_desestacionalizado: 110, emae_tendencia: 105, poblacion: 1_100 },
        ]);

        expect(normalized[0].emae_per_capita).toBe(100);
        expect(normalized[1].emae_per_capita).toBeCloseTo(100, 8);
    });
});

describe('emisionTotals', () => {
    const day = (fecha: string, bcra: number, tesoro: number | null, otros: number | null) => ({ fecha, bcra, licitaciones: 0, tesoro, otros });
    const d1 = day('2026-12-01', 10, 1, 1);
    const d2 = day('2026-12-02', 20, 2, 2);
    const d3 = day('2026-12-03', 30, 3, 3);

    it('gives each day the totals it would have in date order, aligned with the order the days come in', () => {
        const sorted = emisionTotals([d1, d2, d3]);
        expect(sorted.map(({ total, acumulado }) => [total, acumulado])).toEqual([[12, 12], [24, 36], [36, 72]]);

        expect(emisionTotals([d3, d1, d2])).toEqual([sorted[2], sorted[0], sorted[1]]);
    });

    it('keeps a day whose date is not a real day yet out of the running sum of the real ones', () => {
        const typing = day('', 1_000, null, null);
        const [first, middle, last] = emisionTotals([d1, typing, d2]);

        expect(middle).toEqual({ efectoTesoro: null, total: null, acumulado: null });
        expect([first.acumulado, last.acumulado]).toEqual([12, 36]);
    });

    it('does not let a stored day whose date is being retyped cut the red line of the real ones', () => {
        const [first, retyped, last] = emisionTotals([d1, day('', 1_000, 7, 7), d2]);

        expect(retyped).toMatchObject({ total: null, acumulado: null });
        expect([first.acumulado, last.acumulado]).toEqual([12, 36]);
    });
});
