import type { EmisionRawRow, IndicatorType, NormalizedDataRow, RawDataByType, SyncResult, SyncRunReport } from '@/types';
import { getRawData, replaceNormalizedData, saveIndicatorPublication, saveIndicatorsCatalog, saveRawData } from '../db';
import { buildCurrentIndicatorsCatalog } from '../catalog-service';
import { argentinaToday, fechaToISO, normalizeBalanza, normalizeBma, normalizeDepositosPrestamos, normalizeDeuda, normalizeEmae, normalizeEmision, normalizeGasto, normalizeIcg, normalizeInflacion, normalizePobreza, normalizePoderAdquisitivo, normalizeRecaudacion, normalizeSipa } from '../normalize';
import { runSyncTasks } from '../sync-runner';
import { buildEmissionRows, fetchEmisionRaw } from './bcra';
import { fetchBmaRaw } from './bma';
import { ensureDepositosPrestamosTables, fetchDepositosPrestamosRaw } from './depositos-prestamos';
import { ensureEmaeSectorTables, fetchEmaeRaw } from './emae';
import { fetchPoderAdquisitivoRawReport } from './poder-adquisitivo';
import { ensureRecaudacionTables, fetchRecaudacionRawReport } from './recaudacion';
import { ensureDeudaTables, fetchDeudaRawReport } from './deuda';
import { replaceDeudaVencimientos } from '../db/deuda';
import { ensurePobrezaTables, fetchPobrezaRawReport } from './pobreza';
import { ensureInflacionTables, fetchInflacionRawReport } from './inflacion';
import { ensureIcgTables, fetchIcgRawReport } from './icg';
import { ensureBalanzaTables, fetchBalanzaRawReport } from './balanza';
import { ensureSipaTables, fetchSipaRawReport } from './sipa';
import { ensureGastoTables, fetchGastoRaw } from './gasto';
import { mergeRawSeries } from './merge-raw';
import { fetchNextOfficialReleases } from '../release-calendars';

function optionalNumber(value: EmisionRawRow['tc']): number | undefined {
    return value === null || value === undefined || value === '' ? undefined : Number(value);
}

function normalizeEmisionRawRow(row: EmisionRawRow): EmisionRawRow {
    return {
        fecha: typeof row.fecha === 'string' && row.fecha.includes('-') ? row.fecha : fechaToISO(row.fecha),
        compra_dolares: Number(row.compra_dolares ?? 0),
        tc: optionalNumber(row.tc),
        bcra: Number(row.bcra ?? 0),
        // Manually entered auction figures and BCRA's Treasury and other-operations figures: days without them stay missing instead of becoming zeros.
        vencimientos: optionalNumber(row.vencimientos),
        licitado: optionalNumber(row.licitado),
        tesoro: optionalNumber(row.tesoro),
        otros_bcra: optionalNumber(row.otros_bcra),
        encajes: optionalNumber(row.encajes),
    };
}

async function persistMergedRawAndNormalize<T extends IndicatorType>(
    type: T,
    existingData: Array<RawDataByType[T]>,
    incoming: Array<RawDataByType[T]>,
    normalize: (rows: Array<RawDataByType[T]>) => NormalizedDataRow[],
    refreshUnchanged = false,
    /** Send whole incoming rows for changed dates (tables with NOT NULL columns besides fecha). */
    fullRowUpserts = false,
): Promise<SyncResult> {
    const existingFechas = new Set(existingData.map((row) => row.fecha));
    const merge = mergeRawSeries(existingData, incoming);
    const { merged } = merge;
    const incomingByFecha = new Map(incoming.map(row => [row.fecha, row]));
    const upserts = fullRowUpserts ? merge.upserts.map(row => incomingByFecha.get(row.fecha) ?? row) : merge.upserts;

    if (upserts.length === 0 && !refreshUnchanged) {
        return { appended: 0, total: existingData.length };
    }

    if (upserts.length > 0) await saveRawData(type, upserts as Array<Partial<RawDataByType[T]>>);

    const persistedRaw = (await getRawData(type)) as Array<RawDataByType[T]>;
    const rawForNormalize = persistedRaw.length > 0 ? persistedRaw : merged;
    const normalized = normalize(rawForNormalize);
    if (normalized.length > 0) {
        await replaceNormalizedData(type, normalized);
    }

    return {
        appended: incoming.filter((row) => !existingFechas.has(row.fecha)).length,
        total: rawForNormalize.length,
    };
}

export async function syncEmision(): Promise<SyncResult> {
    const type: IndicatorType = 'emision';
    const existingData = ((await getRawData(type)) ?? []).map(normalizeEmisionRawRow);
    const existingFechas = new Set(existingData.map((row) => row.fecha));
    const { compraData, tcData, tesoroData, otrosData, encajesData } = await fetchEmisionRaw('2026-01-01', argentinaToday());
    const apiRows = buildEmissionRows(compraData, tcData, tesoroData, otrosData, encajesData);
    const existingByFecha = new Map(existingData.map((row) => [row.fecha, row]));
    const rowsToUpsert = apiRows.map((row): Partial<EmisionRawRow> | null => {
        const existing = existingByFecha.get(row.fecha);
        if (!existing) return row;
        // A day BCRA sends without its Treasury or other-operations figure keeps the stored one.
        const apiChanged = existing.compra_dolares !== row.compra_dolares || existing.tc !== row.tc || existing.bcra !== row.bcra
            || (row.tesoro !== undefined && existing.tesoro !== row.tesoro) || (row.otros_bcra !== undefined && existing.otros_bcra !== row.otros_bcra)
            || (row.encajes !== undefined && existing.encajes !== row.encajes);
        return apiChanged ? row : null;
    }).filter((row): row is Partial<EmisionRawRow> => row !== null);

    if (rowsToUpsert.length > 0) await saveRawData(type, rowsToUpsert);
    const persistedRaw = ((await getRawData(type)) ?? []).map(normalizeEmisionRawRow).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    if (persistedRaw.length > 0) {
        await replaceNormalizedData(type, normalizeEmision(persistedRaw));
    }
    return { appended: apiRows.filter((row) => !existingFechas.has(row.fecha)).length, total: persistedRaw.length };
}

export async function syncEmae(): Promise<SyncResult> {
    const type: IndicatorType = 'emae';
    await ensureEmaeSectorTables();
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawRows, publishedAt } = await fetchEmaeRaw();
    const result = await persistMergedRawAndNormalize(type, existingData, rawRows, normalizeEmae, true);
    if (publishedAt && rawRows.length > 0) {
        await saveIndicatorPublication('emae', publishedAt, rawRows.at(-1)?.fecha ?? null);
    }
    return result;
}

export async function syncBma(): Promise<SyncResult> {
    const type: IndicatorType = 'bma';
    const existingData = (await getRawData(type)) ?? [];
    return persistMergedRawAndNormalize(type, existingData, await fetchBmaRaw(), normalizeBma);
}

export async function syncDepositosPrestamos(): Promise<SyncResult> {
    const type: IndicatorType = 'depositos-prestamos';
    await ensureDepositosPrestamosTables();
    const existingData = (await getRawData(type)) ?? [];
    const rawData = await fetchDepositosPrestamosRaw();
    return persistMergedRawAndNormalize(type, existingData, rawData, normalizeDepositosPrestamos, true);
}

export async function syncIndicatorsCatalog(): Promise<SyncResult> {
    const catalog = await buildCurrentIndicatorsCatalog();
    await saveIndicatorsCatalog(catalog);
    return { appended: catalog.length, total: catalog.length };
}

export async function syncRecaudacion(): Promise<SyncResult> {
    const type: IndicatorType = 'reca';
    await ensureRecaudacionTables();
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawData, publishedAt } = await fetchRecaudacionRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizeRecaudacion);
    if (publishedAt && rawData.length > 0) {
        await saveIndicatorPublication('recaudacion', publishedAt, rawData.at(-1)?.fecha ?? null);
    }
    return result;
}

export async function syncPoderAdquisitivo(): Promise<SyncResult> {
    const type: IndicatorType = 'poder';
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawData, publishedAt } = await fetchPoderAdquisitivoRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizePoderAdquisitivo, true);
    if (publishedAt && rawData.length > 0) {
        await saveIndicatorPublication('poder-adquisitivo', publishedAt, rawData.at(-1)?.fecha ?? null);
    }
    return result;
}

export async function syncDeuda(): Promise<SyncResult> {
    const type: IndicatorType = 'deuda';
    await ensureDeudaTables();
    const existingData = (await getRawData(type)) ?? [];
    const report = await fetchDeudaRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, report.rows, normalizeDeuda, true);
    await replaceDeudaVencimientos(report.maturities, report.corte, report.quarterlyUrl);
    const lastStock = report.rows.filter(row => row.stock_deuda_usd != null).at(-1)?.fecha ?? null;
    if (report.bulletinPublishedAt) await saveIndicatorPublication('deuda-boletin', report.bulletinPublishedAt, lastStock);
    return result;
}

export async function syncPobreza(): Promise<SyncResult> {
    const type: IndicatorType = 'pobreza';
    await ensurePobrezaTables();
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawData, publishedAt, sourcePublications } = await fetchPobrezaRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizePobreza);

    if (rawData.length > 0) {
        if (publishedAt) await saveIndicatorPublication('pobreza', publishedAt, rawData.at(-1)?.fecha ?? null);
        await Promise.all((sourcePublications ?? []).map(source => saveIndicatorPublication(source.id, source.publishedAt, source.periodDate)));
    }

    return result;
}

export async function syncInflacion(): Promise<SyncResult> {
    const type: IndicatorType = 'inflacion';
    await ensureInflacionTables();
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawData, publishedAt, sourcePublications } = await fetchInflacionRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizeInflacion);

    if (rawData.length > 0) {
        if (publishedAt) await saveIndicatorPublication('inflacion', publishedAt, rawData.at(-1)?.fecha ?? null);
        await Promise.all((sourcePublications ?? []).map(source => saveIndicatorPublication(source.id, source.publishedAt, source.periodDate)));
    }

    return result;
}

export async function syncIcg(): Promise<SyncResult> {
    const type: IndicatorType = 'icg';
    await ensureIcgTables();
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawData, publishedAt, nextPublishedAt } = await fetchIcgRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizeIcg);
    if (rawData.length > 0) {
        if (publishedAt) await saveIndicatorPublication('icg', publishedAt, rawData.at(-1)?.fecha ?? null);
        if (nextPublishedAt) await saveIndicatorPublication('icg-next', nextPublishedAt, null);
    }
    return result;
}

export async function syncBalanza(): Promise<SyncResult> {
    const type: IndicatorType = 'balanza';
    await ensureBalanzaTables();
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawData, publishedAt } = await fetchBalanzaRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizeBalanza);
    if (publishedAt && rawData.length > 0) await saveIndicatorPublication('balanza-comercial', publishedAt, rawData.at(-1)?.fecha ?? null);
    return result;
}

export async function syncSipa(): Promise<SyncResult> {
    const type: IndicatorType = 'sipa';
    await ensureSipaTables();
    const existingData = (await getRawData(type)) ?? [];
    const { rows: rawData, publishedAt } = await fetchSipaRawReport();
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizeSipa);
    if (publishedAt && rawData.length > 0) await saveIndicatorPublication('sipa', publishedAt, rawData.at(-1)?.fecha ?? null);
    return result;
}

/** The current partial year is upserted every run (new cut, new values) until MECON publishes it as an official year. */
export async function syncGasto(): Promise<SyncResult> {
    const type: IndicatorType = 'gasto';
    await ensureGastoTables();
    const existingData = (await getRawData(type)) ?? [];
    const rawData = await fetchGastoRaw(argentinaToday());
    const result = await persistMergedRawAndNormalize(type, existingData, rawData, normalizeGasto, true, true);
    const latestCut = rawData.filter(row => row.kind === 'partial' && row.as_of).at(-1);
    if (latestCut?.as_of) await saveIndicatorPublication('gasto-publico', latestCut.as_of, latestCut.fecha);
    return result;
}

/** Stores the next official release of each calendar-backed event (INDEC, BCRA REM, Tesoro auction) as a publication. */
export async function syncOfficialCalendars(): Promise<SyncResult> {
    const next = Object.entries(await fetchNextOfficialReleases(argentinaToday()));
    // The soonest keeps the plain id; the following ones are «id#2», «id#3» (see getUpcomingPublicationDate).
    await Promise.all(next.flatMap(([id, dates]) => dates.map((date, index) => saveIndicatorPublication(index === 0 ? id : `${id}#${index + 1}`, date, null))));
    return { appended: 0, total: next.length };
}

export async function runSync(): Promise<SyncRunReport> {
    const indicatorReport = await runSyncTasks([
        { key: 'emision', run: syncEmision },
        { key: 'emae', run: syncEmae },
        { key: 'bma', run: syncBma },
        { key: 'depositos_prestamos', run: syncDepositosPrestamos },
        { key: 'recaudacion', run: syncRecaudacion },
        { key: 'poder_adquisitivo', run: syncPoderAdquisitivo },
        { key: 'deuda', run: syncDeuda },
        { key: 'pobreza', run: syncPobreza },
        { key: 'inflacion', run: syncInflacion },
        { key: 'icg', run: syncIcg },
        { key: 'balanza_comercial', run: syncBalanza },
        { key: 'sipa', run: syncSipa },
        { key: 'gasto_publico', run: syncGasto },
        { key: 'calendarios_oficiales', run: syncOfficialCalendars },
    ]);
    const catalogReport = await runSyncTasks([{ key: 'catalog', run: syncIndicatorsCatalog }]);
    return {
        results: { ...indicatorReport.results, ...catalogReport.results },
        updated: [...indicatorReport.updated, ...catalogReport.updated],
        failed: [...indicatorReport.failed, ...catalogReport.failed],
    };
}
