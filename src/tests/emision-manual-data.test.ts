import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
    getRawData: vi.fn(),
    saveRawData: vi.fn(),
    replaceNormalizedData: vi.fn(),
    saveIndicatorPublication: vi.fn(),
    saveIndicatorsCatalog: vi.fn(),
}));

const bcra = vi.hoisted(() => ({ fetchEmisionRaw: vi.fn() }));
const database = vi.hoisted(() => ({ query: vi.fn(), transaction: vi.fn() }));

vi.mock('@/lib/db/client', () => ({ sql: database }));
vi.mock('@/lib/db', () => db);
vi.mock('@/lib/sync/bcra', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/sync/bcra')>()),
    fetchEmisionRaw: bcra.fetchEmisionRaw,
}));

const MANUALLY_EDITED_ROW = {
    fecha: '2026-01-07',
    compra_dolares: 10,
    tc: 1_000,
    bcra: 10_000,
    vencimientos: 5_500,
    licitado: 4_200,
    tesoro: -1_300,
    otros_bcra: 250,
};

/** BCRA days of 2026-01-07; the Treasury variables 48-51 sum `tesoro` unless one of them has no figure for the day; var. 59 is `otros_bcra`. */
function bcraResponse(compra: number, tc: number, tesoro: number | null = -1_300, otros: number | null = 250) {
    const day = (valor: number) => [{ fecha: '2026-01-07', valor }];
    return {
        compraData: day(compra),
        tcData: day(tc),
        tesoroData: tesoro === null ? [day(0), day(0), [{ fecha: '2026-01-06', valor: 0 }], day(0)] : [day(tesoro), day(0), day(0), day(0)],
        otrosData: [otros === null ? [{ fecha: '2026-01-06', valor: 0 }] : day(otros)],
    };
}

describe('manually entered emision data', () => {
    beforeEach(() => {
        vi.resetModules();
        [...Object.values(db), ...Object.values(bcra), ...Object.values(database)].forEach(mock => mock.mockReset());
        db.getRawData.mockResolvedValue([MANUALLY_EDITED_ROW]);
    });

    it('is never included in the rows a sync writes back for an existing date', async () => {
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(12, 1_000));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        expect(db.saveRawData).toHaveBeenCalledWith('emision', [
            { fecha: '2026-01-07', compra_dolares: 12, tc: 1_000, bcra: 12_000, tesoro: -1_300, otros_bcra: 250 },
        ]);
        const [, writtenRows] = db.saveRawData.mock.calls[0];
        for (const row of writtenRows) {
            expect(Object.keys(row)).not.toContain('vencimientos');
            expect(Object.keys(row)).not.toContain('licitado');
        }
    });

    it('fills in the Treasury figure of a stored day once BCRA publishes it', async () => {
        db.getRawData.mockResolvedValue([{ ...MANUALLY_EDITED_ROW, tesoro: null }]);
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(10, 1_000));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        expect(db.saveRawData).toHaveBeenCalledWith('emision', [
            { fecha: '2026-01-07', compra_dolares: 10, tc: 1_000, bcra: 10_000, tesoro: -1_300, otros_bcra: 250 },
        ]);
    });

    it('fills in the other-operations figure (var. 59) of a stored day once BCRA publishes it', async () => {
        db.getRawData.mockResolvedValue([{ ...MANUALLY_EDITED_ROW, otros_bcra: null }]);
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(10, 1_000));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        expect(db.saveRawData).toHaveBeenCalledWith('emision', [
            { fecha: '2026-01-07', compra_dolares: 10, tc: 1_000, bcra: 10_000, tesoro: -1_300, otros_bcra: 250 },
        ]);
    });

    it('keeps the stored Treasury figure of a day BCRA no longer sends complete', async () => {
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(12, 1_000, null));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        expect(db.saveRawData).toHaveBeenCalledWith('emision', [
            { fecha: '2026-01-07', compra_dolares: 12, tc: 1_000, bcra: 12_000, otros_bcra: 250 },
        ]);
    });

    it('does not rewrite a day only because BCRA sent it without its complete Treasury figure', async () => {
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(10, 1_000, null));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        expect(db.saveRawData).not.toHaveBeenCalled();
    });

    it('reads stored empty Tesoro fields back as missing', async () => {
        db.getRawData.mockResolvedValue([{ fecha: '2026-01-07', compra_dolares: 10, tc: 1_000, bcra: 10_000, vencimientos: null, licitado: null, tesoro: null }]);
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(12, 1_000, null));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        const [, normalized] = db.replaceNormalizedData.mock.calls[0];
        expect(normalized[0]).toMatchObject({ Vencimientos: 0, Licitado: 0, Tesoro: null, 'Efecto Tesoro': null });
    });

    it('is left untouched when the BCRA values did not change', async () => {
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(10, 1_000));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        expect(db.saveRawData).not.toHaveBeenCalled();
    });

    it('is not reset to zero when the stored history cannot be read', async () => {
        db.getRawData.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }));
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(12, 1_000));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await expect(syncEmision()).rejects.toThrow('ECONNREFUSED');
        expect(db.saveRawData).not.toHaveBeenCalled();
        expect(db.replaceNormalizedData).not.toHaveBeenCalled();
    });

    it('leaves the manually entered fields missing for a new date instead of zero', async () => {
        db.getRawData.mockResolvedValue([]);
        bcra.fetchEmisionRaw.mockResolvedValue(bcraResponse(12, 1_000));
        const { syncEmision } = await import('@/lib/sync/tasks');

        await syncEmision();

        expect(db.saveRawData).toHaveBeenCalledWith('emision', [
            { fecha: '2026-01-07', compra_dolares: 12, tc: 1_000, bcra: 12_000, tesoro: -1_300, otros_bcra: 250 },
        ]);
    });
});
