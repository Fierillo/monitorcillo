import type { NeonQueryPromise } from '@neondatabase/serverless';
import type { DbRow, DbValue, IndicatorType, NormalizedDataByType, NormalizedDataRow } from '@/types';
import { BALANZA_NORMALIZED_COLUMNS, BALANZA_SERIES_KEYS } from '../balanza/schema';
import { EMAE_NORMALIZED_DB_COLUMNS, EMAE_SECTOR_APORTE_KEYS, EMAE_SECTOR_MM12_KEYS } from '../emae/schema';
import { PNFC_SERIES } from '../morosidad/schema';
import { fechaToISO } from '../normalize';
import {
    RECAUDACION_BREAKDOWN_TYPES,
    RECAUDACION_TAX_MM12_DB_COLUMNS,
    RECAUDACION_TAX_PCT_DB_COLUMNS,
} from '../recaudacion/schema';
import { SIPA_NORMALIZED_COLUMNS, SIPA_VALUE_KEYS } from '../sipa-schema';
import { sql } from './client';
import { toNormalizedRow } from './row-mappers';
import { getTableName, isMissingTableError, isSafeColumn, toNullableNumber, toNumber } from './tables';

const NORMALIZED_KEYS: Record<IndicatorType, string[]> = {
    emision: ['fecha', 'bcra', 'tc', 'compra_dolares', 'vencimientos', 'licitado', 'licitaciones', 'tesoro', 'efecto_tesoro', 'otros_bcra', 'total', 'acumulado', 'encajes'],
    emae: [...EMAE_NORMALIZED_DB_COLUMNS],
    bma: ['fecha', 'base_monetaria', 'pasivos_remunerados', 'depositos_tesoro', 'bma_amplia', 'base_monetaria_millones', 'pasivos_remunerados_millones', 'depositos_tesoro_millones', 'bma_amplia_millones'],
    'depositos-prestamos': ['fecha', 'depositos_pesos_pbi', 'depositos_usd_pbi', 'depositos_total_pbi', 'prestamos_pesos_pbi', 'prestamos_usd_pbi', 'prestamos_total_pbi', 'depositos_pesos_constantes', 'depositos_usd_constantes', 'prestamos_pesos_constantes', 'prestamos_usd_constantes', 'depositos_publicos_pesos_pbi', 'depositos_publicos_usd_pbi', 'prestamos_publicos_pesos_pbi', 'prestamos_publicos_usd_pbi', 'depositos_publicos_pesos_constantes', 'depositos_publicos_usd_constantes', 'prestamos_publicos_pesos_constantes', 'prestamos_publicos_usd_constantes', 'mora_irregular_pct', 'mora_incobrable_pct', 'mora_total_irregular_pct', 'mora_familias_pct', 'mora_empresas_pct', ...PNFC_SERIES.map(series => series.dbKey)],
    reca: ['fecha', 'mes', 'year', 'pct_pbi', 'pct_pbi_mm12', ...RECAUDACION_TAX_PCT_DB_COLUMNS, ...RECAUDACION_TAX_MM12_DB_COLUMNS],
    poder: ['fecha', 'blanco', 'negro', 'privado', 'publico', 'ripte', 'jubilacion'],
    deuda: ['fecha', 'toma_deuda', 'vencimientos', 'vencimientos_proyectados', 'pagos', 'deuda_pbi', 'deuda_proyectada', 'acumulado', 'total', 'stock_usd', 'deuda_pbi_oficial'],
    pobreza: ['fecha', 'pobreza_indec', 'pobreza_utdt', 'pobreza_uca'],
    inflacion: ['fecha', 'ipc_indec', 'ipc_nucleo_indec', 'ipc_equilibra', 'ipc_online', 'rem', 'ipim', 'ipc'],
    icg: ['fecha', 'icg'],
    balanza: [...BALANZA_NORMALIZED_COLUMNS],
    sipa: [...SIPA_NORMALIZED_COLUMNS],
    gasto: ['fecha', 'nation', 'provinces', 'municipalities', 'interest', 'total', 'kind', 'as_of', 'partial_quarters', 'bridge_year', 'interest_subnational'],
};

export async function getNormalizedData<T extends IndicatorType>(type: T): Promise<Array<NormalizedDataByType[T]> | null> {
    const table = getTableName(type, true);
    try {
        const rows = await sql.query(`SELECT * FROM ${table} ORDER BY fecha`, []) as DbRow[];
        return rows.length === 0 ? null : rows.map((row) => toNormalizedRow(type, row));
    } catch (error) {
        if (!isMissingTableError(error)) throw error;
        return null;
    }
}

export async function getLatestNormalizedData<T extends IndicatorType>(type: T, valueColumn: string, fallbackColumns: string[] = []): Promise<NormalizedDataByType[T] | null> {
    if (!isSafeColumn(valueColumn)) throw new Error(`Invalid normalized column: ${valueColumn}`);
    const allColumns = [valueColumn, ...fallbackColumns].filter(isSafeColumn);
    if (allColumns.length === 0) throw new Error(`No valid columns for ${type}`);
    const whereClause = allColumns.map(col => `${col} IS NOT NULL`).join(' OR ');
    const table = getTableName(type, true);
    try {
        const rows = await sql.query(`SELECT * FROM ${table} WHERE ${whereClause} ORDER BY fecha DESC LIMIT 1`, []) as DbRow[];
        return rows.length === 0 ? null : toNormalizedRow(type, rows[0]);
    } catch (error) {
        if (!isMissingTableError(error)) throw error;
        return null;
    }
}

export async function getNormalizedDataByDate<T extends IndicatorType>(type: T, date: string): Promise<NormalizedDataByType[T] | null> {
    const table = getTableName(type, true);
    try {
        const rows = await sql.query(`SELECT * FROM ${table} WHERE fecha = $1 LIMIT 1`, [date]) as DbRow[];
        return rows.length === 0 ? null : toNormalizedRow(type, rows[0]);
    } catch (error) {
        if (!isMissingTableError(error)) throw error;
        return null;
    }
}

function valuesForRow(type: IndicatorType, dataRow: NormalizedDataRow): DbValue[] | null {
    const row = dataRow as Record<string, DbValue>;
    const fecha = row.iso_fecha || (typeof row.fecha === 'string' && row.fecha.includes('-') ? row.fecha : fechaToISO(String(row.fecha ?? '')));
    if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) return null;

    if (type === 'emision') return [fecha, toNumber(row.BCRA), toNullableNumber(row.TC), toNumber(row.CompraDolares), toNumber(row.Vencimientos), toNumber(row.Licitado), toNumber(row.Licitaciones), toNullableNumber(row.Tesoro), toNullableNumber(row['Efecto Tesoro']), toNullableNumber(row['Otros BCRA']), toNullableNumber(row.TOTAL), toNullableNumber(row.ACUMULADO), toNullableNumber(row.Encajes)];
    if (type === 'emae') {
        return [
            fecha,
            toNullableNumber(row.emae),
            toNullableNumber(row.emae_desestacionalizado),
            toNullableNumber(row.emae_tendencia),
            toNullableNumber(row.emae_per_capita),
            ...EMAE_SECTOR_MM12_KEYS.map(key => toNullableNumber(row[key])),
            ...EMAE_SECTOR_APORTE_KEYS.map(key => toNullableNumber(row[key])),
        ];
    }
    if (type === 'bma') return [fecha, toNullableNumber(row.BaseMonetaria), toNullableNumber(row.PasivosRemunerados), toNullableNumber(row.DepositosTesoro), toNullableNumber(row.BMAmplia), toNullableNumber(row.BaseMonetariaMillones), toNullableNumber(row.PasivosRemuneradosMillones), toNullableNumber(row.DepositosTesoroMillones), toNullableNumber(row.BMAmpliaMillones)];
    if (type === 'depositos-prestamos') return [fecha, toNullableNumber(row.depositosPesosPbi), toNullableNumber(row.depositosUsdPbi), toNullableNumber(row.depositosTotalPbi), toNullableNumber(row.prestamosPesosPbi), toNullableNumber(row.prestamosUsdPbi), toNullableNumber(row.prestamosTotalPbi), toNullableNumber(row.depositosPesosConstantes), toNullableNumber(row.depositosUsdConstantes), toNullableNumber(row.prestamosPesosConstantes), toNullableNumber(row.prestamosUsdConstantes), toNullableNumber(row.depositosPublicosPesosPbi), toNullableNumber(row.depositosPublicosUsdPbi), toNullableNumber(row.prestamosPublicosPesosPbi), toNullableNumber(row.prestamosPublicosUsdPbi), toNullableNumber(row.depositosPublicosPesosConstantes), toNullableNumber(row.depositosPublicosUsdConstantes), toNullableNumber(row.prestamosPublicosPesosConstantes), toNullableNumber(row.prestamosPublicosUsdConstantes), toNullableNumber(row.moraIrregularPct), toNullableNumber(row.moraIncobrablePct), toNullableNumber(row.moraTotalIrregularPct), toNullableNumber(row.moraFamiliasPct), toNullableNumber(row.moraEmpresasPct), ...PNFC_SERIES.map(series => toNullableNumber(row[series.normalizedKey]))];
    if (type === 'reca') {
        return [
            fecha,
            row.mes,
            toNullableNumber(row.year),
            toNullableNumber(row.pctPbi),
            toNullableNumber(row.pctPbiMm12),
            ...RECAUDACION_BREAKDOWN_TYPES.map(tax => toNullableNumber(row[tax.pctKey])),
            ...RECAUDACION_BREAKDOWN_TYPES.map(tax => toNullableNumber(row[tax.mm12Key])),
        ];
    }
    if (type === 'deuda') return [fecha, toNullableNumber(row.toma_deuda), toNullableNumber(row.vencimientos), toNullableNumber(row.vencimientos_proyectados), toNullableNumber(row.pagos), toNullableNumber(row.deuda_pbi), toNullableNumber(row.deuda_proyectada), toNullableNumber(row.acumulado), toNullableNumber(row.total), toNullableNumber(row.stock_usd), toNullableNumber(row.deuda_pbi_oficial)];
    if (type === 'pobreza') return [fecha, toNullableNumber(row.pobreza_indec), toNullableNumber(row.pobreza_utdt), toNullableNumber(row.pobreza_uca)];
    if (type === 'inflacion') return [fecha, toNullableNumber(row.ipc_indec), toNullableNumber(row.ipc_nucleo_indec), toNullableNumber(row.ipc_equilibra), toNullableNumber(row.ipc_online), toNullableNumber(row.rem), toNullableNumber(row.ipim), toNullableNumber(row.ipc)];
    if (type === 'icg') return [fecha, toNullableNumber(row.icg)];
    if (type === 'balanza') return [fecha, ...BALANZA_SERIES_KEYS.map(key => toNullableNumber(row[key])), toNullableNumber(row.pbi), toNullableNumber(row.tc), toNullableNumber(row.ipc_nucleo), toNullableNumber(row.pbi_usd)];
    if (type === 'gasto') return [fecha, toNullableNumber(row.nation), toNullableNumber(row.provinces), toNullableNumber(row.municipalities), toNullableNumber(row.interest), toNullableNumber(row.total), row.kind, row.as_of ?? null, toNullableNumber(row.partial_quarters), toNullableNumber(row.bridge_year), toNullableNumber(row.interest_subnational)];
    if (type === 'sipa') return [fecha, ...SIPA_VALUE_KEYS.map(key => toNullableNumber(row[key])), Boolean(row.provisional)];
    return [fecha, toNullableNumber(row.blanco), toNullableNumber(row.negro), toNullableNumber(row.privado), toNullableNumber(row.publico), toNullableNumber(row.ripte), toNullableNumber(row.jubilacion)];
}

function normalizedInsertQueries(type: IndicatorType, data: NormalizedDataRow[]): Array<NeonQueryPromise<false, false>> {
    const table = getTableName(type, true);
    const BATCH_SIZE = 50;
    const queries: Array<NeonQueryPromise<false, false>> = [];
    for (let i = 0; i < data.length; i += BATCH_SIZE) {
        const batch = data.slice(i, i + BATCH_SIZE);
        const keys = NORMALIZED_KEYS[type];
        const setClause = keys.map(k => `${k} = EXCLUDED.${k}`).join(', ');
        const values: DbValue[] = [];
        const placeholders = batch.map((dataRow) => {
            const rowValues = valuesForRow(type, dataRow);
            if (!rowValues) return null;
            const rowPlaceholders = rowValues.map((_, valIndex) => `$${values.length + valIndex + 1}`).join(', ');
            values.push(...rowValues);
            return `(${rowPlaceholders})`;
        }).filter((placeholder): placeholder is string => placeholder !== null).join(', ');

        if (placeholders) queries.push(sql.query(`INSERT INTO ${table} (${keys.join(', ')}) VALUES ${placeholders} ON CONFLICT (fecha) DO UPDATE SET ${setClause}, last_update = NOW()`, values));
    }

    return queries;
}

async function ensureNormalizedColumns(type: IndicatorType, table: string): Promise<void> {
    if (type === 'emae') await ensureEmaeSectorColumns(table);
    if (type === 'bma') await ensureBmaMillionsColumns(table);
    if (type === 'reca') await ensureRecaudacionTaxColumns(table);
    if (type === 'deuda') await ensureDeudaAcumuladoColumn(table);
    if (type === 'emision') await ensureEmisionBcraColumns(table);
}

async function ensureEmisionBcraColumns(table: string): Promise<void> {
    for (const column of ['tesoro', 'efecto_tesoro', 'otros_bcra', 'encajes']) {
        await sql.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} NUMERIC`, []);
    }
}

async function ensureBmaMillionsColumns(table: string): Promise<void> {
    for (const column of ['base_monetaria_millones', 'pasivos_remunerados_millones', 'depositos_tesoro_millones', 'bma_amplia_millones']) {
        await sql.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} NUMERIC`, []);
    }
}

async function ensureRecaudacionTaxColumns(table: string): Promise<void> {
    await sql.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS pct_pbi_mm12 NUMERIC`, []);
    for (const column of [...RECAUDACION_TAX_PCT_DB_COLUMNS, ...RECAUDACION_TAX_MM12_DB_COLUMNS]) {
        await sql.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} NUMERIC`, []);
    }
}

async function ensureEmaeSectorColumns(table: string): Promise<void> {
    for (const column of ['emae_per_capita', ...EMAE_SECTOR_MM12_KEYS, ...EMAE_SECTOR_APORTE_KEYS]) {
        await sql.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} NUMERIC`, []);
    }
}

async function ensureDeudaAcumuladoColumn(table: string): Promise<void> {
    await sql.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS acumulado NUMERIC`, []);
}

export async function replaceNormalizedData(type: IndicatorType, data: NormalizedDataRow[]): Promise<void> {
    if (data.length === 0) {
        console.warn(`[db] replaceNormalizedData(${type}) refused empty payload to preserve existing history`);
        return;
    }
    const table = getTableName(type, true);
    await ensureNormalizedColumns(type, table);
    await sql.transaction([
        sql.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`normalized:${table}`]),
        sql.query(`DELETE FROM ${table}`, []),
        ...normalizedInsertQueries(type, data),
    ]);
}
