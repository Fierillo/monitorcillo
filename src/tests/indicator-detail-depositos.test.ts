import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Indicator } from '@/types';

const storage = vi.hoisted(() => ({
    getIndicatorData: vi.fn(),
}));

vi.mock('../lib/db/client', () => ({ sql: { query: vi.fn(), transaction: vi.fn() } }));
vi.mock('../lib/db', () => ({ getRawData: vi.fn() }));
vi.mock('../lib/storage', () => storage);

import { getIndicatorDetailConfig } from '../lib/indicator-detail-configs';

const depositosIndicator: Indicator = {
    id: 'depositos-prestamos',
    fecha: 'OCT 26',
    fuente: 'BCRA',
    indicador: 'Depósitos y préstamos',
    referencia: '% PBI',
    dato: '20%',
};

describe('Depósitos y préstamos indicator detail config', () => {
    afterEach(() => vi.useRealTimers());

    it('still marks the Argentine current month as preliminary at 22:00 on its last day, when UTC is already next month', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-11-01T01:00:00Z'));
        storage.getIndicatorData.mockResolvedValue([
            { fecha: 'SEP 26', iso_fecha: '2026-09-01', depositosTotalPbi: 19, moraIrregularPct: 1 },
            { fecha: 'OCT 26', iso_fecha: '2026-10-01', depositosTotalPbi: 20, moraIrregularPct: 1 },
        ]);

        const config = await getIndicatorDetailConfig(depositosIndicator);
        expect(config?.data.map(row => row.preliminary)).toEqual([false, true]);
    });
});
