import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetchTextFromUrl: vi.fn(), fetchTimeSeries: vi.fn() }));
vi.mock('@/lib/sync/http-client', () => ({ fetchTextFromUrl: mocks.fetchTextFromUrl }));
vi.mock('@/lib/sync/time-series-client', () => ({ fetchTimeSeries: mocks.fetchTimeSeries }));

import { fetchAnnualPbiUsdMillions, parseWorldBankGdpUsdMillions } from '../lib/pbi-usd-source';

describe('parseWorldBankGdpUsdMillions', () => {
    it('keeps annual GDP from 1992 in millions of USD', () => {
        const values = parseWorldBankGdpUsdMillions([
            { page: 1 },
            [
                { date: '1991', value: 189_719_984_268 },
                { date: '1992', value: 228_778_917_308.17 },
                { date: '2004', value: 164_657_930_452.787 },
                { date: '2025', value: null },
            ],
        ]);

        expect([...values.entries()]).toEqual([
            ['1992-01-01', 228778.91730817],
            ['2004-01-01', 164657.930452787],
        ]);
    });
});

describe('fetchAnnualPbiUsdMillions', () => {
    beforeEach(() => Object.values(mocks).forEach(mock => mock.mockReset()));

    it('prefers INDEC over the World Bank from 2004 on, sorted by fecha', async () => {
        mocks.fetchTextFromUrl.mockResolvedValue(JSON.stringify([{ page: 1 }, [{ date: '2004', value: 150_000_000_000 }, { date: '1992', value: 200_000_000_000 }]]));
        mocks.fetchTimeSeries.mockResolvedValue({ data: [['2003-01-01', 999], ['2004-04-01', 170000], ['2004-01-01', 160000]] });

        expect([...await fetchAnnualPbiUsdMillions()]).toEqual([
            ['1992-01-01', 200000],
            ['2004-01-01', 160000],
            ['2004-04-01', 170000],
        ]);
    });

    it('fails when neither source has an observation', async () => {
        mocks.fetchTextFromUrl.mockResolvedValue(JSON.stringify([{ page: 1 }, []]));
        mocks.fetchTimeSeries.mockResolvedValue({ data: [] });

        await expect(fetchAnnualPbiUsdMillions()).rejects.toThrow('Failed to build USD GDP series from 1992');
    });
});
