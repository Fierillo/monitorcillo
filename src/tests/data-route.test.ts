import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetRateLimits } from '../lib/rate-limit';
import type { EmisionRawRow } from '@/types';
import { updateEmisionCell, withEmisionTotals } from '../app/admin/admin-utils';
import { normalizeEmision } from '../lib/normalize/emision';

const mocks = vi.hoisted(() => ({
    getIndicators: vi.fn(),
    getNormalizedData: vi.fn(),
    isAuthenticated: vi.fn(),
    getRawData: vi.fn(),
    saveRawData: vi.fn(),
    replaceNormalizedData: vi.fn(),
    saveIndicators: vi.fn(),
}));

vi.mock('@/lib/indicators', () => ({ getIndicators: mocks.getIndicators, saveIndicators: mocks.saveIndicators }));
vi.mock('@/lib/auth', () => ({ isAuthenticated: mocks.isAuthenticated }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/db', () => ({
    default: {
        getNormalizedData: mocks.getNormalizedData,
        getRawData: mocks.getRawData,
        saveRawData: mocks.saveRawData,
        replaceNormalizedData: mocks.replaceNormalizedData,
    },
}));

import { GET, POST } from '../app/api/data/route';

function dataRequest(type?: string, ip = '203.0.113.20'): Request {
    const url = new URL('http://localhost/api/data');
    if (type) url.searchParams.set('type', type);
    return new Request(url, { headers: { 'x-real-ip': ip } });
}

function emisionRequest(data: unknown[], ip = '203.0.113.30'): Request {
    return new Request('http://localhost/api/data', {
        method: 'POST',
        headers: { 'x-real-ip': ip, 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'emision', data }),
    });
}

function storedEmision(row: Partial<EmisionRawRow>): EmisionRawRow {
    return { fecha: '2026-01-01', compra_dolares: 10, tc: 1000, bcra: 5, vencimientos: null, licitado: null, tesoro: null, ...row } as EmisionRawRow;
}

beforeEach(() => {
    resetRateLimits();
    Object.values(mocks).forEach(mock => mock.mockReset());
    mocks.isAuthenticated.mockResolvedValue(true);
    mocks.getRawData.mockResolvedValue([]);
    mocks.saveRawData.mockResolvedValue(undefined);
    mocks.replaceNormalizedData.mockResolvedValue(undefined);
});

describe('GET /api/data', () => {
    it('does not let arbitrary type values open fresh rate-limit buckets', async () => {
        mocks.getIndicators.mockResolvedValue([]);
        for (let i = 0; i < 30; i += 1) {
            expect((await GET(dataRequest(`junk-${i}`, '203.0.113.99'))).status).toBe(200);
        }

        expect((await GET(dataRequest('junk-final', '203.0.113.99'))).status).toBe(429);
        expect((await GET(dataRequest(undefined, '203.0.113.99'))).status).toBe(429);
    });

    it('answers with the catalog when the database responds', async () => {
        mocks.getIndicators.mockResolvedValue([{ id: 'icg', dato: '2,41' }]);

        const response = await GET(dataRequest());

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual([{ id: 'icg', dato: '2,41' }]);
    });

    it('answers 503 instead of an empty catalog when the database is unreachable', async () => {
        mocks.getIndicators.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }));

        const response = await GET(dataRequest());

        expect(response.status).toBe(503);
        await expect(response.json()).resolves.toEqual({ error: 'Indicator data is temporarily unavailable. The database could not be reached.' });
    });

    it('answers 503 instead of an empty series when the database is unreachable', async () => {
        mocks.getNormalizedData.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }));

        const response = await GET(dataRequest('emision'));

        expect(response.status).toBe(503);
    });
});

describe('POST /api/data with manual Emision rows', () => {
    it('saves calculated maturities on new dates without rewriting loaded historical maturities', async () => {
        const stored = [
            storedEmision({ fecha: '2026-10-13', vencimientos: 5_555, licitado: 6_000 }),
            storedEmision({ fecha: '2026-10-14', vencimientos: 0, licitado: 6_000 }),
        ];
        mocks.getRawData.mockResolvedValue(stored);
        const rows = withEmisionTotals(normalizeEmision(stored).map(row => ({ ...row, TC: row.TC ?? 0 })));
        const edited = updateEmisionCell(rows, 1, 'Rollover', '120');

        const response = await POST(emisionRequest(edited));

        expect(response.status).toBe(200);
        expect(mocks.saveRawData).toHaveBeenCalledWith('emision', [expect.objectContaining({ fecha: '2026-10-14', vencimientos: 5_000 })]);
        expect(mocks.saveRawData.mock.calls[0][1][0]).not.toHaveProperty('rollover');
        expect(rows[0].Vencimientos).toBe(5_555);
    });
    it('never rewrites the manual fields of a row the editor did not change, nor the BCRA figures it shows', async () => {
        mocks.getRawData.mockResolvedValue([storedEmision({ vencimientos: 500, licitado: 300, tesoro: -100, otros_bcra: -50 })]);

        await POST(emisionRequest([{ iso_fecha: '2026-01-01', CompraDolares: 42, Tesoro: 7, 'Efecto Tesoro': 7, 'Otros BCRA': 9 }]));

        const [, savedRows] = mocks.saveRawData.mock.calls[0];
        expect(savedRows).toEqual([{ fecha: '2026-01-01', compra_dolares: 42 }]);
    });

    it('stores an explicit zero typed over an empty manual field', async () => {
        mocks.getRawData.mockResolvedValue([storedEmision({ vencimientos: null })]);

        await POST(emisionRequest([{ iso_fecha: '2026-01-01', Vencimientos: 0 }]));

        const [, savedRows] = mocks.saveRawData.mock.calls[0];
        expect(savedRows).toEqual([{ fecha: '2026-01-01', vencimientos: 0 }]);
    });

    it('clears a manual field emptied in the editor instead of storing a NaN', async () => {
        mocks.getRawData.mockResolvedValue([storedEmision({ licitado: 700 })]);

        await POST(emisionRequest([{ iso_fecha: '2026-01-01', Licitado: '-' }]));

        const [, savedRows] = mocks.saveRawData.mock.calls[0];
        expect(savedRows).toEqual([{ fecha: '2026-01-01', licitado: null }]);
    });

    it('leaves an already empty manual field untouched', async () => {
        mocks.getRawData.mockResolvedValue([storedEmision({ licitado: null })]);

        await POST(emisionRequest([{ iso_fecha: '2026-01-01', Licitado: '-' }]));

        expect(mocks.saveRawData).not.toHaveBeenCalled();
    });

    it('reports the rows it discarded instead of claiming a clean save', async () => {
        const response = await POST(emisionRequest([
            { iso_fecha: '2026-01-01', Vencimientos: 10 },
            { fecha: 'no es una fecha', Vencimientos: 20 },
        ]));

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ success: true, updated: 1, skipped: ['no es una fecha'] });
    });
});

describe('POST /api/data failure reporting', () => {
    it('answers 503 when the database is unreachable, not 400', async () => {
        mocks.getRawData.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:5432'), { code: 'ECONNREFUSED' }));

        const response = await POST(emisionRequest([{ iso_fecha: '2026-01-01', Vencimientos: 10 }]));

        expect(response.status).toBe(503);
        expect(mocks.saveRawData).not.toHaveBeenCalled();
    });

    it('does not leak the internal database error to the client', async () => {
        mocks.getRawData.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.1:5432'));

        const response = await POST(emisionRequest([{ iso_fecha: '2026-01-01', Vencimientos: 10 }]));

        await expect(response.json()).resolves.not.toHaveProperty('error', expect.stringContaining('10.0.0.1'));
    });

    it('rejects POST bodies larger than 1 MB with 413', async () => {
        const big = JSON.stringify({ type: 'emision', data: [{ iso_fecha: '2026-01-01', pad: 'x'.repeat(1024 * 1024) }] });
        const declared = await POST(new Request('http://localhost/api/data', {
            method: 'POST',
            headers: { 'x-real-ip': '203.0.113.70', 'content-type': 'application/json', 'content-length': String(big.length) },
            body: big,
        }));
        const undeclared = await POST(new Request('http://localhost/api/data', {
            method: 'POST',
            headers: { 'x-real-ip': '203.0.113.71', 'content-type': 'application/json' },
            body: big,
        }));

        expect(declared.status).toBe(413);
        expect(undeclared.status).toBe(413);
        expect(mocks.saveRawData).not.toHaveBeenCalled();
    });

    it('rejects payloads with too many rows with 413', async () => {
        const catalog = await POST(new Request('http://localhost/api/data', {
            method: 'POST',
            headers: { 'x-real-ip': '203.0.113.72', 'content-type': 'application/json' },
            body: JSON.stringify(Array.from({ length: 201 }, (_, i) => ({ id: `x${i}` }))),
        }));
        const emision = await POST(emisionRequest(Array.from({ length: 5001 }, () => ({})), '203.0.113.73'));

        expect(catalog.status).toBe(413);
        expect(emision.status).toBe(413);
        expect(mocks.saveIndicators).not.toHaveBeenCalled();
        expect(mocks.saveRawData).not.toHaveBeenCalled();
    });

    it('still answers 400 when the payload itself is invalid', async () => {
        const response = await POST(new Request('http://localhost/api/data', {
            method: 'POST',
            headers: { 'x-real-ip': '203.0.113.31', 'content-type': 'application/json' },
            body: JSON.stringify({ type: 'otra cosa' }),
        }));

        expect(response.status).toBe(400);
    });
});
