import type { BcraVariableRow, EmisionNormalizedRow, EmisionRawRow } from '@/types';
import { isoToFecha, nextBusinessDay } from './dates';
import { signedBarSeries, toNullableNumber, toNumber, toPositiveNumber } from './numbers';

/** One day of the emission chart: its YYYY-MM-DD date and the flows that move the red line. */
type EmisionFlows = { fecha: string; bcra: number; licitaciones: number; tesoro: number | null; otros: number | null };
type EmisionTotals = { efectoTesoro: number | null; total: number | null; acumulado: number | null };

/**
 * Tesoro effect, daily total and red line of each day, whatever order the days come in (the results keep that order).
 * The red line is the running sum of the four bars: BCRA, Licitaciones, Efecto Tesoro and Otros BCRA (the BCRA's own operations, var. 59).
 * Licitaciones counts each auction on its own day, when it is announced. BCRA's Treasury figure (vars. 48-51) holds the auction's
 * cash when it settles, two business days later (or the next day BCRA published, when that one is a holiday), so the Tesoro effect
 * nets the auction out there and it is counted once. The red line stops at the last day with both Treasury and Otros data (BCRA publishes
 * them together), so a published value never changes when BCRA catches up; days without Treasury data have no Tesoro effect (null, not 0).
 */
export function emisionTotals(days: EmisionFlows[]): EmisionTotals[] {
    const order = days.map((_, index) => index).sort((a, b) => dayOrder(days[a], days[b]));
    const totals = totalsInDateOrder(order.map(index => days[index]));
    const aligned = new Array<EmisionTotals>(days.length);
    order.forEach((index, position) => { aligned[index] = totals[position]; });
    return aligned;
}

/** Not, e.g., a date still being typed in the admin. */
function isDay(fecha: string): boolean {
    return !Number.isNaN(Date.parse(`${fecha}T12:00:00Z`));
}

/** Real days by date, then the days that are not real ones (kept in the order they came), so those do not move the running sum of the real ones. */
function dayOrder(a: EmisionFlows, b: EmisionFlows): number {
    if (isDay(a.fecha) !== isDay(b.fecha)) return isDay(a.fecha) ? -1 : 1;
    return isDay(a.fecha) ? a.fecha.localeCompare(b.fecha) : 0;
}

function totalsInDateOrder(days: EmisionFlows[]): EmisionTotals[] {
    const datesWith = (key: 'tesoro' | 'otros') => days.filter(day => day[key] !== null && isDay(day.fecha)).map(day => day.fecha);
    const tesoroDates = datesWith('tesoro');
    const otrosDates = datesWith('otros');
    const lastTesoroDate = tesoroDates[tesoroDates.length - 1];
    const lastOtrosDate = otrosDates[otrosDates.length - 1];
    const lastPublishedDate = lastTesoroDate !== undefined && lastOtrosDate !== undefined ? (lastTesoroDate < lastOtrosDate ? lastTesoroDate : lastOtrosDate) : undefined;
    const settledByDate = new Map<string, number>();
    for (const day of days) {
        if (day.licitaciones === 0 || !isDay(day.fecha)) continue;
        const due = nextBusinessDay(nextBusinessDay(day.fecha));
        const settled = tesoroDates.find(date => date >= due);
        if (settled) settledByDate.set(settled, (settledByDate.get(settled) ?? 0) + day.licitaciones);
    }

    let acumulado = 0;
    return days.map((day) => {
        const efectoTesoro = day.tesoro === null ? null : day.tesoro - (settledByDate.get(day.fecha) ?? 0);
        const total = day.bcra + day.licitaciones + (efectoTesoro ?? 0) + (day.otros ?? 0);
        acumulado += total;
        const published = lastPublishedDate !== undefined && isDay(day.fecha) && day.fecha <= lastPublishedDate;
        return { efectoTesoro, total: published ? total : null, acumulado: published ? acumulado : null };
    });
}

export function normalizeEmision(rawData: EmisionRawRow[], tcData: BcraVariableRow[] = []): EmisionNormalizedRow[] {
    const tcByFecha = new Map(tcData.map((row) => [row.fecha, row.valor]));
    const byFecha = new Map(rawData.map((row) => [row.fecha, row]));
    const days = Array.from(byFecha.values())
        .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
        .map((row) => {
            const tc = toPositiveNumber(row.tc ?? tcByFecha.get(row.fecha) ?? null);
            const compraDolares = toNumber(row.compra_dolares ?? row.valor);
            const vencimientos = toNumber(row.vencimientos);
            const licitado = toNumber(row.licitado);
            return {
                fecha: row.fecha,
                tc,
                compraDolares,
                bcra: toNullableNumber(row.bcra ?? null) ?? (tc == null ? 0 : compraDolares * tc),
                vencimientos,
                licitado,
                licitaciones: vencimientos - licitado,
                tesoro: toNullableNumber(row.tesoro ?? null),
                otros: toNullableNumber(row.otros_bcra ?? null),
                encajes: toNullableNumber(row.encajes ?? null),
            };
        });
    const totals = emisionTotals(days);

    return days.map((day, index) => {
        const { bcra, licitaciones } = day;
        const { efectoTesoro, total, acumulado } = totals[index];
        const { otros } = day;
        return {
            fecha: isoToFecha(day.fecha),
            iso_fecha: day.fecha,
            BCRA: bcra,
            ...signedBarSeries('BCRA', bcra),
            TC: day.tc,
            CompraDolares: day.compraDolares,
            Vencimientos: day.vencimientos,
            Licitado: day.licitado,
            Licitaciones: licitaciones,
            ...signedBarSeries('Licitaciones', licitaciones),
            Tesoro: day.tesoro,
            'Efecto Tesoro': efectoTesoro,
            ...signedBarSeries('EfectoTesoro', efectoTesoro),
            'Otros BCRA': otros,
            ...signedBarSeries('OtrosBCRA', otros),
            TOTAL: total,
            ACUMULADO: acumulado,
            Encajes: day.encajes,
        };
    });
}
