import { describe, expect, it } from 'vitest';
import { newEmisionRow, updateEmisionCell, withEmisionTotals } from '../app/admin/admin-utils';
import type { EmisionAdminRow } from '@/types';

function loadedRow(TC: number | null): EmisionAdminRow {
    return { fecha: '25 NOV 26', TOTAL: 0, CompraDolares: 0, TC: TC as EmisionAdminRow['TC'], BCRA: 0, Vencimientos: 0, Licitado: 0, Licitaciones: 0, 'Resultado fiscal': 0 };
}

describe('admin emission TC', () => {
    it('shows a missing or zero TC as missing instead of 0', () => {
        expect(withEmisionTotals([loadedRow(null), loadedRow(0)]).map(row => row.TC)).toEqual(['-', '-']);
    });

    it('keeps a real TC', () => {
        expect(withEmisionTotals([loadedRow(1_400)])[0].TC).toBe(1_400);
    });

    it('starts a new row without a TC', () => {
        expect(newEmisionRow([]).TC).toBe('-');
    });

    it('shows a cleared or zero TC cell as missing and computes BCRA as 0', () => {
        for (const typed of ['', '0', '-']) {
            const edited = updateEmisionCell(withEmisionTotals([loadedRow(1_400)]), 0, 'TC', typed);
            expect(edited[0]).toMatchObject({ TC: '-', BCRA: 0 });
        }
    });

    it('lets a TC be typed next to the "-" placeholder of a missing TC', () => {
        for (const typed of ['-1.400', '1.400-']) {
            const edited = updateEmisionCell(withEmisionTotals([loadedRow(null)]), 0, 'TC', typed);
            expect(edited[0]).toMatchObject({ TC: 1_400 });
        }
    });

    it('reads a TC with es-AR decimals, as the table shows it', () => {
        for (const [typed, rate] of [['1.452,25', 1_452.25], ['1452,5', 1_452.5], ['1.452,667', 1_452.667]] as const) {
            expect(updateEmisionCell(withEmisionTotals([loadedRow(1_400)]), 0, 'TC', typed)[0].TC).toBe(rate);
        }
    });

    it('shows a non-finite TC as missing', () => {
        for (const typed of ['Infinity', '1e400']) {
            expect(updateEmisionCell(withEmisionTotals([loadedRow(1_400)]), 0, 'TC', typed)[0]).toMatchObject({ TC: '-', BCRA: 0 });
        }
    });

    it('reads es-AR decimals in the other typed amounts too', () => {
        const row = withEmisionTotals([{ ...loadedRow(1_000), fecha: '13 OCT 26' }]);
        expect(updateEmisionCell(row, 0, 'CompraDolares', '12,5')[0]).toMatchObject({ CompraDolares: 12.5, BCRA: 12_500 });
        expect(updateEmisionCell(row, 0, 'Licitado', '1.200,5')[0].Licitado).toBe(1_200.5);
        expect(updateEmisionCell(row, 0, 'Resultado fiscal', '-1.300,25')[0]['Resultado fiscal']).toBe(-1_300.25);
        expect(updateEmisionCell(row, 0, 'Resultado fiscal', '-')[0]['Resultado fiscal']).toBe('-');
    });
});
