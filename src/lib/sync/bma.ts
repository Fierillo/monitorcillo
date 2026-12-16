import type { BcraVariableRow, BmaRawRow } from '@/types';
import { argentinaToday } from '../normalize/dates';
import { buildMonthlyPbiSeries } from '../pbi-source';
import { fetchBcraVariable } from './bcra';
import { fetchEmaeWorkbookRows, fetchPbiAnchorRows, fetchIpcNucleoSeries } from './cache';
import { mergeByFecha } from './merge-raw';
import { emaeDesestacionalizadoMap, seriesValueMap, valueAtOrBefore } from './series';

function bcraSeriesRows(items: BcraVariableRow[], field: Exclude<keyof BmaRawRow, 'fecha'>): BmaRawRow[] {
    return items.flatMap(item => item?.fecha ? [{ fecha: item.fecha, [field]: item.valor == null ? null : Number(item.valor) }] : []);
}

export async function fetchBmaRaw(): Promise<BmaRawRow[]> {
    const toDate = argentinaToday();
    const fromDate = '2017-01-01';

    const [baseMonetaria, pases, leliq, lefi, otros, depositosGobierno, pbiAnchors, emae, ipc] = await Promise.all([
        fetchBcraVariable(15, fromDate, toDate),
        fetchBcraVariable(152, fromDate, toDate),
        fetchBcraVariable(155, fromDate, toDate),
        fetchBcraVariable(196, fromDate, toDate),
        fetchBcraVariable(198, fromDate, toDate),
        fetchBcraVariable(1264, fromDate, toDate),
        fetchPbiAnchorRows(),
        fetchEmaeWorkbookRows(),
        fetchIpcNucleoSeries(),
    ]);

    const bcraRows = mergeByFecha<BmaRawRow>(
        bcraSeriesRows(baseMonetaria, 'base_monetaria'),
        bcraSeriesRows(pases, 'pases'),
        bcraSeriesRows(leliq, 'leliq'),
        bcraSeriesRows(lefi, 'lefi'),
        bcraSeriesRows(otros, 'otros'),
        bcraSeriesRows(depositosGobierno, 'depositos_tesoro'),
    );

    const monthPrefixes = new Set(bcraRows.map(row => row.fecha.slice(0, 7)));
    const firstOfMonthDates = Array.from(monthPrefixes).map(monthPrefix => `${monthPrefix}-01`);
    const pbiByFecha = buildMonthlyPbiSeries(pbiAnchors, emae, firstOfMonthDates);
    const emaeByFecha = emaeDesestacionalizadoMap(emae);
    const ipcByFecha = seriesValueMap(ipc.data || []);

    const macroRows = firstOfMonthDates.flatMap(fecha => {
        const values = Object.entries({
            pbi_trimestral: pbiByFecha.get(fecha),
            emae_desestacionalizado: emaeByFecha.get(fecha),
            ipc_nucleo: valueAtOrBefore(ipcByFecha, fecha),
        }).filter(([, value]) => value != null);
        return values.length > 0 ? [{ fecha, ...Object.fromEntries(values) }] : [];
    });

    return mergeByFecha<BmaRawRow>(bcraRows, macroRows);
}
