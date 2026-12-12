import { describe, expect, it, vi } from 'vitest';
import type { Indicator } from '@/types';

const storage = vi.hoisted(() => ({ getIndicatorData: vi.fn() }));

vi.mock('../lib/db/client', () => ({ sql: { query: vi.fn(), transaction: vi.fn() } }));
vi.mock('../lib/db', () => ({ getRawData: vi.fn() }));
vi.mock('../lib/storage', () => storage);

import { getIndicatorDetailConfig } from '../lib/indicator-detail-configs';

const indicator: Indicator = {
    id: 'emision',
    fecha: '25 NOV 26',
    fuente: 'BCRA y MECON',
    indicador: 'Emisión / Absorción de Pesos',
    referencia: 'Día anterior',
    dato: '-',
};

describe('emisión detail config', () => {
    it('plots weekday zeros and still omits inactive weekends', async () => {
        storage.getIndicatorData.mockResolvedValue([
            { fecha: '19 NOV 26', iso_fecha: '2026-11-19', BCRA: 10, CompraDolares: 1, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 10, ACUMULADO: 10, TC: 1400 },
            { fecha: '21 NOV 26', iso_fecha: '2026-11-21', BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 10, TC: 1400 },
            { fecha: '25 NOV 26', iso_fecha: '2026-11-25', BCRA: 0, CompraDolares: 0, Licitaciones: 0, 'Efecto Tesoro': 0, TOTAL: 0, ACUMULADO: 10, TC: 1400 },
        ]);

        const config = await getIndicatorDetailConfig(indicator);

        expect(storage.getIndicatorData).toHaveBeenCalledWith('emision');
        expect(config?.data.map(row => row.iso_fecha)).toEqual(['2026-11-19', '2026-11-25']);
        expect(config?.data.at(-1)).toMatchObject({ iso_fecha: '2026-11-25', TOTAL: 0, ACUMULADO: 10, TC: 1400 });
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
});
