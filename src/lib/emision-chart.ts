import type { ChartDataRow } from '@/types';
import { aggregateByWeek, isWeekend, ISO_DATE, weekStart } from './normalize/dates';
import { signedBarSeries, toPositiveNumber } from './normalize/numbers';

/** No flow at all; a missing Tesoro effect or total (days BCRA has not published) is no activity either. */
function hasNoActivity(row: ChartDataRow): boolean {
    return row.BCRA === 0 && row.CompraDolares === 0 && row.Licitaciones === 0 && !row['Efecto Tesoro'] && !row.TOTAL;
}

/** Days whose Tesoro effect, Otros BCRA and total are not published yet, so their week is preliminary. */
function isPending(row: ChartDataRow): boolean {
    return typeof row.TOTAL !== 'number';
}

/**
 * Weekly change of the bank reserves stock (BCRA var. 19), by Monday of each week, over every daily row.
 * Each day with a stock adds its change against the previous stock; the first stock counts 0. Days without a stock are skipped, and a week with no stock at all has no entry.
 */
function weeklyReservesChange(rows: ChartDataRow[]): Map<string, number | null> {
    const changes = new Map<string, number | null>();
    let previous: number | null = null;
    const sorted = rows.filter(row => ISO_DATE.test(String(row.iso_fecha))).sort((a, b) => String(a.iso_fecha).localeCompare(String(b.iso_fecha)));
    for (const row of sorted) {
        const week = weekStart(String(row.iso_fecha));
        const stock = typeof row.Encajes === 'number' && Number.isFinite(row.Encajes) ? row.Encajes : null;
        // Reserves are a stock: days without a figure (holidays, weekends) add nothing, and the next day compares against the last known stock.
        if (stock === null) continue;
        changes.set(week, (changes.get(week) ?? 0) + (previous === null ? 0 : stock - previous));
        previous = stock;
    }
    return changes;
}

/** The stacked bars: the row key of each flow and the prefix of its sign series. */
const EMISION_BARS = [['BCRA', 'BCRA'], ['Licitaciones', 'Licitaciones'], ['Efecto Tesoro', 'EfectoTesoro'], ['Otros BCRA', 'OtrosBCRA']] as const;

/**
 * Weekly chart rows from the daily ones: each bar is the Monday-to-Sunday week's sum, split again by sign, and TC is the week's last value. The red line is drawn by the chart as the running sum of these bars.
 * Days past the publication cut count with the flows they already have (BCRA, Licitaciones), and a week with any of them is preliminary.
 * Inactive weekends are left out; a pending day without activity counts only inside a week that already draws a bar, so it never draws a preliminary week on its own.
 */
export function prepareEmisionChartData(rows: ChartDataRow[]): ChartDataRow[] {
    const reservesChange = weeklyReservesChange(rows);
    const isInactiveWeekend = (row: ChartDataRow) => hasNoActivity(row) && typeof row.iso_fecha === 'string' && isWeekend(row.iso_fecha);
    const isQuietPending = (row: ChartDataRow) => hasNoActivity(row) && isPending(row);
    const days = rows
        .filter((row) => !isInactiveWeekend(row))
        .sort((a, b) => String(a.iso_fecha ?? '').localeCompare(String(b.iso_fecha ?? '')))
        .map((row) => ({ ...row, TC: toPositiveNumber(row.TC), pending: isPending(row) ? 1 : 0, drawn: isQuietPending(row) ? 0 : 1 }));
    return aggregateByWeek(days, { sum: [...EMISION_BARS.map(([key]) => key), 'pending', 'drawn'], last: ['TC'] })
        .filter(({ drawn }) => Number(drawn) > 0)
        .map((week) => {
            const reserves = reservesChange.get(weekStart(String(week.iso_fecha))) ?? null;
            return {
                ...Object.fromEntries(Object.entries(week).filter(([key]) => key !== 'pending' && key !== 'drawn')),
                preliminary: Number(week.pending) > 0,
                varEncajes: reserves,
                ...Object.assign({}, ...EMISION_BARS.map(([key, prefix]) => signedBarSeries(prefix, week[key] as number | null))),
                // Rising reserves absorb pesos and falling reserves release them, so the bar carries the opposite sign.
                ...signedBarSeries('Encajes', reserves === null || reserves === 0 ? reserves : -reserves),
            };
        });
}
