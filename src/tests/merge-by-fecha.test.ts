import { describe, expect, it } from 'vitest';
import { mergeByFecha } from '../lib/sync/merge-raw';

type Row = { fecha: string; a?: number | null; b?: number | null };

describe('mergeByFecha', () => {
    it('joins row sets by fecha, field by field, sorted by fecha', () => {
        const merged = mergeByFecha<Row>(
            [{ fecha: '2026-02-01', a: 2 }, { fecha: '2026-01-01', a: 1 }],
            [{ fecha: '2026-01-01', b: 10 }, { fecha: '2026-03-01', b: 30 }],
        );

        expect(merged).toEqual([
            { fecha: '2026-01-01', a: 1, b: 10 },
            { fecha: '2026-02-01', a: 2 },
            { fecha: '2026-03-01', b: 30 },
        ]);
    });

    it('lets a later set win over an earlier one for the same field', () => {
        expect(mergeByFecha<Row>([{ fecha: '2026-01-01', a: 1 }], [{ fecha: '2026-01-01', a: 2 }], [{ fecha: '2026-01-01', a: 3 }]))
            .toEqual([{ fecha: '2026-01-01', a: 3 }]);
    });

    it('lets the last duplicate within one set win', () => {
        expect(mergeByFecha<Row>([{ fecha: '2026-01-01', a: 1 }, { fecha: '2026-01-01', a: 2 }])).toEqual([{ fecha: '2026-01-01', a: 2 }]);
    });

    it('never overwrites a present value with an absent one', () => {
        expect(mergeByFecha<Row>([{ fecha: '2026-01-01', a: 1, b: 2 }], [{ fecha: '2026-01-01', a: null, b: undefined }]))
            .toEqual([{ fecha: '2026-01-01', a: 1, b: 2 }]);
    });

    it('keeps the absent fields of a row first seen in a later set', () => {
        expect(mergeByFecha<Row>([], [{ fecha: '2026-01-01', a: null, b: 2 }])).toEqual([{ fecha: '2026-01-01', a: null, b: 2 }]);
    });

    it('does not mutate its inputs', () => {
        const first = [{ fecha: '2026-01-01', a: 1 }];
        mergeByFecha<Row>(first, [{ fecha: '2026-01-01', a: 2 }]);
        expect(first).toEqual([{ fecha: '2026-01-01', a: 1 }]);
    });
});
