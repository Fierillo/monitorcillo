import type { BalanzaSeriesKey } from '@/lib/balanza/schema';
import type { EmaeSectorAporteKey, EmaeSectorKey, EmaeSectorMm12Key } from '@/lib/emae/schema';
import type { PnfcNormalizedKey, PnfcRawKey } from '@/lib/morosidad/schema';
import type { SipaValueKey } from '@/lib/sipa-schema';
import type { NumericValue } from './common';
import type { IndicatorType } from './indicators';

export type { EmaeSectorAporteKey, EmaeSectorKey, EmaeSectorMm12Key };

export type BcraVariableRow = {
    fecha: string;
    valor: NumericValue;
};

export type DatosGobSeriesRow = [string, ...NumericValue[]];

export type DatosGobSeriesResponse = {
    data?: DatosGobSeriesRow[];
};

export type EmisionRawRow = {
    fecha: string;
    compra_dolares?: NumericValue;
    tc?: NumericValue;
    bcra?: NumericValue;
    vencimientos?: NumericValue;
    licitado?: NumericValue;
    /** BCRA vars. 48-51 summed: monetary effect of the day's Treasury operations with the BCRA (positive injects pesos). Only the sync writes it. */
    tesoro?: NumericValue;
    /** BCRA var. 59: monetary effect of the BCRA's other operations (OMAs, BOPREAL, repos, expenses...). Only the sync writes it. */
    otros_bcra?: NumericValue;
    /** BCRA var. 19: deposits of financial institutions in their current account at the BCRA (bank reserves), a daily stock. Only the sync writes it. */
    encajes?: NumericValue;
    valor?: NumericValue;
};

export type EmisionRawEditableField = Exclude<keyof EmisionRawRow, 'fecha' | 'valor' | 'tesoro' | 'otros_bcra'>;

export type EmisionNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    BCRA: number;
    BCRA_POS: number | null;
    BCRA_NEG: number | null;
    TC: number | null;
    CompraDolares: number;
    Vencimientos: number;
    Licitado: number;
    Licitaciones: number;
    Licitaciones_POS: number | null;
    Licitaciones_NEG: number | null;
    /** Null on days BCRA has not published its Treasury figures. */
    Tesoro: number | null;
    'Efecto Tesoro': number | null;
    EfectoTesoro_POS: number | null;
    EfectoTesoro_NEG: number | null;
    /** BCRA var. 59; null on days BCRA has not published it. */
    'Otros BCRA': number | null;
    OtrosBCRA_POS: number | null;
    OtrosBCRA_NEG: number | null;
    /** Null after the last day with Treasury data: the red line stops there so a published value never changes. */
    TOTAL: number | null;
    ACUMULADO: number | null;
    /** BCRA var. 19: bank reserves stock; null while BCRA has not published it, or when the column is not there yet. */
    Encajes?: number | null;
};

export type EmaeRawRow = {
    fecha: string;
    emae?: NumericValue;
    emae_desestacionalizado?: NumericValue;
    emae_tendencia?: NumericValue;
    poblacion?: NumericValue;
} & Partial<Record<EmaeSectorKey, NumericValue>>;

export type PbiAnchorRow = {
    fecha: string;
    pbi: number;
};

export type EmaeNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    emae: number | null;
    emae_desestacionalizado: number | null;
    emae_tendencia: number | null;
    emae_per_capita: number | null;
} & Partial<Record<EmaeSectorKey | EmaeSectorMm12Key | EmaeSectorAporteKey, number | null>>;

export type BmaRawRow = {
    fecha: string;
    base_monetaria?: NumericValue;
    pases?: NumericValue;
    leliq?: NumericValue;
    lefi?: NumericValue;
    otros?: NumericValue;
    depositos_tesoro?: NumericValue;
    pbi_trimestral?: NumericValue;
    emae_desestacionalizado?: NumericValue;
    ipc_nucleo?: NumericValue;
};

export type BmaMonthlyBucket = {
    bmTotal: number;
    bmCount: number;
    pasesTotal: number;
    pasesCount: number;
    leliqTotal: number;
    leliqCount: number;
    lefiTotal: number;
    lefiCount: number;
    otrosTotal: number;
    otrosCount: number;
    depositosTesoroTotal: number;
    depositosTesoroCount: number;
    pbi_trimestral: number | null;
    emae_desestacionalizado: number | null;
    ipc_nucleo: number | null;
};

export type BmaNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    BaseMonetaria: number | null;
    PasivosRemunerados: number | null;
    DepositosTesoro: number | null;
    BMAmplia: number | null;
    BaseMonetariaMillones: number | null;
    PasivosRemuneradosMillones: number | null;
    DepositosTesoroMillones: number | null;
    BMAmpliaMillones: number | null;
};

export type DepositosPrestamosRawRow = {
    fecha: string;
    depositos_pesos?: NumericValue;
    depositos_usd?: NumericValue;
    prestamos_pesos?: NumericValue;
    prestamos_usd?: NumericValue;
    depositos_publicos_pesos?: NumericValue;
    depositos_publicos_usd?: NumericValue;
    prestamos_publicos_pesos?: NumericValue;
    prestamos_publicos_usd?: NumericValue;
    tc?: NumericValue;
    pbi_trimestral?: NumericValue;
    emae_desestacionalizado?: NumericValue;
    ipc_nucleo?: NumericValue;
    mora_irregular_pct?: NumericValue;
    mora_incobrable_pct?: NumericValue;
    mora_irregular_total_pct?: NumericValue;
    mora_familias_pct?: NumericValue;
    mora_empresas_pct?: NumericValue;
} & Partial<Record<PnfcRawKey, NumericValue>>;

export type DepositosPrestamosNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    depositosPesosPbi: number | null;
    depositosUsdPbi: number | null;
    depositosTotalPbi: number | null;
    prestamosPesosPbi: number | null;
    prestamosUsdPbi: number | null;
    prestamosTotalPbi: number | null;
    depositosPesosConstantes: number | null;
    depositosUsdConstantes: number | null;
    prestamosPesosConstantes: number | null;
    prestamosUsdConstantes: number | null;
    depositosPublicosPesosPbi: number | null;
    depositosPublicosUsdPbi: number | null;
    prestamosPublicosPesosPbi: number | null;
    prestamosPublicosUsdPbi: number | null;
    depositosPublicosPesosConstantes: number | null;
    depositosPublicosUsdConstantes: number | null;
    prestamosPublicosPesosConstantes: number | null;
    prestamosPublicosUsdConstantes: number | null;
    moraIrregularPct: number | null;
    moraIncobrablePct: number | null;
    moraTotalIrregularPct: number | null;
    moraFamiliasPct: number | null;
    moraEmpresasPct: number | null;
} & Record<PnfcNormalizedKey, number | null>;

export type RecaudacionRawRow = {
    fecha: string;
    mes?: string | null;
    year?: number | null;
    recaudacion_total?: NumericValue;
    iva?: NumericValue;
    ganancias?: NumericValue;
    aportes_personales?: NumericValue;
    contribuciones_patronales?: NumericValue;
    pbi_trimestral?: NumericValue;
    emae_desestacionalizado?: NumericValue;
    ipc_nucleo?: NumericValue;
};

export type RecaudacionOfficialReport = {
    publishedAt: string | null;
    row: RecaudacionRawRow;
};

export type RecaudacionNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    mes: string;
    year: number;
    pctPbi: number | null;
    pctPbiMm12?: number | null;
    ivaPctPbi?: number | null;
    ivaPctPbiMm12?: number | null;
    gananciasPctPbi?: number | null;
    gananciasPctPbiMm12?: number | null;
    aportesPctPbi?: number | null;
    aportesPctPbiMm12?: number | null;
    contribucionesPctPbi?: number | null;
    contribucionesPctPbiMm12?: number | null;
    otrosPctPbi?: number | null;
    otrosPctPbiMm12?: number | null;
};

export type PoderAdquisitivoRawRow = {
    fecha: string;
    ipc_nucleo?: NumericValue;
    salario_registrado?: NumericValue;
    salario_no_registrado?: NumericValue;
    salario_privado?: NumericValue;
    salario_publico?: NumericValue;
    ripte?: NumericValue;
    jubilacion_minima?: NumericValue;
};

export type PoderAdquisitivoNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    blanco: number | null;
    negro: number | null;
    privado: number | null;
    publico: number | null;
    ripte: number | null;
    jubilacion: number | null;
};

export type DeudaRawRow = {
    fecha: string;
    stock_inicial_usd?: NumericValue;
    stock_deuda_usd?: NumericValue;
    toma_deuda?: NumericValue;
    toma_deuda_usd?: NumericValue;
    vencimientos?: NumericValue;
    vencimientos_proyectados?: NumericValue;
    pagos?: NumericValue;
    /** Official gross debt / GDP (%), quarterly workbook A.4.7. */
    deuda_pbi_oficial?: NumericValue;
    tc?: NumericValue;
    ipc_nucleo?: NumericValue;
    pbi_trimestral?: NumericValue;
    emae_desestacionalizado?: NumericValue;
};

export type DeudaNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    toma_deuda: number | null;
    vencimientos: number | null;
    vencimientos_proyectados: number | null;
    pagos: number | null;
    deuda_pbi: number | null;
    deuda_proyectada: number | null;
    acumulado: number | null;
    total: number | null;
    /** Observed gross debt stock, millions of USD (never interpolated). */
    stock_usd: number | null;
    deuda_pbi_oficial: number | null;
};

export type PobrezaRawRow = {
    fecha: string;
    pobreza_indec?: NumericValue;
    pobreza_utdt?: NumericValue;
    pobreza_uca?: NumericValue;
};

export type PobrezaNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    pobreza_indec: number | null;
    pobreza_utdt: number | null;
    pobreza_uca: number | null;
};

export type GastoKind = 'official' | 'preliminary' | 'estimate' | 'partial';

/** One year of consolidated public spending, % of GDP. «partial» is the annualized current year, upserted each sync until official. */
export type GastoRawRow = {
    fecha: string;
    nation: NumericValue;
    provinces: NumericValue;
    municipalities: NumericValue;
    interest: NumericValue;
    total: NumericValue;
    kind: GastoKind;
    as_of: string | null;
    partial_quarters: number | null;
    bridge_year: number | null;
    /** Provincial and municipal part of «interest» (partial year), projected by quarters instead of days. */
    interest_subnational: number | null;
};

export type GastoNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    nation: number | null;
    provinces: number | null;
    municipalities: number | null;
    interest: number | null;
    total: number | null;
    kind: GastoKind;
    as_of: string | null;
    partial_quarters: number | null;
    bridge_year: number | null;
    /** Provincial and municipal part of «interest» (partial year), projected by quarters instead of days. */
    interest_subnational: number | null;
};

export type IcgRawRow = {
    fecha: string;
    icg?: NumericValue;
};

export type IcgNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    icg: number | null;
};

export type SipaRawRow = {
    fecha: string;
    provisional: boolean;
} & Partial<Record<SipaValueKey, NumericValue>>;

export type SipaNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    provisional: boolean;
} & Record<SipaValueKey, number | null>;

export type BalanzaRawRow = {
    fecha: string;
    pbi_trimestral?: NumericValue;
    tc?: NumericValue;
    ipc_nucleo?: NumericValue;
    pbi_usd?: NumericValue;
} & Partial<Record<BalanzaSeriesKey, NumericValue>>;

export type BalanzaNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    pbi?: number | null;
    tc?: number | null;
    ipc_nucleo?: number | null;
    pbi_usd?: number | null;
} & Partial<Record<BalanzaSeriesKey, number | null>>;

export type InflacionRawRow = {
    fecha: string;
    ipc_indec_general?: NumericValue;
    ipc_indec_nucleo?: NumericValue;
    ipc_equilibra?: NumericValue;
    ipc_online?: NumericValue;
    rem?: NumericValue;
    ipim?: NumericValue;
};

export type InflacionNormalizedRow = {
    fecha: string;
    iso_fecha: string;
    ipc_indec: number | null;
    ipc_nucleo_indec: number | null;
    ipc_equilibra: number | null;
    ipc_online: number | null;
    rem: number | null;
    ipim: number | null;
    ipc: number | null;
};

export type RawDataByType = {
    emision: EmisionRawRow;
    emae: EmaeRawRow;
    bma: BmaRawRow;
    'depositos-prestamos': DepositosPrestamosRawRow;
    reca: RecaudacionRawRow;
    poder: PoderAdquisitivoRawRow;
    deuda: DeudaRawRow;
    pobreza: PobrezaRawRow;
    inflacion: InflacionRawRow;
    icg: IcgRawRow;
    balanza: BalanzaRawRow;
    sipa: SipaRawRow;
    gasto: GastoRawRow;
};

export type NormalizedDataByType = {
    emision: EmisionNormalizedRow;
    emae: EmaeNormalizedRow;
    bma: BmaNormalizedRow;
    'depositos-prestamos': DepositosPrestamosNormalizedRow;
    reca: RecaudacionNormalizedRow;
    poder: PoderAdquisitivoNormalizedRow;
    deuda: DeudaNormalizedRow;
    pobreza: PobrezaNormalizedRow;
    inflacion: InflacionNormalizedRow;
    icg: IcgNormalizedRow;
    balanza: BalanzaNormalizedRow;
    sipa: SipaNormalizedRow;
    gasto: GastoNormalizedRow;
};

export type RawDataRow = RawDataByType[IndicatorType];

export type NormalizedDataRow = NormalizedDataByType[IndicatorType];
