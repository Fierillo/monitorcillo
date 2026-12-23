import type { DbRow, IndicatorTrend, IndicatorType, NormalizedDataByType } from '@/types';
import { BALANZA_IMPORT_KEYS, BALANZA_SERIES_KEYS, toNegativeImport } from '../balanza/schema';
import { EMAE_SECTOR_APORTE_KEYS, EMAE_SECTOR_MM12_KEYS } from '../emae/schema';
import { PNFC_SERIES } from '../morosidad/schema';
import { isoToFecha, isoToMonthLabel } from '../normalize';
import { signedBarSeries } from '../normalize/numbers';
import { RECAUDACION_BREAKDOWN_TYPES } from '../recaudacion/schema';
import { SIPA_VALUE_KEYS } from '../sipa-schema';
import { formatDbDate, toNullableNumber, toNumber } from './tables';

export function toCatalogTrend(value: unknown): IndicatorTrend {
    if (value === 'up' || value === 'down' || value === 'neutral') return value;
    return 'neutral';
}

export function toNormalizedRow<T extends IndicatorType>(type: T, row: DbRow): NormalizedDataByType[T] {
    const iso_fecha = formatDbDate(row.fecha);
    const common = {
        fecha: type === 'emision' ? isoToFecha(iso_fecha) : isoToMonthLabel(iso_fecha),
        iso_fecha,
    };

    if (type === 'emision') {
        const bcra = toNumber(row.bcra);
        const licitaciones = toNumber(row.licitaciones);
        const efectoTesoro = toNullableNumber(row.efecto_tesoro);
        const otros = toNullableNumber(row.otros_bcra);
        return {
            ...common,
            BCRA: bcra,
            ...signedBarSeries('BCRA', bcra),
            TC: toNullableNumber(row.tc),
            CompraDolares: toNumber(row.compra_dolares),
            Vencimientos: toNumber(row.vencimientos),
            Licitado: toNumber(row.licitado),
            Licitaciones: licitaciones,
            ...signedBarSeries('Licitaciones', licitaciones),
            Tesoro: toNullableNumber(row.tesoro),
            'Efecto Tesoro': efectoTesoro,
            ...signedBarSeries('EfectoTesoro', efectoTesoro),
            'Otros BCRA': otros,
            ...signedBarSeries('OtrosBCRA', otros),
            TOTAL: toNullableNumber(row.total),
            ACUMULADO: toNullableNumber(row.acumulado),
            Encajes: toNullableNumber(row.encajes),
        } as NormalizedDataByType[T];
    }

    if (type === 'emae') {
        const normalized = {
            ...common,
            emae: toNullableNumber(row.emae),
            emae_desestacionalizado: toNullableNumber(row.emae_desestacionalizado),
            emae_tendencia: toNullableNumber(row.emae_tendencia),
            emae_per_capita: toNullableNumber(row.emae_per_capita),
        } as Record<string, unknown>;
        for (const key of EMAE_SECTOR_MM12_KEYS) normalized[key] = toNullableNumber(row[key]);
        for (const key of EMAE_SECTOR_APORTE_KEYS) normalized[key] = toNullableNumber(row[key]);
        return normalized as NormalizedDataByType[T];
    }

    if (type === 'bma') {
        return {
            ...common,
            BaseMonetaria: toNullableNumber(row.base_monetaria),
            PasivosRemunerados: toNullableNumber(row.pasivos_remunerados),
            DepositosTesoro: toNullableNumber(row.depositos_tesoro),
            BMAmplia: toNullableNumber(row.bma_amplia),
            BaseMonetariaMillones: toNullableNumber(row.base_monetaria_millones),
            PasivosRemuneradosMillones: toNullableNumber(row.pasivos_remunerados_millones),
            DepositosTesoroMillones: toNullableNumber(row.depositos_tesoro_millones),
            BMAmpliaMillones: toNullableNumber(row.bma_amplia_millones),
        } as NormalizedDataByType[T];
    }

    if (type === 'depositos-prestamos') {
        const pnfcValues = Object.fromEntries(PNFC_SERIES.map(series => [series.normalizedKey, toNullableNumber(row[series.dbKey])]));
        return {
            ...common,
            depositosPesosPbi: toNullableNumber(row.depositos_pesos_pbi),
            depositosUsdPbi: toNullableNumber(row.depositos_usd_pbi),
            depositosTotalPbi: toNullableNumber(row.depositos_total_pbi),
            prestamosPesosPbi: toNullableNumber(row.prestamos_pesos_pbi),
            prestamosUsdPbi: toNullableNumber(row.prestamos_usd_pbi),
            prestamosTotalPbi: toNullableNumber(row.prestamos_total_pbi),
            depositosPesosConstantes: toNullableNumber(row.depositos_pesos_constantes),
            depositosUsdConstantes: toNullableNumber(row.depositos_usd_constantes),
            prestamosPesosConstantes: toNullableNumber(row.prestamos_pesos_constantes),
            prestamosUsdConstantes: toNullableNumber(row.prestamos_usd_constantes),
            depositosPublicosPesosPbi: toNullableNumber(row.depositos_publicos_pesos_pbi),
            depositosPublicosUsdPbi: toNullableNumber(row.depositos_publicos_usd_pbi),
            prestamosPublicosPesosPbi: toNullableNumber(row.prestamos_publicos_pesos_pbi),
            prestamosPublicosUsdPbi: toNullableNumber(row.prestamos_publicos_usd_pbi),
            depositosPublicosPesosConstantes: toNullableNumber(row.depositos_publicos_pesos_constantes),
            depositosPublicosUsdConstantes: toNullableNumber(row.depositos_publicos_usd_constantes),
            prestamosPublicosPesosConstantes: toNullableNumber(row.prestamos_publicos_pesos_constantes),
            prestamosPublicosUsdConstantes: toNullableNumber(row.prestamos_publicos_usd_constantes),
            moraIrregularPct: toNullableNumber(row.mora_irregular_pct),
            moraIncobrablePct: toNullableNumber(row.mora_incobrable_pct),
            moraTotalIrregularPct: toNullableNumber(row.mora_total_irregular_pct),
            moraFamiliasPct: toNullableNumber(row.mora_familias_pct),
            moraEmpresasPct: toNullableNumber(row.mora_empresas_pct),
            ...pnfcValues,
        } as NormalizedDataByType[T];
    }

    if (type === 'reca') {
        const taxValues = Object.fromEntries(
            RECAUDACION_BREAKDOWN_TYPES.flatMap(tax => [
                [tax.pctKey, toNullableNumber(row[`${tax.rawKey}_pct_pbi`])],
                [tax.mm12Key, toNullableNumber(row[`${tax.rawKey}_pct_pbi_mm12`])],
            ]),
        );

        return {
            ...common,
            mes: String(row.mes ?? ''),
            year: toNumber(row.year),
            pctPbi: toNullableNumber(row.pct_pbi),
            pctPbiMm12: toNullableNumber(row.pct_pbi_mm12),
            ...taxValues,
        } as NormalizedDataByType[T];
    }

    if (type === 'deuda') {
        return {
            ...common,
            toma_deuda: toNullableNumber(row.toma_deuda),
            vencimientos: toNullableNumber(row.vencimientos),
            vencimientos_proyectados: toNullableNumber(row.vencimientos_proyectados),
            pagos: toNullableNumber(row.pagos),
            deuda_pbi: toNullableNumber(row.deuda_pbi),
            deuda_proyectada: toNullableNumber(row.deuda_proyectada),
            acumulado: toNullableNumber(row.acumulado),
            total: toNullableNumber(row.total),
            stock_usd: toNullableNumber(row.stock_usd),
            deuda_pbi_oficial: toNullableNumber(row.deuda_pbi_oficial),
        } as NormalizedDataByType[T];
    }

    if (type === 'pobreza') {
        return {
            ...common,
            pobreza_indec: toNullableNumber(row.pobreza_indec),
            pobreza_utdt: toNullableNumber(row.pobreza_utdt),
            pobreza_uca: toNullableNumber(row.pobreza_uca),
        } as NormalizedDataByType[T];
    }

    if (type === 'inflacion') {
        return {
            ...common,
            ipc_indec: toNullableNumber(row.ipc_indec),
            ipc_nucleo_indec: toNullableNumber(row.ipc_nucleo_indec),
            ipc_equilibra: toNullableNumber(row.ipc_equilibra),
            ipc_online: toNullableNumber(row.ipc_online),
            rem: toNullableNumber(row.rem),
            ipim: toNullableNumber(row.ipim),
            ipc: toNullableNumber(row.ipc),
        } as NormalizedDataByType[T];
    }

    if (type === 'icg') {
        return { ...common, icg: toNullableNumber(row.icg) } as NormalizedDataByType[T];
    }

    if (type === 'balanza') {
        return {
            ...common,
            ...Object.fromEntries(BALANZA_SERIES_KEYS.map(key => [
                key,
                BALANZA_IMPORT_KEYS.includes(key as typeof BALANZA_IMPORT_KEYS[number])
                    ? toNegativeImport(row[key])
                    : toNullableNumber(row[key]),
            ])),
            pbi: toNullableNumber(row.pbi),
            tc: toNullableNumber(row.tc),
            ipc_nucleo: toNullableNumber(row.ipc_nucleo),
            pbi_usd: toNullableNumber(row.pbi_usd),
        } as NormalizedDataByType[T];
    }

    if (type === 'gasto') {
        return {
            iso_fecha,
            fecha: iso_fecha.slice(0, 4),
            nation: toNullableNumber(row.nation),
            provinces: toNullableNumber(row.provinces),
            municipalities: toNullableNumber(row.municipalities),
            interest: toNullableNumber(row.interest),
            total: toNullableNumber(row.total),
            kind: row.kind,
            as_of: row.as_of == null ? null : formatDbDate(row.as_of),
            partial_quarters: toNullableNumber(row.partial_quarters),
            bridge_year: toNullableNumber(row.bridge_year),
            interest_subnational: toNullableNumber(row.interest_subnational),
        } as NormalizedDataByType[T];
    }

    if (type === 'sipa') {
        return {
            ...common,
            ...Object.fromEntries(SIPA_VALUE_KEYS.map(key => [key, toNullableNumber(row[key])])),
            provisional: Boolean(row.provisional),
        } as NormalizedDataByType[T];
    }

    return {
        ...common,
        blanco: toNullableNumber(row.blanco),
        negro: toNullableNumber(row.negro),
        privado: toNullableNumber(row.privado),
        publico: toNullableNumber(row.publico),
        ripte: toNullableNumber(row.ripte),
        jubilacion: toNullableNumber(row.jubilacion),
    } as NormalizedDataByType[T];
}
