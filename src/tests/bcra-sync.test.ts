import { describe, expect, it } from 'vitest';
import { buildEmissionRows } from '../lib/sync/bcra';

const NO_TREASURY_OPERATIONS = [48, 49, 50, 51].map(() => [{ fecha: '2026-01-02', valor: 0 }]);
const NO_OTHER_OPERATIONS = [[{ fecha: '2026-01-02', valor: 0 }]];

describe('buildEmissionRows', () => {
    it('combines purchases with exchange rates', () => {
        expect(buildEmissionRows(
            [{ fecha: '2026-01-02', valor: 2 }],
            [{ fecha: '2026-01-02', valor: 1_000 }],
            NO_TREASURY_OPERATIONS,
            NO_OTHER_OPERATIONS,
        )).toEqual([{ fecha: '2026-01-02', compra_dolares: 2, tc: 1_000, bcra: 2_000, tesoro: 0, otros_bcra: 0 }]);
    });

    it('adds the Treasury operations (vars. 48-51) of each day and leaves a day without all four unset, never 0', () => {
        const days = ['2026-11-30', '2026-12-01'];
        const tesoro = [[-288_158, 0], [0, 0], [0, 0], [-876_681, 91_685]].map(([first, second], index) =>
            index === 2 ? [{ fecha: days[0], valor: first }] : [{ fecha: days[0], valor: first }, { fecha: days[1], valor: second }]);

        expect(buildEmissionRows(
            days.map(fecha => ({ fecha, valor: 1 })),
            days.map(fecha => ({ fecha, valor: 1_000 })),
            tesoro,
            [days.map(fecha => ({ fecha, valor: 7 }))],
        )).toEqual([
            { fecha: '2026-11-30', compra_dolares: 1, tc: 1_000, bcra: 1_000, tesoro: -1_164_839, otros_bcra: 7 },
            { fecha: '2026-12-01', compra_dolares: 1, tc: 1_000, bcra: 1_000, otros_bcra: 7 },
        ]);
    });

    it('keeps the other BCRA operations (var. 59) apart from the Treasury sum and leaves a day without them unset, never 0', () => {
        expect(buildEmissionRows(
            ['2026-11-30', '2026-12-01'].map(fecha => ({ fecha, valor: 1 })),
            ['2026-11-30', '2026-12-01'].map(fecha => ({ fecha, valor: 1_000 })),
            NO_TREASURY_OPERATIONS.map(() => [{ fecha: '2026-11-30', valor: 5 }, { fecha: '2026-12-01', valor: 5 }]),
            [[{ fecha: '2026-11-30', valor: 2_461_167 }]],
        )).toEqual([
            { fecha: '2026-11-30', compra_dolares: 1, tc: 1_000, bcra: 1_000, tesoro: 20, otros_bcra: 2_461_167 },
            { fecha: '2026-12-01', compra_dolares: 1, tc: 1_000, bcra: 1_000, tesoro: 20 },
        ]);
    });

    it('rejects an empty Treasury variable before persistence', () => {
        expect(() => buildEmissionRows(
            [{ fecha: '2026-01-02', valor: 2 }],
            [{ fecha: '2026-01-02', valor: 1_000 }],
            [[{ fecha: '2026-01-02', valor: 1 }], [], [{ fecha: '2026-01-02', valor: 1 }], [{ fecha: '2026-01-02', valor: 1 }]],
            NO_OTHER_OPERATIONS,
        )).toThrow('BCRA variable 49 returned no observations');
    });

    it('rejects an empty var. 59 before persistence', () => {
        expect(() => buildEmissionRows(
            [{ fecha: '2026-01-02', valor: 2 }],
            [{ fecha: '2026-01-02', valor: 1_000 }],
            NO_TREASURY_OPERATIONS,
            [[]],
        )).toThrow('BCRA variable 59 returned no observations');
    });

    it('rejects a partial exchange-rate response before persistence', () => {
        expect(() => buildEmissionRows(
            [{ fecha: '2026-01-02', valor: 2 }],
            [],
            NO_TREASURY_OPERATIONS,
            NO_OTHER_OPERATIONS,
        )).toThrow('BCRA variable 4 returned no exchange rates');
    });

    it('rejects purchases without a matching exchange rate', () => {
        expect(() => buildEmissionRows(
            [{ fecha: '2026-01-02', valor: 2 }],
            [{ fecha: '2026-01-03', valor: 1_000 }],
            NO_TREASURY_OPERATIONS,
            NO_OTHER_OPERATIONS,
        )).toThrow('Missing BCRA exchange rates for 2026-01-02');
    });
});

describe('buildEmissionRows with bank reserves (var. 19)', () => {
    const days = ['2026-12-01', '2026-12-02'];
    const compras = days.map(fecha => ({ fecha, valor: 1 }));
    const tc = days.map(fecha => ({ fecha, valor: 1_000 }));
    const tesoro = [48, 49, 50, 51].map(() => days.map(fecha => ({ fecha, valor: 0 })));
    const otros = [days.map(fecha => ({ fecha, valor: 0 }))];

    it('stores the reserves stock of each day that has var. 19 and leaves a day without it unset, never 0', () => {
        expect(buildEmissionRows(compras, tc, tesoro, otros, [{ fecha: '2026-12-01', valor: 5_000 }])).toEqual([
            { fecha: '2026-12-01', compra_dolares: 1, tc: 1_000, bcra: 1_000, tesoro: 0, otros_bcra: 0, encajes: 5_000 },
            { fecha: '2026-12-02', compra_dolares: 1, tc: 1_000, bcra: 1_000, tesoro: 0, otros_bcra: 0 },
        ]);
    });

    it('keeps building the rows when var. 19 has no observations at all', () => {
        expect(buildEmissionRows(compras, tc, tesoro, otros, [])).toEqual(days.map(fecha => (
            { fecha, compra_dolares: 1, tc: 1_000, bcra: 1_000, tesoro: 0, otros_bcra: 0 }
        )));
    });
});
