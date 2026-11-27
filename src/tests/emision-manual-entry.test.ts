import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmisionAdminRow } from '@/types';

const db = vi.hoisted(() => ({ getRawData: vi.fn(), saveRawData: vi.fn(), replaceNormalizedData: vi.fn() }));

vi.mock('@/lib/db/client', () => ({ sql: { query: vi.fn(), transaction: vi.fn() } }));
vi.mock('@/lib/db', () => ({ default: db }));

import { applyManualEmisionRows } from '@/lib/emision-manual-entry';

function adminRow(TC: EmisionAdminRow['TC']): EmisionAdminRow {
    return { fecha: '25 NOV 26', iso_fecha: '2026-11-25', TOTAL: 0, CompraDolares: 0, TC, BCRA: 0, Vencimientos: 0, Licitado: 0, Licitaciones: 0, 'Resultado fiscal': 0 };
}

function storedRow(tc: number | null) {
    return { fecha: '2026-11-25', compra_dolares: 0, tc, bcra: 0, vencimientos: 0, licitado: 0, resultado_fiscal: 0 };
}

describe('applyManualEmisionRows exchange rate', () => {
    beforeEach(() => Object.values(db).forEach(mock => mock.mockReset()));

    it('stores a TC of 0 as missing, so a day without a rate is not saved as rate 0', async () => {
        db.getRawData.mockResolvedValue([storedRow(null)]);

        await applyManualEmisionRows([adminRow(0)]);

        expect(db.saveRawData).not.toHaveBeenCalled();
    });

    it('clears a TC of 0 stored by earlier saves', async () => {
        db.getRawData.mockResolvedValue([storedRow(0)]);

        await applyManualEmisionRows([adminRow(0)]);

        expect(db.saveRawData).toHaveBeenCalledWith('emision', [{ fecha: '2026-11-25', tc: null }]);
    });

    it('keeps a real TC', async () => {
        db.getRawData.mockResolvedValue([storedRow(null)]);

        await applyManualEmisionRows([adminRow(1_400)]);

        expect(db.saveRawData).toHaveBeenCalledWith('emision', [{ fecha: '2026-11-25', tc: 1_400 }]);
    });
});
