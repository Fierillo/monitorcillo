import { describe, expect, it, vi } from 'vitest';
import { SERIES_PALETTE } from '@/lib/theme/colors';
import type { Indicator } from '@/types';

const storage = vi.hoisted(() => ({ getIndicatorData: vi.fn() }));

vi.mock('../lib/db/client', () => ({ sql: { query: vi.fn(), transaction: vi.fn() } }));
vi.mock('../lib/db', () => ({ getRawData: vi.fn() }));
vi.mock('../lib/storage', () => storage);

import { getIndicatorDetailConfig } from '../lib/indicator-detail-configs';
import { withCumulativeLines } from '../components/chart/utils';

const indicator: Indicator = {
    id: 'emision',
    fecha: '25 NOV 26',
    fuente: 'BCRA y MECON',
    indicador: 'Emisión / Absorción de Pesos',
    referencia: 'Día anterior',
    dato: '-',
};

describe('emisión detail config', () => {
    it('sums weekday zeros into their week and still omits inactive weekends', async () => {
        storage.getIndicatorData.mockResolvedValue([
            { fecha: '19 NOV 26', iso_fecha: '2026-11-19', BCRA: 10, CompraDolares: 1, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 10, ACUMULADO: 10, TC: 1400 },
            { fecha: '21 NOV 26', iso_fecha: '2026-11-21', BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 10, TC: 1400 },
            { fecha: '25 NOV 26', iso_fecha: '2026-11-25', BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 10, TC: 1400 },
        ]);

        const config = await getIndicatorDetailConfig(indicator);

        expect(storage.getIndicatorData).toHaveBeenCalledWith('emision');
        expect(config?.data.map(row => row.iso_fecha)).toEqual(['2026-11-19', '2026-11-25']);
        expect(config?.data.at(-1)).toMatchObject({ fecha: '23–25 NOV', iso_fecha: '2026-11-25', BCRA: 0, TC: 1400 });
    });

    it('stacks the Tesoro effect bars where the fiscal result was', async () => {
        storage.getIndicatorData.mockResolvedValue([]);

        const config = await getIndicatorDetailConfig(indicator);

        expect(config?.areas?.filter(area => area.name === 'Efecto Tesoro').map(area => [area.key, area.stackId])).toEqual([['EfectoTesoro_POS', 'stack'], ['EfectoTesoro_NEG', 'stack']]);
        expect(config?.areas?.some(area => /resultado/i.test(`${area.key} ${area.name}`))).toBe(false);
    });

    it('stacks a fourth bar for the BCRA\'s other operations, with a color of its own and a methodology note', async () => {
        storage.getIndicatorData.mockResolvedValue([]);

        const config = await getIndicatorDetailConfig(indicator);

        const bars = config?.areas?.filter(area => area.type === 'bar') ?? [];
        expect(bars.filter(area => area.name === 'Otros BCRA').map(area => [area.key, area.stackId])).toEqual([['OtrosBCRA_POS', 'stack'], ['OtrosBCRA_NEG', 'stack']]);
        const colorByName = new Map(bars.map(area => [area.name, area.color]));
        expect(colorByName.size).toBe(5);
        expect(new Set(colorByName.values()).size).toBe(5);
        expect(config?.methodology?.some(note => note.title === 'Otros BCRA')).toBe(true);
    });

    it('draws the TC line across days without a rate instead of breaking it', async () => {
        storage.getIndicatorData.mockResolvedValue([]);

        const config = await getIndicatorDetailConfig(indicator);

        expect(config?.areas?.find(area => area.key === 'TC')).toMatchObject({ connectNulls: true, showDots: false });
    });

    it('plots the bars summed by week, with no daily mode, and says so in the title and methodology', async () => {
        storage.getIndicatorData.mockResolvedValue([
            { fecha: '2 DIC 26', iso_fecha: '2026-12-02', BCRA: 10, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, 'Otros BCRA': 0, TOTAL: 10, ACUMULADO: 10, TC: 1400 },
            { fecha: '3 DIC 26', iso_fecha: '2026-12-03', BCRA: 5, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, 'Otros BCRA': 0, TOTAL: 5, ACUMULADO: 15, TC: 1400 },
        ]);

        const config = await getIndicatorDetailConfig(indicator);

        expect(config?.views).toBeUndefined();
        expect(config?.data).toMatchObject([{ fecha: '30 NOV–3 DIC', iso_fecha: '2026-12-03', BCRA: 15 }]);
        expect(config?.chartTitle).toMatch(/semanal/i);
        expect(config?.methodology?.some(note => /semana/i.test(note.description))).toBe(true);
    });

    it('draws the red line as the sum of the bars left on, equal to the daily accumulated when all are on', async () => {
        const day = (iso: string, [BCRA, Licitaciones, efectoTesoro, otros]: number[], ACUMULADO: number) => ({
            fecha: iso, iso_fecha: iso, BCRA, CompraDolares: 0, Licitaciones, 'Efecto Tesoro': efectoTesoro, 'Otros BCRA': otros, TOTAL: BCRA + Licitaciones + efectoTesoro + otros, ACUMULADO, TC: 1400,
        });
        const days = [
            day('2026-12-02', [10, -4, 3, 5], 14),
            day('2026-12-03', [-6, 0, 2, -7], 3),
            day('2026-12-07', [8, 1, 0, 2], 14),
            day('2026-12-08', [4, 0, 1, -1], 18),
        ];
        storage.getIndicatorData.mockResolvedValue(days);

        const config = await getIndicatorDetailConfig(indicator);

        const line = (picked: string[]) => withCumulativeLines(config?.data ?? [], config?.areas ?? [], new Set(picked)).map(row => row.ACUMULADO);
        expect(line([])).toEqual([days[1].ACUMULADO, days[3].ACUMULADO]);
        expect(line(['ACUMULADO', 'bcra'])).toEqual([4, 16]);
        expect(config?.methodology?.find(note => note.title === 'Total')?.description).toMatch(/barras/i);
    });

    it('draws preliminary weeks with the standard translucent dashed bars and one legend entry', async () => {
        storage.getIndicatorData.mockResolvedValue([]);

        const config = await getIndicatorDetailConfig(indicator);

        const bars = config?.areas?.filter(area => area.type === 'bar') ?? [];
        expect(bars).toHaveLength(10);
        expect(bars.map(area => [area.key, area.preliminaryKey, area.preliminaryFillPattern, area.preliminaryColor])).toEqual(
            bars.map(area => [area.key, 'preliminary', undefined, undefined]),
        );
        expect(config?.areas?.filter(area => area.preliminaryLabel).map(area => area.preliminaryLabel)).toEqual(['Preliminar: falta Tesoro / Otros BCRA']);
    });

    it('stops the red line at the last complete week, while the preliminary bars keep their values', async () => {
        const base = { CompraDolares: 0, TC: 1400 };
        storage.getIndicatorData.mockResolvedValue([
            { ...base, fecha: '7 DIC 26', iso_fecha: '2026-12-07', BCRA: 8, Licitaciones: 1, 'Efecto Tesoro': 0, 'Otros BCRA': 2, TOTAL: 11, ACUMULADO: 11 },
            { ...base, fecha: '14 DIC 26', iso_fecha: '2026-12-14', BCRA: 5, Licitaciones: -2, 'Efecto Tesoro': null, 'Otros BCRA': null, TOTAL: null, ACUMULADO: null },
        ]);

        const config = await getIndicatorDetailConfig(indicator);

        expect(config?.data.map(row => row.preliminary)).toEqual([false, true]);
        const drawn = withCumulativeLines(config?.data ?? [], config?.areas ?? [], new Set());
        expect(drawn.map(row => row.ACUMULADO)).toEqual([11, null]);
        expect(drawn[1]).toMatchObject({ BCRA_POS: 5, Licitaciones_NEG: -2 });
    });

    it('adds «Total sin encajes» as a light-red cumulative line that stops on preliminary weeks like TOTAL', async () => {
        storage.getIndicatorData.mockResolvedValue([]);

        const config = await getIndicatorDetailConfig(indicator);

        const total = config?.areas?.find(area => area.key === 'ACUMULADO');
        const sinEncajes = config?.areas?.find(area => area.name === 'Total sin encajes');
        expect(sinEncajes).toMatchObject({ type: 'line', cumulativeOf: 'stack', cumulativeMinusKey: 'varEncajes', preliminaryKey: 'preliminary', color: SERIES_PALETTE.redLight });
        expect(sinEncajes?.color).not.toBe(total?.color);
        expect(config?.methodology?.some(note => note.title === 'Total sin encajes' && /19/.test(note.description))).toBe(true);
    });

    it('draws «Total sin encajes» as TOTAL minus the reserves variation since the first week, null on preliminary weeks', async () => {
        const base = { CompraDolares: 0, TC: 1400 };
        storage.getIndicatorData.mockResolvedValue([
            { ...base, fecha: '2 DIC 26', iso_fecha: '2026-12-02', BCRA: 10, Licitaciones: 0, 'Efecto Tesoro': 0, 'Otros BCRA': 0, TOTAL: 10, ACUMULADO: 10, Encajes: 100 },
            { ...base, fecha: '7 DIC 26', iso_fecha: '2026-12-07', BCRA: 5, Licitaciones: 0, 'Efecto Tesoro': 0, 'Otros BCRA': 0, TOTAL: 5, ACUMULADO: 15, Encajes: 130 },
            { ...base, fecha: '14 DIC 26', iso_fecha: '2026-12-14', BCRA: 4, Licitaciones: 0, 'Efecto Tesoro': null, 'Otros BCRA': null, TOTAL: null, ACUMULADO: null, Encajes: 120 },
        ]);

        const config = await getIndicatorDetailConfig(indicator);
        const key = config?.areas?.find(area => area.name === 'Total sin encajes')?.key ?? '';
        const drawn = withCumulativeLines(config?.data ?? [], config?.areas ?? [], new Set());

        // With the Encajes bar on, TOTAL already leaves the reserves out: 10, then 15 - 30.
        expect(drawn.map(row => row.ACUMULADO)).toEqual([10, -15, null]);
        expect(drawn.map(row => row[key])).toEqual([10, -15, null]);
        // Without the Encajes bar, TOTAL is the monetary base variation and the gap to the light-red line is the reserves change (0, then +30).
        const withoutEncajes = withCumulativeLines(config?.data ?? [], config?.areas ?? [], new Set(['bcra', 'licitaciones', 'efecto_tesoro', 'otros_bcra']));
        expect(withoutEncajes.map(row => row.ACUMULADO)).toEqual([10, 15, null]);
        expect(withoutEncajes.slice(0, 2).map(row => Number(row.ACUMULADO) - Number(row[key]))).toEqual([0, 30]);
    });
});

describe('emisión Encajes bar', () => {
    const base = { CompraDolares: 0, TC: 1400 };
    // Week 1 (2-3 DIC): reserves 100 -> 100 (var 0). Week 2 (7 DIC): 100 -> 130 (var +30). Week 3 (14 DIC): 130 -> 120 (var -10). Week 4 (21 DIC): preliminary.
    const days = [
        { ...base, fecha: '2 DIC 26', iso_fecha: '2026-12-02', BCRA: 10, Licitaciones: -4, 'Efecto Tesoro': 3, 'Otros BCRA': 5, TOTAL: 14, ACUMULADO: 14, Encajes: 100 },
        { ...base, fecha: '7 DIC 26', iso_fecha: '2026-12-07', BCRA: 5, Licitaciones: 1, 'Efecto Tesoro': 0, 'Otros BCRA': 2, TOTAL: 8, ACUMULADO: 22, Encajes: 130 },
        { ...base, fecha: '14 DIC 26', iso_fecha: '2026-12-14', BCRA: 4, Licitaciones: 0, 'Efecto Tesoro': 1, 'Otros BCRA': -1, TOTAL: 4, ACUMULADO: 26, Encajes: 120 },
        { ...base, fecha: '21 DIC 26', iso_fecha: '2026-12-21', BCRA: 2, Licitaciones: 0, 'Efecto Tesoro': null, 'Otros BCRA': null, TOTAL: null, ACUMULADO: null, Encajes: 125 },
    ];
    const ORIGINAL_BARS = ['bcra', 'licitaciones', 'efecto_tesoro', 'otros_bcra'];

    async function config() {
        storage.getIndicatorData.mockResolvedValue(days);
        return getIndicatorDetailConfig(indicator);
    }

    it('stacks a grey Encajes bar with one legend entry and explains it in the methodology', async () => {
        const c = await config();
        const encajes = c?.areas?.filter(area => area.name === 'Encajes') ?? [];

        expect(encajes.map(area => [area.key, area.type, area.stackId, area.legendKey, area.preliminaryKey, Boolean(area.hideInLegend)])).toEqual([
            ['Encajes_POS', 'bar', 'stack', 'encajes', 'preliminary', false],
            ['Encajes_NEG', 'bar', 'stack', 'encajes', 'preliminary', true],
        ]);
        expect(new Set(encajes.map(area => area.color)).size).toBe(1);
        expect(Object.values(SERIES_PALETTE)).toContain(encajes[0].color);
        const others = c?.areas?.filter(area => area.type === 'bar' && area.name !== 'Encajes').map(area => area.color) ?? [];
        expect(others).not.toContain(encajes[0].color);
        expect(c?.methodology?.some(note => note.title === 'Encajes' && /19/.test(note.description) && /leyenda/i.test(note.description))).toBe(true);
    });

    it('makes TOTAL the sum of the five bars, equal to «Total sin encajes», while no bar is picked in the legend', async () => {
        const c = await config();
        const drawn = withCumulativeLines(c?.data ?? [], c?.areas ?? [], new Set());

        // 14 + 0 ; 22 - 30 ; 26 - 30 + 10
        expect(drawn.map(row => row.ACUMULADO)).toEqual([14, -8, 6, null]);
        expect(drawn.map(row => row.TOTAL_SIN_ENCAJES)).toEqual(drawn.map(row => row.ACUMULADO));
    });

    it('returns TOTAL to the monetary base variation (the four original bars) when Encajes is left out of the legend selection', async () => {
        const c = await config();
        const drawn = withCumulativeLines(c?.data ?? [], c?.areas ?? [], new Set(['ACUMULADO', ...ORIGINAL_BARS]));

        expect(drawn.map(row => row.ACUMULADO)).toEqual([14, 22, 26, null]);
        // The light-red line keeps its own meaning: the four bars minus the reserves variation.
        expect(drawn.map(row => row.TOTAL_SIN_ENCAJES)).toEqual([14, -8, 6, null]);
    });

    it('keeps «Total sin encajes» following the other picked bars without counting the Encajes bar twice', async () => {
        const c = await config();
        const drawn = withCumulativeLines(c?.data ?? [], c?.areas ?? [], new Set(['bcra', 'encajes']));

        // BCRA weeks: 10, 5, 4. Minus reserves: 0, 30, -10.
        expect(drawn.map(row => row.ACUMULADO)).toEqual([10, -15, -1, null]);
        expect(drawn.map(row => row.TOTAL_SIN_ENCAJES)).toEqual([10, -15, -1, null]);
    });
});
