import { describe, it, expect } from 'vitest';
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
    it('calculates derived columns and separates positive/negative values', () => {
        const rawData = [
            {
                fecha: '2026-01-01',
                compra_dolares: 100,
                tc: 1000,
                bcra: 100000,
                vencimientos: 5000,
                licitado: 6000, // licitaciones should be -1000
                resultado_fiscal: -2000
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
            'Resultado fiscal': -2000,
            ResultadoFiscal_POS: null,
            ResultadoFiscal_NEG: -2000,
            TOTAL: 97000, // 100000 - 1000 - 2000
            ACUMULADO: 97000,
        });
    });

    it('accumulates running total correctly across multiple days', () => {
        const rawData = [
            { fecha: '2026-01-01', bcra: 10, vencimientos: 0, licitado: 0, resultado_fiscal: 0 },
            { fecha: '2026-01-02', bcra: 20, vencimientos: 0, licitado: 0, resultado_fiscal: 0 }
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
