import type { ChartDataRow } from '@/types';
import { aggregateByWeek, isWeekend } from './normalize/dates';
import { signedBarSeries, toPositiveNumber } from './normalize/numbers';

/** No flow at all; a missing Tesoro effect or total (days BCRA has not published) is no activity either. */
function hasNoActivity(row: ChartDataRow): boolean {
    return row.BCRA === 0 && row.CompraDolares === 0 && row.Licitaciones === 0 && !row['Efecto Tesoro'] && !row.TOTAL;
}

/** The stacked bars: the row key of each flow and the prefix of its sign series. */
const EMISION_BARS = [['BCRA', 'BCRA'], ['Licitaciones', 'Licitaciones'], ['Efecto Tesoro', 'EfectoTesoro'], ['Otros BCRA', 'OtrosBCRA']] as const;

/**
 * Weekly chart rows from the daily ones: each bar is the Monday-to-Sunday week's sum, split again by sign, and TC is the week's last value. The red line is drawn by the chart as the running sum of these bars.
 * Only days with a published total count, so the weeks never go past the publication cut.
 */
export function prepareEmisionChartData(rows: ChartDataRow[]): ChartDataRow[] {
    const published = rows
        .filter((row) => typeof row.TOTAL === 'number')
        .filter((row) => !hasNoActivity(row) || typeof row.iso_fecha !== 'string' || !isWeekend(row.iso_fecha))
        .sort((a, b) => String(a.iso_fecha ?? '').localeCompare(String(b.iso_fecha ?? '')))
        .map((row) => ({ ...row, TC: toPositiveNumber(row.TC) }));
    return aggregateByWeek(published, { sum: EMISION_BARS.map(([key]) => key), last: ['TC'] })
        .map((week) => ({
            ...week,
            ...Object.assign({}, ...EMISION_BARS.map(([key, prefix]) => signedBarSeries(prefix, week[key] as number | null))),
        }));
}
