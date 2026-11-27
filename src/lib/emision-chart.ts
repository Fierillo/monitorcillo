import type { ChartDataRow } from '@/types';
import { isWeekend } from './normalize/dates';
import { toPositiveNumber } from './normalize/numbers';

function hasNoActivity(row: ChartDataRow): boolean {
    return row.BCRA === 0 && row.CompraDolares === 0 && row.Licitaciones === 0 && row['Resultado fiscal'] === 0 && row.TOTAL === 0;
}

export function prepareEmisionChartData(rows: ChartDataRow[]): ChartDataRow[] {
    return [...rows]
        .sort((a, b) => String(a.iso_fecha ?? '').localeCompare(String(b.iso_fecha ?? '')))
        .map((row) => ({ ...row, TC: toPositiveNumber(row.TC) }))
        .filter((row) => !hasNoActivity(row) || typeof row.iso_fecha !== 'string' || !isWeekend(row.iso_fecha));
}
