import { describe, expect, it, vi } from 'vitest';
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
        expect(colorByName.size).toBe(4);
        expect(new Set(colorByName.values()).size).toBe(4);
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
});
