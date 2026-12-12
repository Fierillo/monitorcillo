import type { DbRow } from '@/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const database = vi.hoisted(() => ({
    query: vi.fn((text: string, values?: unknown[]) => ({ text, values })),
    transaction: vi.fn(async (queries: unknown[]) => queries),
}));

vi.mock('../lib/db/client', () => ({ sql: database }));

import { replaceNormalizedData } from '../lib/db/normalized';
import { toNormalizedRow } from '../lib/db/row-mappers';
import { ensureEmaeSectorTables } from '../lib/sync/emae';
import { normalizeEmae } from '../lib/normalize/emae';
import { normalizeEmision } from '../lib/normalize/emision';
import { EMAE_SECTOR_APORTE_KEYS, EMAE_SECTOR_KEYS, EMAE_SECTOR_MM12_KEYS } from '../lib/emae/schema';

describe('replaceNormalizedData', () => {
    beforeEach(() => {
        database.query.mockClear();
        database.transaction.mockClear();
    });

    it('prepares each EMAE column only once across sync setup and normalized persistence', async () => {
        await ensureEmaeSectorTables();
        await replaceNormalizedData('emae', normalizeEmae([
            { fecha: '2017-01-01', emae: 100, emae_desestacionalizado: 100, poblacion: 40_000_000 },
        ]));

        const queries = database.query.mock.calls.map(([text]) => text);
        for (const column of ['poblacion', ...EMAE_SECTOR_KEYS]) {
            expect(queries.filter(text => text === `ALTER TABLE emae_raw ADD COLUMN IF NOT EXISTS ${column} NUMERIC`)).toHaveLength(1);
        }
        for (const column of ['emae_per_capita', ...EMAE_SECTOR_MM12_KEYS, ...EMAE_SECTOR_APORTE_KEYS]) {
            expect(queries.filter(text => text === `ALTER TABLE emae_normalized ADD COLUMN IF NOT EXISTS ${column} NUMERIC`)).toHaveLength(1);
        }
        expect(database.transaction).toHaveBeenCalledOnce();
    });

    it('prepares EMAE normalized columns without requiring sync setup', async () => {
        await replaceNormalizedData('emae', normalizeEmae([
            { fecha: '2017-01-01', emae: 100, emae_desestacionalizado: 100, poblacion: 40_000_000 },
        ]));

        const queries = database.query.mock.calls.map(([text]) => text);
        expect(queries).toContain('ALTER TABLE emae_normalized ADD COLUMN IF NOT EXISTS emae_per_capita NUMERIC');
        expect(queries.some(text => text.startsWith('ALTER TABLE emae_raw'))).toBe(false);
        expect(database.transaction).toHaveBeenCalledOnce();
    });

    it('replaces normalized rows inside one locked transaction', async () => {
        await replaceNormalizedData('emision', [{
            fecha: '2 ENE 26',
            iso_fecha: '2026-01-02',
            BCRA: 2_000,
            BCRA_POS: 2_000,
            BCRA_NEG: null,
            TC: 1_000,
            CompraDolares: 2,
            Vencimientos: 0,
            Licitado: 0,
            Licitaciones: 0,
            Licitaciones_POS: null,
            Licitaciones_NEG: null,
            Tesoro: 0,
            'Efecto Tesoro': 0,
            EfectoTesoro_POS: null,
            EfectoTesoro_NEG: null,
            'Otros BCRA': 0,
            OtrosBCRA_POS: null,
            OtrosBCRA_NEG: null,
            TOTAL: 2_000,
            ACUMULADO: 2_000,
        }]);

        expect(database.transaction).toHaveBeenCalledOnce();
        const queries = database.transaction.mock.calls[0][0] as Array<{ text: string }>;
        expect(queries.map(query => query.text)).toEqual([
            'SELECT pg_advisory_xact_lock(hashtext($1))',
            'DELETE FROM emision_normalized',
            expect.stringContaining('INSERT INTO emision_normalized'),
        ]);
    });

    it('adds the emision BCRA columns and stores the days after the last Treasury figure without Tesoro effect or red line', async () => {
        await replaceNormalizedData('emision', normalizeEmision([
            { fecha: '2026-12-01', bcra: 1, tesoro: 5, otros_bcra: 3 },
            { fecha: '2026-12-02', bcra: 50 },
        ]));

        const queries = database.query.mock.calls.map(([text]) => text);
        for (const column of ['tesoro', 'efecto_tesoro', 'otros_bcra']) {
            expect(queries.filter(text => text === `ALTER TABLE emision_normalized ADD COLUMN IF NOT EXISTS ${column} NUMERIC`)).toHaveLength(1);
        }
        const insert = (database.transaction.mock.calls[0][0] as Array<{ text: string; values: unknown[] }>)[2];
        const columns = insert.text.match(/\(([^)]+)\) VALUES/)![1].split(', ');
        const dayValues = (day: number) => Object.fromEntries(columns.map((column, index) => [column, insert.values[columns.length * day + index]]));
        const pending = dayValues(1);
        expect(dayValues(0)).toMatchObject({ fecha: '2026-12-01', otros_bcra: 3 });
        expect(pending).toMatchObject({ fecha: '2026-12-02', bcra: 50, tesoro: null, efecto_tesoro: null, otros_bcra: null, total: null, acumulado: null });
    });
});

describe('toNormalizedRow', () => {
    it('reads a stored emision day without Treasury figure back without Tesoro effect or red line', () => {
        expect(toNormalizedRow('emision', { fecha: '2026-12-02', bcra: '50', licitaciones: '6', tesoro: null, efecto_tesoro: null, otros_bcra: null, total: null, acumulado: null })).toMatchObject({
            BCRA: 50, Licitaciones: 6, Tesoro: null, 'Efecto Tesoro': null, EfectoTesoro_POS: null, EfectoTesoro_NEG: null, 'Otros BCRA': null, OtrosBCRA_POS: null, OtrosBCRA_NEG: null, TOTAL: null, ACUMULADO: null,
        });
        const split = (row: DbRow) => {
            const r = toNormalizedRow('emision', row);
            return [r.BCRA_POS, r.BCRA_NEG, r.Licitaciones_POS, r.Licitaciones_NEG, r.EfectoTesoro_POS, r.EfectoTesoro_NEG, r.OtrosBCRA_POS, r.OtrosBCRA_NEG];
        };
        const bars = (bcra: string, licitaciones: string, efecto: string | null, otros: string | null) => ({ fecha: '2026-12-01', bcra, licitaciones, efecto_tesoro: efecto, otros_bcra: otros });
        expect(split(bars('0', '0', '0', '0'))).toEqual(Array(8).fill(null));
        expect(split(bars('10', '20', '5', '3'))).toEqual([10, null, 20, null, 5, null, 3, null]);
        expect(split(bars('-10', '-20', '-5', '-3'))).toEqual([null, -10, null, -20, null, -5, null, -3]);
        expect(split(bars('4', '0', null, null))).toEqual([4, null, null, null, null, null, null, null]);
        expect(toNormalizedRow('emision', { fecha: '2026-12-01', bcra: '1', licitaciones: '0', tesoro: '5', efecto_tesoro: '-3', otros_bcra: '-4', total: '-2', acumulado: '7' })).toMatchObject({
            Tesoro: 5, 'Efecto Tesoro': -3, EfectoTesoro_POS: null, EfectoTesoro_NEG: -3, 'Otros BCRA': -4, OtrosBCRA_POS: null, OtrosBCRA_NEG: -4, TOTAL: -2, ACUMULADO: 7,
        });
    });
});
