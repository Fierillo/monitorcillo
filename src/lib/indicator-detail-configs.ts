import type { AreaConfig, ChartDataRow, GastoNormalizedRow, ChartModeConfig, Indicator, IndicatorCompositeViewProps, MethodologyItem } from '@/types';
import { BALANZA_EXPORT_RUBROS, BALANZA_IMPORT_USOS, BALANZA_SERIES_KEYS, buildAperturaComercial, usdMillionsToPctPbi, withNegativeImports } from './balanza/schema';
import { EMAE_SECTORS } from './emae/schema';
import { PNFC_BREAKDOWNS } from './morosidad/schema';
import { normalizeDepositosPrestamos } from './normalize/depositos-prestamos';
import { RECAUDACION_BREAKDOWN_TYPES } from './recaudacion/schema';
import { SIPA_BREAKDOWN_SERIES } from './sipa-schema';
import { ICG_PRESIDENTIAL_MANDATES, PRESIDENTIAL_MANDATES } from './presidential-mandates';
import { fetchRemExpectationsHistory, normalizeRemExpectations } from './inflacion-source';
import { keepRemAfterLastIndec, toYearOverYearInflacion } from './normalize/inflacion';
import { getIndicatorData } from './storage';
import { LEGEND_BACKGROUND, mixHexColors } from './color-contrast';

import { getRawData } from './db';
import { COST_OF_LIVING_MODEL, calculateCostOfLivingBurden, fetchCostOfLivingIndices } from './purchasing-power-cost';
import { buildRigiChartData, rigiTotals, type RigiApproval } from './investments-source';
import { getInversiones } from './db/inversiones';
import { getDeudaVencimientos } from './db/deuda';
import { partialCuts, publicSpendingChartRows } from './normalize/gasto';
import { argentinaToday, MONTH_NAMES_ES } from './normalize/dates';
import { PRESUPUESTO_EXPENSE_SERIES, PRESUPUESTO_RESOURCE_SERIES } from './presupuesto/schema';
import { fetchPresupuestoRubrosChartData } from './presupuesto-source';
import { prepareEmisionChartData } from './emision-chart';
import { SEMANTIC_COLORS, SERIES_PALETTE, UI_COLORS, withAlpha } from '@/lib/theme/colors';

type DetailConfig = Omit<IndicatorCompositeViewProps, 'title' | 'subtitle'> & { subtitle?: string };

export async function getIndicatorDetailConfig(indicator: Indicator): Promise<DetailConfig | null> {
    if (indicator.id === 'bma') return bmaConfig(indicator);
    if (indicator.id === 'depositos-prestamos') return depositosPrestamosConfig(indicator);
    if (indicator.id === 'poder-adquisitivo') return poderConfig(indicator);
    if (indicator.id === 'emae') return emaeConfig(indicator);
    if (indicator.id === 'emision') return emisionConfig(indicator);
    if (indicator.id === 'recaudacion') return recaudacionConfig(indicator);
    if (indicator.id === 'inversiones') return investmentsConfig(indicator);
    if (indicator.id === 'deuda') return deudaConfig(indicator);
    if (indicator.id === 'gasto-publico') return publicSpendingConfig(indicator);
    if (indicator.id === 'presupuesto-nacional') return presupuestoNacionalConfig(indicator);
    if (indicator.id === 'pobreza') return pobrezaConfig(indicator);
    if (indicator.id === 'inflacion') return inflacionConfig(indicator);
    if (indicator.id === 'icg') return icgConfig(indicator);
    if (indicator.id === 'sipa') return sipaConfig(indicator);
    if (indicator.id === 'balanza-comercial') return balanzaConfig(indicator);
    return null;
}

async function publicSpendingConfig(indicator: Indicator): Promise<DetailConfig> {
    const data = publicSpendingChartRows(await getIndicatorData(indicator.id) as unknown as GastoNormalizedRow[]);
    const currentYear = argentinaToday().slice(0, 4);
    const lastYear = data.at(-1)?.fecha;
    const staleNote = lastYear && lastYear < currentYear ? ` | Sin datos de ${currentYear}: se muestra el último dato guardado (${lastYear})` : '';
    const partialRow = data.find(row => row.partial === true);
    const estimateYears = data.filter(row => row.estimate === true).map(row => row.fecha).join(', ');
    const partialYear = partialRow?.fecha;
    const cuts = partialRow ? partialCuts(String(partialRow.partialAsOf), Number(partialRow.partialQuarters)) : { nation: '', provinces: '' };
    const cutsLabel = `Nación al ${cuts.nation}, provincias al ${cuts.provinces}`;
    const hasProjection = partialRow?.totalAnnualized != null;
    // Tooltip-only series: the per-component projection is listed for the partial year without drawing anything.
    if (partialRow) partialRow.totalProjected = partialRow.totalAnnualized;
    if (partialRow) partialRow.tooltipHeader = `${partialYear} · Nación al ${cuts.nation.slice(0, 5)}, provincias al ${cuts.provinces.slice(0, 5)}`;
    const projectionSection = `${partialYear} estimado`;
    const projectionTooltip = (key: string, name: string, tooltipColor: string): AreaConfig => ({ key, name, color: 'transparent', tooltipColor, tooltipSection: projectionSection, type: 'line', strokeWidth: 0, showDots: false, hideInLegend: true });
    const projectionAreas: AreaConfig[] = hasProjection ? [
        // Dotted ghost segment stacked on the accumulated bar, up to the annualized total.
        { key: 'annualizedGap', name: 'Anualizado (proyección lineal)', color: UI_COLORS.imperialGold, type: 'bar', stackId: 'spending', fill: false, dash: [3, 3], borderColor: UI_COLORS.imperialGold, borderWidth: 1.5, openBottom: true, preliminaryBlink: true, hideInLegend: true, hideInTooltip: true },
        projectionTooltip('nationAnnualized', 'Nación', SERIES_PALETTE.violet),
        projectionTooltip('provincesAnnualized', 'Provincias', SERIES_PALETTE.blueMid),
        projectionTooltip('municipalitiesAnnualized', 'Municipios', SERIES_PALETTE.skyLight),
        projectionTooltip('interestAnnualized', 'Intereses', SEMANTIC_COLORS.muted),
        // Separate key: the dotted line's 2025 connector point must not list the projection in the 2025 tooltip.
        projectionTooltip('totalProjected', 'Total', UI_COLORS.imperialGold),
        { key: 'totalAnnualized', name: 'Total anualizado', hideInTooltip: true, color: withAlpha(UI_COLORS.imperialGold, 0.9), type: 'line', strokeWidth: 2, showDots: true, dash: [2, 3], legendKey: 'total', hideInLegend: true },
    ] : [];
    const areas: AreaConfig[] = [
        { key: 'nation', name: 'Nación', color: SERIES_PALETTE.violet, type: 'bar', stackId: 'spending', preliminaryKey: 'preliminary', preliminaryFillPattern: 'diagonal-stripes', preliminaryLabel: 'Preliminar: cifras MECON' },
        { key: 'provinces', name: 'Provincias', color: SERIES_PALETTE.blueMid, type: 'bar', stackId: 'spending', preliminaryKey: 'preliminary', preliminaryFillPattern: 'diagonal-stripes' },
        { key: 'municipalities', name: 'Municipios', color: SERIES_PALETTE.skyLight, type: 'bar', stackId: 'spending', preliminaryKey: 'preliminary', preliminaryFillPattern: 'diagonal-stripes' },
        { key: 'interest', name: 'Intereses', color: SEMANTIC_COLORS.muted, type: 'bar', stackId: 'spending', preliminaryKey: 'preliminary', preliminaryFillPattern: 'diagonal-stripes' },
        { key: 'nationEstimate', name: 'Nación', color: SERIES_PALETTE.violet, type: 'bar', stackId: 'spending', preliminaryKey: 'estimate', preliminaryColor: withAlpha(SERIES_PALETTE.violet, 0.45), legendKey: 'nation', hideInLegend: true, preliminaryLabel: `Estimación ${estimateYears}: ejecución anual DGSIAF y APNF` },
        { key: 'provincesEstimate', name: 'Provincias', color: SERIES_PALETTE.blueMid, type: 'bar', stackId: 'spending', preliminaryKey: 'estimate', preliminaryColor: withAlpha(SERIES_PALETTE.blueMid, 0.45), legendKey: 'provinces', hideInLegend: true },
        { key: 'municipalitiesEstimate', name: 'Municipios (estimado)', color: SERIES_PALETTE.skyLight, type: 'bar', stackId: 'spending', preliminaryKey: 'estimate', preliminaryColor: withAlpha(SERIES_PALETTE.skyLight, 0.45), legendKey: 'municipalities', hideInLegend: true },
        { key: 'interestEstimate', name: 'Intereses', color: SEMANTIC_COLORS.muted, type: 'bar', stackId: 'spending', preliminaryKey: 'estimate', preliminaryColor: withAlpha(SEMANTIC_COLORS.muted, 0.45), legendKey: 'interest', hideInLegend: true },
        { key: 'nationPartial', name: 'Nación', color: SERIES_PALETTE.violet, type: 'bar', stackId: 'spending', preliminaryKey: 'partial', preliminaryColor: withAlpha(SERIES_PALETTE.violet, 0.45), preliminaryBlink: true, legendKey: 'nation', hideInLegend: true, preliminaryLabel: `${partialYear} parcial: ${cutsLabel}` },
        { key: 'provincesPartial', name: 'Provincias', color: SERIES_PALETTE.blueMid, type: 'bar', stackId: 'spending', preliminaryKey: 'partial', preliminaryColor: withAlpha(SERIES_PALETTE.blueMid, 0.45), preliminaryBlink: true, legendKey: 'provinces', hideInLegend: true },
        { key: 'municipalitiesPartial', name: 'Municipios (estimado)', color: SERIES_PALETTE.skyLight, type: 'bar', stackId: 'spending', preliminaryKey: 'partial', preliminaryColor: withAlpha(SERIES_PALETTE.skyLight, 0.45), preliminaryBlink: true, legendKey: 'municipalities', hideInLegend: true },
        { key: 'interestPartial', name: 'Intereses', color: SEMANTIC_COLORS.muted, type: 'bar', stackId: 'spending', preliminaryKey: 'partial', preliminaryColor: withAlpha(SEMANTIC_COLORS.muted, 0.45), preliminaryBlink: true, legendKey: 'interest', hideInLegend: true },
        { key: 'total', name: 'Gasto total', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 3, showDots: false, hideInTooltip: true },
        { key: 'totalEstimate', name: 'Gasto total estimado', color: withAlpha(UI_COLORS.imperialGold, 0.7), type: 'line', strokeWidth: 3, showDots: false, dash: [6, 3], legendKey: 'total', hideInLegend: true, hideInTooltip: true },
        ...projectionAreas,
    ];
    const methodology: MethodologyItem[] = [
        { title: 'Alcance', description: 'Erogaciones corrientes y de capital devengadas por el Sector Público No Financiero de Nación, provincias, CABA y municipios, incluyendo obras sociales.' },
        { title: 'Consolidación', description: 'MECON imputa el gasto en el nivel de gobierno ejecutor y elimina transferencias entre niveles para evitar duplicaciones.' },
        { title: 'Gasto primario', description: 'Nación, provincias y municipios se muestran netos de servicios de la deuda pública. Los intereses de los tres niveles se presentan como un componente separado.' },
        { title: 'Serie oficial', description: 'Base de Gasto Público Consolidado 1980-2024 del Ministerio de Economía, actualizada en marzo de 2026. MECON identifica 2021-2024 como cifras provisionales.' },
        ...(estimateYears ? [
            { title: `Estimación ${estimateYears}`, description: `Año cerrado que MECON aún no publicó en la serie consolidada; se calcula con las mismas fuentes oficiales que el año en curso, con la ejecución anual completa (DGSIAF y APNF al 4º trimestre), y pasa a dato oficial cuando MECON lo publique.` },
        ] : []),
        { title: 'Municipios: estimado', description: `Sin datos de ejecución municipal: se aplica la relación municipios/provincias ${partialRow?.partialBridgeYear ?? 2024} al gasto provincial acumulado. Es una estimación, no un dato.` },
        { title: 'Método de los años sin serie oficial', description: `Nación: gasto primario devengado (DGSIAF) llevado al alcance de la serie oficial con la relación de nivel ${partialRow?.partialBridgeYear ?? 'del último año común'} entre ambas fuentes (corrección de cobertura, no de tiempo). Provincias: ejecución acumulada APNF. Intereses: devengado nacional, rentas de la propiedad provinciales y la proporción municipal. Denominador: PBI de la Ley de Presupuesto de cada año.` },
        ...(partialRow ? [
            { title: `Parcial ${partialYear}`, description: `La barra ${partialYear} es el gasto acumulado, no el año completo, con cortes distintos: Nación (DGSIAF) al ${cuts.nation}; provincias (APNF) al ${cuts.provinces} (${partialRow.partialQuarters}º trimestre), y municipios e intereses subnacionales derivan de provincias. No es comparable con años cerrados; se muestra atenuada y parpadeante, con línea punteada, y se actualiza en cada corte.` },
        ] : []),
        ...(hasProjection ? [
            { title: `Anualizado ${partialYear}`, description: `Recuadro y línea punteados: proyección lineal, no un pronóstico, del acumulado al año completo (Nación por días transcurridos al ${cuts.nation}; provincias, municipios e intereses subnacionales ×4/${partialRow?.partialQuarters} desde el ${cuts.provinces}). Por eso el salto es mayor en provincias y municipios: su acumulado llega solo al ${cuts.provinces}. Sesgada por la estacionalidad del gasto (p. ej. aguinaldo en junio y diciembre). El valor principal sigue siendo el acumulado.` },
        ] : []),
        { title: 'Lectura', description: 'Las barras muestran la composición por nivel de gobierno e intereses. La línea dorada representa la suma de los cuatro componentes; el tramo punteado llega al total anualizado del año en curso (proyección lineal).' },
    ];

    return {
        subtitle: `Fuente: ${indicator.fuente} | Devengado anual${partialRow ? ` + ${partialYear} acumulado (${cutsLabel})` : ''}${staleNote}`,
        chartTitle: 'Gasto primario consolidado más intereses',
        data,
        areas,
        methodology,
        valueFormat: 'percent',
        yAxisDecimals: 0,
        yAxisLabel: '% del PBI',
        leftYAxisDomain: [0, 55],
        showTooltipTotal: true,
        indicatorId: indicator.id,
    };
}

async function presupuestoNacionalConfig(indicator: Indicator): Promise<DetailConfig> {
    const data = await fetchPresupuestoRubrosChartData();
    const areas: AreaConfig[] = [
        ...PRESUPUESTO_RESOURCE_SERIES.map((item, index) => ({
            key: item.key,
            name: item.label,
            color: item.color,
            type: 'bar' as const,
            stackId: 'presupuesto',
            preliminaryKey: 'preliminary',
            proposalKey: 'proyecto',
            proposalFillPattern: 'diagonal-stripes' as const,
            ...(index === 0 ? {
                preliminaryLabel: 'Prórroga (sin ley propia): 2024 y 2025',
                proposalLabel: 'Proyecto (aún no ley): 2027',
            } : {}),
        })),
        ...PRESUPUESTO_EXPENSE_SERIES.map(item => ({
            key: item.key,
            name: item.label,
            color: item.color,
            type: 'bar' as const,
            stackId: 'presupuesto',
            preliminaryKey: 'preliminary',
            proposalKey: 'proyecto',
            proposalFillPattern: 'diagonal-stripes' as const,
        })),
        { key: 'resultado', name: 'Resultado financiero', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2 },
    ];
    const methodology: MethodologyItem[] = [
        { title: 'Fuente', description: 'Presupuesto anual de la Administración Nacional según informes ciudadano ONP (crédito/recurso vigente). 2026 toma la Ley de Presupuesto. 2027 toma el proyecto de ley enviado al Congreso el 15/09/2026.' },
        { title: 'Lectura', description: 'Rubros de recursos hacia arriba y de gasto hacia abajo, como porcentaje del PBI presupuestado del ejercicio. La línea dorada es el resultado financiero presupuestado. Barras atenuadas: prórroga. Barras rayadas: proyecto aún no sancionado.' },
        { title: 'Recursos', description: 'Tributarios, aportes y contribuciones a la seguridad social, otros ingresos corrientes y recursos de capital.' },
        { title: 'Gastos', description: 'Prestaciones de la seguridad social, gastos de consumo y operación, transferencias corrientes, intereses y gastos de capital.' },
        { title: 'Prórrogas 2024-2025', description: 'Sin ley de presupuesto propia. 2024 rige por Decreto 88/2023 (prórroga de la Ley 27.701/2023). 2025 continúa bajo el mismo régimen de prórroga, con créditos redistribuidos por decisión administrativa.' },
        { title: 'Proyecto 2027', description: 'Ingresó a Diputados el 15/09/2026. Aún no es ley; el debate en comisión está previsto para octubre. Cifras del mensaje ONP del proyecto.' },
        { title: 'Detalle', description: 'El techo de recursos se ve casi plano porque el gráfico usa el PBI presupuestado de cada ejercicio: recursos y denominador se estiman juntos, así que la ratio % PBI cambia poco entre años.' },
    ];

    return {
        subtitle: `Fuente: ${indicator.fuente}`,
        chartTitle: 'Recursos y gastos del Presupuesto Nacional',
        data,
        areas,
        methodology,
        valueFormat: 'percent',
        yAxisDecimals: 1,
        yAxisLabel: '% del PBI',
        leftYAxisDomain: 'auto-pad',
        showTooltipTotal: false,
        indicatorId: indicator.id,
        views: [{
            id: 'por-rubro',
            label: 'Por rubro',
            chartTitle: 'Recursos y gastos del Presupuesto Nacional',
            data,
            areas,
            methodology,
            valueFormat: 'percent',
            yAxisDecimals: 1,
            yAxisLabel: '% del PBI',
            leftYAxisDomain: 'auto-pad',
            showTooltipTotal: false,
            referenceLines: [{ value: 0, color: SERIES_PALETTE.slateDark, dash: [4, 4] }],
        }],
    };
}

async function investmentsConfig(indicator: Indicator): Promise<DetailConfig> {
    const stored = await getInversiones();
    const totals = rigiTotals(stored.observations);
    const updatedAt = totals ? fechaLarga(totals.updatedAt) : 'sin datos';
    const areas: AreaConfig[] = [
        { key: 'aprobadas', name: 'Aprobadas acumuladas', color: UI_COLORS.imperialGold, type: 'bar', stackId: 'inversiones', maxBarSize: 54 },
        { key: 'en_evaluacion', name: 'En evaluación', color: UI_COLORS.imperialCyan, type: 'bar', stackId: 'inversiones', maxBarSize: 54 },
        { key: 'anunciadas', name: 'Otras anunciadas', color: SERIES_PALETTE.purple, type: 'bar', stackId: 'inversiones', maxBarSize: 54 },
        { key: 'confirmadas', name: 'Otras confirmadas', color: SEMANTIC_COLORS.positive, type: 'bar', stackId: 'inversiones', maxBarSize: 54 },
    ];
    const methodology = [
        { title: 'Lectura', description: 'Cada barra mensual apila la inversión aprobada acumulada y la inversión en evaluación. Si durante un mes no se publica ninguna novedad, se repite el valor del mes anterior.' },
        { title: 'Aprobadas', description: `El tramo amarillo acumula los proyectos en el mes de sanción de cada resolución.${totals ? ` Al ${updatedAt} comprende ${totals.approved.projects} proyectos por USD ${MILLONES.format(totals.approved.amountUsdMillions)} millones.` : ''}` },
        { title: 'En evaluación', description: `El tramo celeste se actualiza cuando existe una nueva cifra publicada y se mantiene sin cambios hasta la siguiente.${totals ? ` El último dato registra ${totals.underEvaluation.projects ?? 'sin dato de'} proyectos por USD ${MILLONES.format(totals.underEvaluation.amountUsdMillions)} millones.` : ''}` },
        ...unlinkedDatesNote(stored.approvals),
        { title: 'Variación', description: 'La diferencia entre barras muestra el cambio neto conocido: puede incluir nuevas presentaciones, aprobaciones, rechazos, retiros y revisiones de montos.' },
        { title: 'Otras anunciadas', description: 'Proyectos fuera del RIGI con empresa, ubicación, monto y anuncio formal publicados. Se excluyen rumores, memorandos de entendimiento, planes generales y proyectos sin monto atribuible.' },
        { title: 'Otras confirmadas', description: 'Proyectos fuera del RIGI que alcanzaron financiamiento cerrado, contrato vinculante, adjudicación formal o inicio documentado de construcción. Al confirmarse, el monto pasa desde anunciadas sin duplicarse.' },
        { title: 'Cobertura no RIGI', description: 'Cobertura conservadora desde enero de 2017 de energía, minería, industria, agroindustria, logística e infraestructura. Los montos con la expresión “más de” se registran por su mínimo publicado.' },
        { title: 'Comparabilidad', description: 'Las observaciones anteriores a junio de 2026 provienen de Bloomberg Línea e Infobae sobre datos oficiales e inventarios de proyectos. Los montos pueden incorporar revisiones de alcance mientras los expedientes estaban en evaluación.' },
        { title: 'Proyectos compartidos', description: 'Los proyectos informados en más de una provincia se contabilizan una sola vez en el total aprobado.' },
        { title: 'Cobertura', description: `Montos publicados por el Ministerio de Economía para el Régimen de Incentivo para Grandes Inversiones (RIGI), actualizados al ${updatedAt}.` },
    ];

    return {
        subtitle: `Fuente: ${indicator.fuente} | Inversión en millones de USD`,
        chartTitle: 'Evolución mensual de inversiones RIGI por estado',
        data: buildRigiChartData(stored),
        areas,
        methodology,
        valueFormat: 'millions',
        yAxisLabel: 'millones de USD',
        leftYAxisDomain: 'auto',
        showTooltipTotal: true,
        indicatorId: indicator.id,
    };
}

const MILLONES = new Intl.NumberFormat('es-AR');
/** Methodology entry listing approvals dated by first appearance instead of a resolution; none without notes. */
function unlinkedDatesNote(approvals: RigiApproval[]) {
    const noted = approvals.filter(approval => approval.note).map(approval => `${approval.note} (${mesLargo(approval.month)})`);
    if (noted.length === 0) return [];
    const names = noted.length === 1 ? noted[0] : `${noted.slice(0, -1).join(', ')} y ${noted[noted.length - 1]}`;
    return [{ title: 'Fechas sin resolución enlazada', description: `${names} se asigna${noted.length === 1 ? '' : 'n'} al mes de su primera aparición comprobable en los totales oficiales.` }];
}

function mesLargo(iso: string): string {
    const [year, month] = iso.split('-').map(Number);
    return `${MESES_LARGOS[month - 1]} de ${year}`;
}

const MESES_LARGOS = MONTH_NAMES_ES;

function fechaLarga(iso: string): string {
    const [year, month, day] = iso.split('-').map(Number);
    return `${day} de ${MESES_LARGOS[month - 1]} de ${year}`;
}

async function bmaConfig(indicator: Indicator): Promise<DetailConfig> {
    const areas: AreaConfig[] = [
        { key: 'BMAmplia', name: 'Base Monetaria AMPLIA', color: UI_COLORS.imperialGold, stackId: '2', type: 'monotone' },
        { key: 'BaseMonetaria', name: 'Base Monetaria', color: SERIES_PALETTE.periwinkle },
        { key: 'PasivosRemunerados', name: 'Pasivos Remunerados', color: SERIES_PALETTE.redMuted },
        { key: 'DepositosTesoro', name: 'Depósitos del Gobierno Nac. y Otros', color: SERIES_PALETTE.greenMuted },
    ];
    const methodology: MethodologyItem[] = [
        { title: 'Base Monetaria', description: 'Promedio mensual de los saldos diarios nominales informados por el BCRA (variable 15).' },
        { title: 'Pasivos Remunerados', description: 'Promedio mensual de la suma de los saldos nominales de Pases (152), LELIQ/NOTALQ (155), LEFI (196) y Otros (198).' },
        { title: 'Depósitos del Gobierno', description: 'Promedio de los saldos nominales de la variable 1264 del BCRA en cuatro cortes mensuales: 7, 15, 23 y fin de mes.' },
        { title: 'Base Monetaria Amplia', description: 'Suma de Base Monetaria, Pasivos Remunerados y Depósitos del Gobierno.' },
        { title: 'Millones de pesos nominales', description: 'Muestra los promedios mensuales en millones de pesos corrientes, sin ajuste por inflación.' },
        { title: 'Porcentaje del PBI real', description: 'Deflacta cada agregado monetario con el IPC núcleo, lo expresa a precios de enero de 2017 y lo divide por el PBI real desestacionalizado de INDEC expresado en la misma base.' },
    ];
    const percentageData = await getIndicatorData('bma');
    const millionsData = percentageData.map(row => ({
        ...row,
        BaseMonetaria: row.BaseMonetariaMillones,
        PasivosRemunerados: row.PasivosRemuneradosMillones,
        DepositosTesoro: row.DepositosTesoroMillones,
        BMAmplia: row.BMAmpliaMillones,
    }));
    const modes: ChartModeConfig[] = [
        { id: 'pbi', label: '% PBI', chartTitle: 'Descomposición de Base Monetaria', data: percentageData, yAxisLabel: '% de PBI real', valueFormat: 'percent', leftYAxisDomain: [0, 'auto'] },
        { id: 'millones', label: '$ millones', chartTitle: 'Descomposición de Base Monetaria', data: millionsData, yAxisLabel: '$ millones nominales', valueFormat: 'millions', leftYAxisDomain: [0, 'auto'] },
    ];
    return { subtitle: `Fuente: BCRA e INDEC | Dato: ${indicator.dato}`, chartTitle: 'Descomposición de Base Monetaria', data: percentageData, areas, methodology, valueFormat: 'percent', yAxisLabel: '% de PBI real', leftYAxisDomain: [0, 'auto'], views: [{ id: 'unidad', label: 'Unidad', chartTitle: 'Descomposición de Base Monetaria', areas, methodology, modes }] };
}

async function depositosPrestamosConfig(indicator: Indicator): Promise<DetailConfig> {
    const normalizedData = await getIndicatorData('depositos-prestamos');
    const hasMorosidad = normalizedData.some(row => row.moraIrregularPct != null || row.moraTotalIrregularPct != null || row.moraFamiliasPct != null || row.moraPnfcHasta29Pct != null);
    const data = (hasMorosidad ? normalizedData : normalizeDepositosPrestamos(await getRawData('depositos-prestamos'))) as ChartDataRow[];
    const depositosData = data.filter(row => row.depositosTotalPbi != null || row.prestamosTotalPbi != null);
    const methodology: MethodologyItem[] = [
        { title: 'Sector privado', description: 'Stocks informados diariamente por el BCRA: depósitos en pesos (100), depósitos en moneda extranjera (108), préstamos en pesos (117) y préstamos en moneda extranjera (125).' },
        { title: 'Sector público', description: 'Stocks informados diariamente por el BCRA: depósitos en pesos (1455), depósitos en moneda extranjera (1493), préstamos en pesos (1313) y préstamos en moneda extranjera (1327).' },
        { title: 'Cierre mensual', description: 'Para cada serie se toma la última observación disponible de cada mes desde enero de 2017.' },
        { title: 'Moneda extranjera', description: 'Los stocks publicados en millones de USD se convierten a pesos con el tipo de cambio minorista (promedio vendedor) del BCRA (variable 4) vigente al cierre mensual.' },
        { title: 'Valores constantes', description: 'Los saldos en pesos se deflactan con el IPC núcleo de INDEC y se expresan en millones de pesos de enero de 2026.' },
        { title: 'Porcentaje del PBI real', description: 'Los saldos constantes se dividen por el PBI real desestacionalizado mensual, estimado con los anclajes trimestrales de PBI y el EMAE de INDEC.' },
    ];
    const areas: AreaConfig[] = [
        { key: 'depositosPrivadosPesos', name: 'Depósitos privados en pesos', color: SERIES_PALETTE.blue, type: 'bar', stackId: 'depositos', preliminaryKey: 'preliminary', preliminaryColor: SERIES_PALETTE.skySoft, preliminaryLabel: 'Preliminar: mes en curso' },
        { key: 'depositosPublicosPesos', name: 'Depósitos públicos en pesos', color: SERIES_PALETTE.skyPale, type: 'bar', stackId: 'depositos', preliminaryKey: 'preliminary', preliminaryColor: SERIES_PALETTE.skyFaint },
        { key: 'depositosPrivadosUsd', name: 'Depósitos privados en dólares', color: SERIES_PALETTE.greenDark, type: 'bar', stackId: 'depositos', preliminaryKey: 'preliminary', preliminaryColor: SERIES_PALETTE.limeSoft },
        { key: 'depositosPublicosUsd', name: 'Depósitos públicos en dólares', color: SERIES_PALETTE.olive, type: 'bar', stackId: 'depositos', preliminaryKey: 'preliminary', preliminaryColor: SERIES_PALETTE.limeFaint },
        { key: 'depositosTotales', name: 'Depósitos totales', color: SERIES_PALETTE.goldDark, type: 'line', strokeWidth: 3, showDots: false, tooltipFallbackKey: 'depositosTotalesPreliminary' },
        { key: 'depositosTotalesPreliminary', name: 'Depósitos totales', color: SERIES_PALETTE.goldBright, type: 'line', strokeWidth: 4, showDots: false, legendKey: 'depositosTotales', hideInLegend: true, hideInTooltip: true, revealStrokeAfterPercent: 50 },
        { key: 'prestamosTotales', name: 'Préstamos totales', color: SERIES_PALETTE.redDeep, type: 'line', strokeWidth: 3, showDots: false, tooltipFallbackKey: 'prestamosTotalesPreliminary' },
        { key: 'prestamosTotalesPreliminary', name: 'Préstamos totales', color: SERIES_PALETTE.redSoft, type: 'line', strokeWidth: 4, showDots: false, legendKey: 'prestamosTotales', hideInLegend: true, hideInTooltip: true, revealStrokeAfterPercent: 50 },
        { key: 'prestamosUsd', name: 'Préstamos en dólares', color: SERIES_PALETTE.greenDeep, type: 'line', strokeWidth: 3, showDots: false, tooltipFallbackKey: 'prestamosUsdPreliminary' },
        { key: 'prestamosUsdPreliminary', name: 'Préstamos en dólares', color: SERIES_PALETTE.limePale, type: 'line', strokeWidth: 4, showDots: false, legendKey: 'prestamosUsd', hideInLegend: true, hideInTooltip: true, revealStrokeAfterPercent: 50 },
    ];
    const add = (privateValue: unknown, publicValue: unknown) => {
        if (privateValue == null || publicValue == null) return null;
        return Number(privateValue) + Number(publicValue);
    };
    const currentMonth = argentinaToday().slice(0, 7);
    const withPreliminaryLines = (rows: ChartDataRow[]) => rows.map((row, index) => {
        const isPreliminary = row.iso_fecha?.slice(0, 7) === currentMonth;
        const precedesPreliminary = rows[index + 1]?.iso_fecha?.slice(0, 7) === currentMonth;
        const twoMonthsBeforePreliminary = rows[index + 2]?.iso_fecha?.slice(0, 7) === currentMonth;
        const preliminarySegment = isPreliminary || precedesPreliminary || twoMonthsBeforePreliminary;
        return {
            ...row,
            preliminary: isPreliminary,
            depositosTotalesPreliminary: preliminarySegment ? row.depositosTotales : null,
            prestamosTotalesPreliminary: preliminarySegment ? row.prestamosTotales : null,
            prestamosUsdPreliminary: preliminarySegment ? row.prestamosUsd : null,
        };
    });
    const modes: ChartModeConfig[] = [
        {
            id: 'pbi',
            label: '% PBI',
            chartTitle: 'Stock de depósitos y préstamos del sector privado',
            data: withPreliminaryLines(depositosData.map(row => ({
                ...row,
                depositosPrivadosPesos: row.depositosPesosPbi,
                depositosPrivadosUsd: row.depositosUsdPbi,
                depositosPublicosPesos: row.depositosPublicosPesosPbi,
                depositosPublicosUsd: row.depositosPublicosUsdPbi,
                depositosTotales: add(row.depositosTotalPbi, add(row.depositosPublicosPesosPbi, row.depositosPublicosUsdPbi)),
                prestamosTotales: add(
                    add(row.prestamosPesosPbi, row.prestamosPublicosPesosPbi),
                    add(row.prestamosUsdPbi, row.prestamosPublicosUsdPbi),
                ),
                prestamosUsd: add(row.prestamosUsdPbi, row.prestamosPublicosUsdPbi),
            }))),
            yAxisLabel: '% de PBI real',
            valueFormat: 'percent',
            leftYAxisDomain: [0, 'auto'],
        },
        {
            id: 'constantes',
            label: '$ constantes',
            chartTitle: 'Stock de depósitos y préstamos del sector privado',
            data: withPreliminaryLines(depositosData.map(row => ({
                ...row,
                depositosPrivadosPesos: row.depositosPesosConstantes,
                depositosPrivadosUsd: row.depositosUsdConstantes,
                depositosPublicosPesos: row.depositosPublicosPesosConstantes,
                depositosPublicosUsd: row.depositosPublicosUsdConstantes,
                depositosTotales: add(
                    add(row.depositosPesosConstantes, row.depositosUsdConstantes),
                    add(row.depositosPublicosPesosConstantes, row.depositosPublicosUsdConstantes),
                ),
                prestamosTotales: add(
                    add(row.prestamosPesosConstantes, row.prestamosPublicosPesosConstantes),
                    add(row.prestamosUsdConstantes, row.prestamosPublicosUsdConstantes),
                ),
                prestamosUsd: add(row.prestamosUsdConstantes, row.prestamosPublicosUsdConstantes),
            }))),
            yAxisLabel: '$ millones de enero de 2026',
            valueFormat: 'millions',
            leftYAxisDomain: [0, 'auto'],
        },
    ];
    const moraAreas: AreaConfig[] = [
        { key: 'moraIrregular', name: 'Irregular (situaciones 2 a 4)', color: SEMANTIC_COLORS.warning, type: 'bar', stackId: 'situacion', maxBarSize: 72 },
        { key: 'moraIncobrable', name: 'Incobrable (situaciones 5 y 6)', color: SERIES_PALETTE.redDark, type: 'bar', stackId: 'situacion', maxBarSize: 72 },
        { key: 'moraTotalActual', name: 'Ratio de irregularidad desde oct-2020', color: UI_COLORS.white, type: 'line', strokeWidth: 3, showDots: false },
    ];
    const moraData = data.filter(row => row.moraIrregularPct != null || row.moraTotalIrregularPct != null).map(row => ({
        ...row,
        moraIrregular: row.moraIrregularPct,
        moraIncobrable: row.moraIncobrablePct,
        moraTotalActual: row.moraTotalIrregularPct,
    }));
    const debtorSectorAreas: AreaConfig[] = [
        { key: 'moraFamiliasPct', name: 'Familias', color: SEMANTIC_COLORS.warning, type: 'line', strokeWidth: 2.5, showDots: false },
        { key: 'moraEmpresasPct', name: 'Empresas', color: SERIES_PALETTE.sky, type: 'line', strokeWidth: 2.5, showDots: false },
    ];
    const debtorSectorData = data.filter(row => row.moraFamiliasPct != null || row.moraEmpresasPct != null);
    const situationMethodology: MethodologyItem[] = [
        { title: 'Fuente', description: 'BCRA. El desglose histórico se obtiene de las series del estado de situación de deudores publicadas en datos.gob.ar. El tramo vigente proviene del anexo XLSX del Informe sobre Bancos.' },
        { title: 'Período', description: 'Desglose por situación entre junio de 1994 y septiembre de 2020. Ratio agregado desde octubre de 2020; último dato disponible: junio de 2026.' },
        { title: 'Desglose histórico', description: 'Entre junio de 1994 y septiembre de 2020 se usa el estado de situación de deudores del BCRA. La barra suma irregular (situaciones 2, 3 y 4) e incobrable (situaciones 5 y 6), cada una como porcentaje de las financiaciones totales. La cartera normal no se muestra.' },
        { title: 'Serie vigente', description: 'La línea muestra la cartera irregular en situaciones 3, 4, 5 y 6 del sector privado no financiero, dividida por las financiaciones totales a ese sector.' },
        { title: 'Cambio metodológico', description: 'La línea posterior a septiembre de 2020 no desagrega situaciones y no es una continuación homogénea de las barras. No se interpolan categorías ni meses faltantes.' },
    ];
    const debtorSectorMethodology: MethodologyItem[] = [
        { title: 'Fuente', description: 'BCRA, anexo XLSX del Informe sobre Bancos, hoja “Calidad de Cartera (por líneas)”.' },
        { title: 'Período', description: 'Serie mensual desde enero de 2010. Último dato disponible: junio de 2026.' },
        { title: 'Familias', description: 'Financiaciones otorgadas a personas humanas, excepto las que tienen destino comercial.' },
        { title: 'Empresas', description: 'Financiaciones otorgadas a personas jurídicas y crédito comercial otorgado a personas humanas. No incluye financiaciones a residentes en el exterior.' },
        { title: 'Cálculo', description: 'Cada línea divide la cartera irregular del sector, clasificada en situaciones 3, 4, 5 y 6, por las financiaciones totales de ese mismo sector. Las líneas no representan su participación dentro de la mora total.' },
    ];
    const pnfcMethodology = (breakdownId: string): MethodologyItem[] => {
        const common: MethodologyItem[] = [
            { title: 'Fuente', description: 'BCRA, Anexo estadístico de Proveedores No Financieros de Crédito, informe de junio de 2026.' },
            { title: 'Período', description: 'Serie mensual entre enero de 2018 y febrero de 2026.' },
            { title: 'Universo', description: 'Financiaciones informadas por Proveedores No Financieros de Crédito. No corresponde a préstamos otorgados por bancos y otras entidades financieras.' },
            { title: 'Cálculo', description: 'Cada línea divide el saldo irregular de la categoría por su propio saldo financiado. Las categorías son aperturas independientes y sus porcentajes no deben sumarse.' },
        ];
        if (breakdownId === 'edad') return [...common,
            { title: 'Apertura', description: 'Personas de hasta 29 años, de 30 a 64 años y de 65 años o más, agrupadas por la edad informada para la persona deudora.' },
        ];
        if (breakdownId === 'proveedor') return [...common,
            { title: 'Apertura', description: 'Clasificación por grupo del proveedor que otorgó el financiamiento: cooperativas y mutuales, fintech, leasing y factoring, cadenas comerciales, emisoras de tarjetas y resto.' },
            { title: 'Electrodomésticos', description: 'Identifica al proveedor que vende electrodomésticos, no el artículo financiado. No permite distinguir televisores, teléfonos, muebles u otros productos.' },
        ];
        return [...common,
            { title: 'Apertura', description: 'Clasificación por tipo de asistencia: tarjetas de crédito, préstamos personales y resto de asistencias.' },
        ];
    };
    const moraModes: ChartModeConfig[] = [
        {
            id: 'situacion',
            label: 'Situación crediticia',
            chartTitle: 'Morosidad',
            data: moraData,
            areas: moraAreas,
            yAxisLabel: '% del saldo financiado',
            valueFormat: 'percent',
            leftYAxisDomain: [0, 'auto'],
            methodology: situationMethodology,
        },
        {
            id: 'sector',
            label: 'Sector deudor',
            chartTitle: 'Morosidad por sector deudor',
            data: debtorSectorData,
            areas: debtorSectorAreas,
            yAxisLabel: '% del saldo financiado',
            valueFormat: 'percent',
            leftYAxisDomain: [0, 'auto'],
            methodology: debtorSectorMethodology,
        },
        ...PNFC_BREAKDOWNS.map((breakdown): ChartModeConfig => {
            const areas: AreaConfig[] = breakdown.series.map(series => ({
                key: series.normalizedKey,
                name: series.name,
                color: series.color,
                type: 'line',
                strokeWidth: 2,
                showDots: false,
            }));
            return {
                id: breakdown.id,
                label: breakdown.label,
                chartTitle: `Morosidad por ${breakdown.label.toLowerCase()}`,
                data: data.filter(row => areas.some(area => row[area.key] != null)),
                areas,
                yAxisLabel: '% del saldo financiado',
                valueFormat: 'percent',
                leftYAxisDomain: [0, 'auto'],
                methodology: pnfcMethodology(breakdown.id),
            };
        }),
    ];

    return {
        subtitle: `Fuente: BCRA e INDEC | Dato: ${indicator.dato}`,
        chartTitle: 'Stock de depósitos y préstamos del sector privado',
        data: modes[0].data,
        areas,
        methodology,
        valueFormat: 'percent',
        yAxisLabel: '% de PBI real',
        leftYAxisDomain: [0, 'auto'],
        indicatorId: indicator.id,
        views: [
            { id: 'unidad', label: 'Depósitos y préstamos', chartTitle: 'Stock de depósitos y préstamos del sector privado', areas, methodology, modes },
            { id: 'mora', label: 'MORA', chartTitle: 'Morosidad', data: moraData, areas: moraAreas, methodology: situationMethodology, valueFormat: 'percent', yAxisLabel: '% del saldo financiado', leftYAxisDomain: [0, 'auto'], modes: moraModes, modeSelector: 'select' },
        ],
    };
}

async function poderConfig(indicator: Indicator): Promise<DetailConfig> {
    const [data, rawData, costIndices] = await Promise.all([
        getIndicatorData('poder-adquisitivo'),
        getRawData('poder'),
        fetchCostOfLivingIndices(),
    ]);
    const areas: AreaConfig[] = [
        { key: 'blanco', name: 'PA [IS blanco/IPCC]', color: UI_COLORS.white, type: 'line', transparentTooltip: true },
        { key: 'negro', name: 'PA [IS negro/IPCC]', color: UI_COLORS.black, type: 'line', borderColor: UI_COLORS.white, borderWidth: 5, transparentTooltip: true },
        { key: 'privado', name: 'PA [IS privado/IPCC]', color: SERIES_PALETTE.blueBright, type: 'line', transparentTooltip: true },
        { key: 'publico', name: 'PA [IS publico/IPCC]', color: SERIES_PALETTE.blueLight, type: 'line', transparentTooltip: true },
        { key: 'ripte', name: 'PA [RIPTE/IPCC]', color: SERIES_PALETTE.greenBright, type: 'line', transparentTooltip: true },
        { key: 'jubilacion', name: 'PA [Jubilacion minima/IPCC]', color: SEMANTIC_COLORS.negative, type: 'line', transparentTooltip: true },
    ];
    const methodology: MethodologyItem[] = [
        { title: 'IPC Núcleo', description: 'Índice de Precios al Consumidor (INDEC 148.3_INUCLEONAL_DICI_M_19).' },
        { title: 'Salarios Registrados', description: 'Sector privado (149.1_SOR_PRIADO_OCTU_0_25) y público (149.1_SOR_PUBICO_OCTU_0_14).' },
        { title: 'Salarios No Registrados', description: 'Estimación de salarios informales (INDEC 149.1_SOR_PRIADO_OCTU_0_28), desplazada cinco meses hacia atrás.' },
        { title: 'RIPTE', description: 'Remuneración imponible promedio de trabajadores estables (Secretaría de Trabajo 158.1_REPTE_0_0_5).' },
        { title: 'Jubilaciones', description: 'Haber mínimo mensual (ANSES 58.1_MP_0_M_24).' },
        { title: 'Cálculo', description: '(Valor nominal / IPC Núcleo), expresado como índice base 100 en el mes seleccionado por el usuario.' },
    ];
    const costData = calculateCostOfLivingBurden(rawData, costIndices);
    const costAreas: AreaConfig[] = [
        { key: 'alquiler', name: 'Alquiler', color: SERIES_PALETTE.orange, type: 'bar', stackId: 'canasta', maxBarSize: 72, transparentTooltip: true },
        { key: 'alimentos', name: 'Alimentos', color: SERIES_PALETTE.yellow, type: 'bar', stackId: 'canasta', maxBarSize: 72, transparentTooltip: true },
        { key: 'transporte', name: 'Transporte', color: SERIES_PALETTE.sky, type: 'bar', stackId: 'canasta', maxBarSize: 72, transparentTooltip: true },
        { key: 'servicios', name: 'Servicios', color: SERIES_PALETTE.purple, type: 'bar', stackId: 'canasta', maxBarSize: 72, transparentTooltip: true },
        { key: 'salud', name: 'Salud y medicamentos', color: SEMANTIC_COLORS.positive, type: 'bar', stackId: 'canasta', maxBarSize: 72, transparentTooltip: true },
        { key: 'impuestos', name: 'Impuestos y aportes', color: SEMANTIC_COLORS.negative, type: 'bar', stackId: 'canasta', maxBarSize: 72, transparentTooltip: true },
    ];
    const costMethodology: MethodologyItem[] = [
        { title: 'Lectura', description: 'Cada barra muestra qué porcentaje de un salario privado formal bruto ocupa la canasta modelo. La línea de 100% representa el salario completo; un total superior indica déficit.' },
        { title: 'Salario de referencia', description: `Se fija en $${COST_OF_LIVING_MODEL.referenceSalary.toLocaleString('es-AR')} en mayo de 2026 y se reconstruye con el índice de salarios privados registrados de INDEC.` },
        { title: 'Canasta de referencia', description: 'En mayo de 2026 se asignan $600.000 a alquiler, $180.000 a alimentos, $50.000 a transporte, $100.000 a servicios y $70.000 a salud y medicamentos.' },
        { title: 'Evolución de los costos', description: 'Alimentos, transporte, servicios y salud se reconstruyen con sus divisiones del IPC nacional. El alquiler utiliza el índice específico de alquiler de vivienda de GBA de INDEC como aproximación urbana.' },
        { title: 'Impuestos y aportes', description: 'Se supone una deducción directa equivalente al 17% del salario bruto. No se suman impuestos indirectos ya incluidos en los precios.' },
        { title: 'Alcance', description: 'Es una canasta urbana de referencia construida a partir de valores iniciales, no una medición oficial del gasto ni del alquiler promedio nacional.' },
    ];
    return {
        subtitle: indicator.fuente,
        chartTitle: 'Evolución del Poder Adquisitivo',
        data,
        areas,
        methodology,
        valueFormat: 'index',
        yAxisLabel: 'Mes base seleccionado = 100',
        leftYAxisDomain: ['dataMin - 5', 'dataMax + 5'],
        indicatorId: indicator.id,
        views: [
            { id: 'salarios', label: 'SALARIOS', chartTitle: 'Evolución del Poder Adquisitivo', areas, methodology, valueFormat: 'index', yAxisLabel: 'Mes base seleccionado = 100', leftYAxisDomain: ['dataMin - 5', 'dataMax + 5'], rebaseable: true, defaultBaseDate: '2017-01-01' },
            {
                id: 'costo-de-vida',
                label: 'COSTO DE VIDA',
                chartTitle: '¿Qué porcentaje del salario ocupa el costo de vida?',
                data: costData,
                areas: costAreas,
                methodology: costMethodology,
                valueFormat: 'percent',
                yAxisLabel: '% del salario privado formal',
                leftYAxisDomain: [0, 'dataMax + 10'],
                showTooltipTotal: true,
                referenceLines: [{ value: 100, color: UI_COLORS.imperialGold, dash: [8, 6] }],
            },
        ],
    };
}

async function emaeConfig(indicator: Indicator): Promise<DetailConfig> {
    const data = await getIndicatorData('emae');
    const sectorData = data.filter(row => typeof row.iso_fecha === 'string' && row.iso_fecha >= '2017-01-01');
    const populationAdjustmentFor = (row: ChartDataRow): number | null => {
        const seasonallyAdjusted = row.emae_desestacionalizado;
        const seasonallyAdjustedPerCapita = row.emae_per_capita;
        return typeof seasonallyAdjusted === 'number'
            && seasonallyAdjusted !== 0
            && typeof seasonallyAdjustedPerCapita === 'number'
            ? seasonallyAdjustedPerCapita / seasonallyAdjusted
            : null;
    };
    const areas: AreaConfig[] = [
        { key: 'emae', name: 'EMAE Original', color: UI_COLORS.imperialGold, type: 'line' },
        { key: 'emae_desestacionalizado', name: 'EMAE Desestacionalizado', color: UI_COLORS.imperialCyan, type: 'line' },
        { key: 'emae_tendencia', name: 'EMAE Tendencia-Ciclo', color: SEMANTIC_COLORS.negative, type: 'line' },
    ];
    const aggregatePerCapitaData: ChartDataRow[] = data.map(row => {
        const seasonallyAdjustedPerCapita = row.emae_per_capita;
        const populationAdjustment = populationAdjustmentFor(row);

        return {
            ...row,
            emae: populationAdjustment != null && typeof row.emae === 'number' ? row.emae * populationAdjustment : null,
            emae_desestacionalizado: seasonallyAdjustedPerCapita,
            emae_tendencia: populationAdjustment != null && typeof row.emae_tendencia === 'number' ? row.emae_tendencia * populationAdjustment : null,
        };
    });
    const methodology = [
        { title: 'EMAE Original', description: 'Evolución de la actividad real sin ajustes (INDEC 143.3_NO_PR_2004_A_21).' },
        { title: 'EMAE Desestacionalizado', description: 'Serie corregida por estacionalidad y calendario (INDEC 143.3_NO_PR_2004_A_31).' },
        { title: 'EMAE Tendencia-Ciclo', description: 'Evolución de largo plazo suavizada (INDEC 143.3_NO_PR_2004_A_28).' },
        { title: 'Normalización', description: 'Cada serie se expresa como índice base 100 en el mes seleccionado por el usuario para facilitar la comparabilidad histórica.' },
        { title: 'Per cápita', description: 'En el modo Per cápita, cada serie se divide por la población argentina mensual estimada a partir de los datos anuales del Banco Mundial.' },
    ];
    const sectorAreas: AreaConfig[] = EMAE_SECTORS.map(sector => ({
        key: `${sector.key}_mm12`,
        name: sector.label,
        color: sector.color,
        type: 'line',
        strokeWidth: 2,
        dash: 'dash' in sector ? [...sector.dash] : undefined,
    }));
    const sectorPerCapitaData: ChartDataRow[] = sectorData.map(row => {
        const populationAdjustment = populationAdjustmentFor(row);
        return {
            ...row,
            ...Object.fromEntries(EMAE_SECTORS.map(sector => {
                const key = `${sector.key}_mm12`;
                const value = row[key];
                return [key, populationAdjustment != null && typeof value === 'number' ? value * populationAdjustment : null];
            })),
        };
    });
    const sectorMethodology = [
        { title: 'Series sectoriales', description: 'Índices originales por actividad publicados por INDEC en base 2004=100.' },
        { title: 'Normalización', description: 'Cada sector se expresa como índice base 100 en el mes seleccionado por el usuario.' },
        { title: 'Suavizado MM12 logarítmico', description: 'Se aplica una media móvil geométrica de 12 meses hacia atrás sobre cada índice sectorial original y luego cada serie se expresa como índice base 100 en el mes seleccionado por el usuario. Este cálculo reduce la influencia relativa de valores extremos. No son series desestacionalizadas oficiales de INDEC.' },
        { title: 'Per cápita', description: 'En el modo Per cápita, cada MM12 sectorial se ajusta por la población argentina mensual estimada a partir de los datos anuales del Banco Mundial.' },
    ];
    const mandates = PRESIDENTIAL_MANDATES;
    const mandateSeries = mandates.map(mandate => ({
        ...mandate,
        rows: data.filter(row => typeof row.iso_fecha === 'string'
            && row.iso_fecha >= mandate.start
            && (!mandate.end || row.iso_fecha < mandate.end)),
    }));
    const buildMandateData = (metric: 'emae_desestacionalizado' | 'emae_per_capita'): ChartDataRow[] => Array.from(
        { length: Math.max(...mandateSeries.map(mandate => mandate.rows.length)) },
        (_, index) => ({
            fecha: `Mes ${index + 1}`,
            ...Object.fromEntries(mandateSeries.map(mandate => {
                const value = mandate.rows[index]?.[metric];
                const base = mandate.rows.find(row => row.iso_fecha === mandate.start)?.[metric];
                return [mandate.key, typeof value === 'number' && typeof base === 'number' && base !== 0 ? (value / base) * 100 : null];
            })),
        }),
    );
    const mandatePerCapitaData = buildMandateData('emae_per_capita');
    const mandateNormalData = buildMandateData('emae_desestacionalizado');
    const mandateAreas: AreaConfig[] = mandates.map(mandate => ({ key: mandate.key, name: mandate.name, color: mandate.color, secondaryColor: mandate.secondaryColor, type: 'line', strokeWidth: 2, showDots: false }));
    const mandateMethodology = [
        { title: 'Datos desestacionalizados', description: 'Ambos modos utilizan el EMAE desestacionalizado oficial de INDEC. Normal muestra el índice agregado y Per cápita lo divide por la población argentina.' },
        { title: 'Comparación', description: 'Cada mandato se expresa como índice Base 100 en el mes de asunción y se alinea por mes transcurrido desde ese punto.' },
        { title: 'Empalme EMAE', description: 'La serie Base 1993 se enlaza con la Base 2004 en enero de 2004, primer mes común, para preservar la continuidad del índice.' },
        { title: 'Población', description: 'Serie anual SP.POP.TOTL del Banco Mundial. Los meses posteriores al último dato se extrapolan con la última variación disponible.' },
        { title: 'Cobertura', description: 'Sólo se muestran mandatos con cobertura mensual completa. El primer mandato de Carlos Menem se omite porque el EMAE disponible comienza en 1993.' },
    ];
    return {
        subtitle: indicator.fuente,
        chartTitle: 'Evolución del EMAE',
        data,
        areas,
        methodology,
        valueFormat: 'index',
        yAxisLabel: 'Mes base seleccionado = 100',
        leftYAxisDomain: ['dataMin - 5', 'dataMax + 5'],
        views: [
            {
                id: 'agregado',
                label: 'Agregado',
                chartTitle: 'Evolución del EMAE',
                areas,
                methodology,
                valueFormat: 'index',
                yAxisLabel: 'EMAE agregado',
                leftYAxisDomain: ['dataMin - 5', 'dataMax + 5'],
                rebaseable: true,
                defaultBaseDate: '2017-01-01',
                modes: [
                    { id: 'normal', label: 'Normal', chartTitle: 'Evolución del EMAE', data, yAxisLabel: 'EMAE agregado' },
                    { id: 'per-capita', label: 'Per cápita', chartTitle: 'Evolución del EMAE per cápita', data: aggregatePerCapitaData, yAxisLabel: 'EMAE agregado' },
                ],
            },
            {
                id: 'sectores',
                label: 'Por sectores',
                chartTitle: 'EMAE por sector (MM12)',
                data: sectorData,
                areas: sectorAreas,
                methodology: sectorMethodology,
                valueFormat: 'index',
                yAxisLabel: 'EMAE por sector',
                leftYAxisDomain: ['dataMin - 5', 'dataMax + 5'],
                rebaseable: true,
                defaultBaseDate: '2017-01-01',
                modes: [
                    { id: 'normal', label: 'Normal', chartTitle: 'EMAE por sector (MM12)', data: sectorData, yAxisLabel: 'EMAE por sector' },
                    { id: 'per-capita', label: 'Per cápita', chartTitle: 'EMAE por sector per cápita (MM12)', data: sectorPerCapitaData, yAxisLabel: 'EMAE por sector' },
                ],
            },
            {
                id: 'mandatos',
                label: 'Por mandatos',
                chartTitle: 'EMAE desestacionalizado por mandato',
                data: mandateNormalData,
                areas: mandateAreas,
                methodology: mandateMethodology,
                valueFormat: 'index',
                yAxisDecimals: 1,
                yAxisLabel: 'EMAE desestacionalizado',
                leftYAxisDomain: 'auto-pad',
                modes: [
                    { id: 'normal', label: 'Normal', chartTitle: 'EMAE desestacionalizado por mandato', data: mandateNormalData, yAxisLabel: 'EMAE desestacionalizado' },
                    { id: 'per-capita', label: 'Per cápita', chartTitle: 'EMAE desestacionalizado per cápita por mandato', data: mandatePerCapitaData, yAxisLabel: 'EMAE desestacionalizado' },
                ],
            },
        ],
    };
}

async function emisionConfig(indicator: Indicator): Promise<DetailConfig> {
    const cached = await getIndicatorData('emision');
    const data = cached ? prepareEmisionChartData([...cached]) : [];
    const areas: AreaConfig[] = [
        { key: 'ACUMULADO', name: 'TOTAL', color: SEMANTIC_COLORS.negative, type: 'line', cumulativeOf: 'stack', preliminaryKey: 'preliminary', transparentTooltip: true },
        { key: 'TOTAL_SIN_ENCAJES', name: 'Total sin encajes', color: SERIES_PALETTE.redLight, type: 'line', cumulativeOf: 'stack', cumulativeMinusKey: 'varEncajes', cumulativeExcludeLegendKey: 'encajes', preliminaryKey: 'preliminary', transparentTooltip: true },
        { key: 'TC', name: 'TC oficial', color: SEMANTIC_COLORS.positive, type: 'line', yAxisId: 'right', strokeWidth: 2, valueFormat: 'index', transparentTooltip: true, connectNulls: true, showDots: false },
        { key: 'BCRA_POS', name: 'BCRA', color: SERIES_PALETTE.goldVivid, type: 'bar', stackId: 'stack', legendKey: 'bcra', transparentTooltip: true, preliminaryKey: 'preliminary', preliminaryLabel: 'Preliminar: falta Tesoro / Otros BCRA' },
        { key: 'Licitaciones_POS', name: 'Licitaciones', color: SERIES_PALETTE.blueDark, type: 'bar', stackId: 'stack', legendKey: 'licitaciones', transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'EfectoTesoro_POS', name: 'Efecto Tesoro', color: SERIES_PALETTE.purpleMuted, type: 'bar', stackId: 'stack', legendKey: 'efecto_tesoro', transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'OtrosBCRA_POS', name: 'Otros BCRA', color: SERIES_PALETTE.teal, type: 'bar', stackId: 'stack', legendKey: 'otros_bcra', transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'Encajes_POS', name: 'Encajes', color: SERIES_PALETTE.grey, type: 'bar', stackId: 'stack', legendKey: 'encajes', transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'BCRA_NEG', name: 'BCRA', color: SERIES_PALETTE.goldVivid, type: 'bar', stackId: 'stack', legendKey: 'bcra', hideInLegend: true, transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'Licitaciones_NEG', name: 'Licitaciones', color: SERIES_PALETTE.blueDark, type: 'bar', stackId: 'stack', legendKey: 'licitaciones', hideInLegend: true, transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'EfectoTesoro_NEG', name: 'Efecto Tesoro', color: SERIES_PALETTE.purpleMuted, type: 'bar', stackId: 'stack', legendKey: 'efecto_tesoro', hideInLegend: true, transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'OtrosBCRA_NEG', name: 'Otros BCRA', color: SERIES_PALETTE.teal, type: 'bar', stackId: 'stack', legendKey: 'otros_bcra', hideInLegend: true, transparentTooltip: true, preliminaryKey: 'preliminary' },
        { key: 'Encajes_NEG', name: 'Encajes', color: SERIES_PALETTE.grey, type: 'bar', stackId: 'stack', legendKey: 'encajes', hideInLegend: true, transparentTooltip: true, preliminaryKey: 'preliminary' },
    ];
    const methodology = [
        { title: 'BCRA (Divisas)', description: 'Compra y venta de USD (var. 78) al tipo de cambio minorista (var. 4).' },
        { title: 'Licitaciones', description: 'Vencimientos menos montos adjudicados del Tesoro, en valores efectivos, el día de la licitación.' },
        { title: 'Efecto Tesoro', description: 'Operaciones del Tesoro con el BCRA (var. 48 a 51), menos las licitaciones ya contadas en su barra, que el BCRA registra dos días hábiles después. Reemplaza al resultado fiscal.' },
        { title: 'Otros BCRA', description: 'Las demás operaciones del BCRA, como repos, títulos públicos y BOPREAL (var. 59). Se publica junto con el dato del Tesoro.' },
        { title: 'Total', description: 'Línea roja: suma acumulada de las barras activas en la leyenda, las cinco si no elegís ninguna. Con las cinco reproduce la variación de la base monetaria sin encajes; sin la barra Encajes, la de la base monetaria completa. Llega hasta la última semana completa: no se dibuja en las semanas preliminares.' },
        { title: 'Encajes', description: 'Barra gris: el efecto de la variación semanal de los encajes bancarios (depósitos de las entidades financieras en cuenta corriente en el BCRA, var. 19), con el signo invertido. Cuando los encajes suben absorben pesos y la barra resta; cuando bajan liberan pesos y la barra suma. Se puede dejar fuera desde la leyenda para ver en TOTAL la variación de la base monetaria completa.' },
        { title: 'Total sin encajes', description: 'Línea roja clara: la línea TOTAL menos la variación acumulada de los encajes bancarios (depósitos de las entidades financieras en cuenta corriente en el BCRA, var. 19), desde la primera semana del gráfico. Llega hasta la última semana completa.' },
        { title: 'Semanal', description: 'Cada punto es una semana, de lunes a domingo: barras sumadas y TC del último día de la semana. Los días que todavía no tienen dato de Tesoro y Otros del BCRA suman lo que ya se conoce (BCRA y Licitaciones), y su semana se muestra como preliminar hasta que se publiquen.' },
        { title: 'TC oficial', description: 'Línea verde, eje derecho: tipo de cambio minorista (var. 4).' },
    ];
    return {
        subtitle: indicator.fuente,
        chartTitle: 'Emisión / Absorción de Pesos (semanal)',
        data,
        areas,
        methodology,
        valueFormat: 'millions',
        yAxisLabel: 'millones de pesos',
        secondaryYAxis: { label: 'TC oficial', color: SEMANTIC_COLORS.positive, includeZero: false },
    };
}

async function recaudacionConfig(indicator: Indicator): Promise<DetailConfig> {
    const [recaudacionData, emaeData] = await Promise.all([getIndicatorData('recaudacion'), getIndicatorData('emae')]);
    const emaeDates = new Set(emaeData.map(row => row.iso_fecha));
    const data: ChartDataRow[] = recaudacionData.map(row => ({ ...row, preliminary: typeof row.iso_fecha === 'string' && !emaeDates.has(row.iso_fecha) }));
    const areas: AreaConfig[] = [
        { key: 'pctPbi', name: '% PBI mensual real', color: UI_COLORS.imperialGold, type: 'bar', yAxisId: 'left', preliminaryKey: 'preliminary', preliminaryColor: withAlpha(UI_COLORS.imperialGold, 0.45), preliminaryLabel: 'Preliminar: sin EMAE del mes' },
        { key: 'pctPbiMm12', name: '% PBI real MM12 log.', color: UI_COLORS.imperialCyan, type: 'line', yAxisId: 'left' },
    ];
    const methodology = [
        { title: 'Recaudación Total', description: 'Recursos tributarios mensuales consolidados. El último dato se toma del informe oficial de Hacienda.' },
        { title: 'Normalización a % PBI real', description: 'La recaudación se expresa a precios de enero de 2017 con IPC núcleo y se divide por el PBI real desestacionalizado de INDEC.' },
        { title: 'Serie MM12 logarítmica', description: 'La línea celeste aplica una media móvil geométrica trailing de 12 meses al numerador real antes de dividir por el PBI real mensual.' },
        { title: 'Estimación PBI mensual', description: 'El PBI trimestral desestacionalizado se ancla en el mes de publicación y los meses intermedios se estiman con EMAE desestacionalizado.' },
    ];
    const typeAreas: AreaConfig[] = RECAUDACION_BREAKDOWN_TYPES.map(tax => ({
        key: tax.pctKey,
        name: tax.label,
        color: tax.color,
        type: 'bar',
        stackId: 'recaudacion-tipo',
        yAxisId: 'left',
    }));
    const typeMethodology = [
        { title: 'Desagregación', description: 'IVA, Ganancias, aportes personales y contribuciones patronales según la serie de recursos tributarios por tributo de Hacienda (datos.gob.ar). Barras apiladas con el aporte mensual de cada componente al PBI real.' },
        { title: 'Otros', description: 'Residual del total tributario menos IVA, Ganancias, aportes personales y contribuciones patronales (combustibles, derechos de exportación, débitos y créditos, bienes personales, etc.). La suma de las series del desagregado cierra con el total del agregado.' },
        { title: 'Normalización a % PBI real', description: 'Cada componente se expresa a precios de enero de 2017 con IPC núcleo y se divide por el PBI real mensual estimado, igual que la serie agregada.' },
    ];
    return {
        subtitle: indicator.fuente,
        chartTitle: 'Recaudación Mensual (% PBI real)',
        data,
        areas,
        methodology,
        valueFormat: 'percent',
        yAxisDecimals: 1,
        yAxisLabel: '% PBI real',
        leftYAxisDomain: 'auto-pad',
        indicatorId: indicator.id,
        views: [
            { id: 'agregado', label: 'Agregado', chartTitle: 'Recaudación Mensual (% PBI real)', areas, methodology, valueFormat: 'percent', yAxisDecimals: 1, yAxisLabel: '% PBI real', leftYAxisDomain: 'auto-pad' },
            { id: 'por-tipo', label: 'Por tipo', chartTitle: 'Recaudación por tributo (% PBI real)', areas: typeAreas, methodology: typeMethodology, valueFormat: 'percent', yAxisDecimals: 1, yAxisLabel: '% PBI real', leftYAxisDomain: 'auto', showTooltipTotal: true },
        ],
    };
}

const MESES_CORTOS = MONTH_NAMES_ES.map(name => name.slice(0, 3));

/** The cut-off year is only partly ahead: label it with the months it still covers. */
function maturityLabel(periodo: string, corte: string): string {
    const [year, month] = corte.split('-').map(Number);
    return periodo === String(year) && month < 12 ? `${periodo} (${MESES_CORTOS[month]}-dic)` : periodo;
}

/** The 12 months after the cut-off month, e.g. 2026-06-30 -> "jul-26 a jun-27". */
function next12MonthsLabel(corte: string): string {
    const [year, month] = corte.split('-').map(Number);
    const from = `${MESES_CORTOS[month % 12]}-${String(month === 12 ? year + 1 : year).slice(-2)}`;
    return `${from} a ${MESES_CORTOS[month - 1]}-${String(year + 1).slice(-2)}`;
}

async function deudaConfig(indicator: Indicator): Promise<DetailConfig> {
    const [data, vencimientos] = await Promise.all([getIndicatorData('deuda'), getDeudaVencimientos()]);
    const rows = (data ?? []) as ChartDataRow[];
    const stockRows = rows.filter(row => row.stock_usd != null);
    const ratioRows = rows.filter(row => row.deuda_pbi_oficial != null);
    // GDP in USD implied by the latest official ratio: stock that month / (debt/GDP).
    const gdpAnchor = [...ratioRows].reverse().find(row => row.stock_usd != null);
    const gdpUsd = gdpAnchor ? Number(gdpAnchor.stock_usd) / (Number(gdpAnchor.deuda_pbi_oficial) / 100) : null;
    const maturityRows = (vencimientos?.anuales ?? []).map(row => ({ fecha: maturityLabel(row.periodo, vencimientos!.corte), iso_fecha: `${row.periodo.slice(0, 4)}-01-01`, capital: row.capital, interes: row.interes }));
    const maturityPbiRows = gdpUsd ? maturityRows.map(row => ({ ...row, capital: row.capital / gdpUsd * 100, interes: row.interes / gdpUsd * 100 })) : [];
    const next = vencimientos?.proximos12m;
    const nextLine = next ? ` | Vencen USD ${Math.round(next.capital + next.interes).toLocaleString('es-AR')} M en los próximos 12 meses (${next12MonthsLabel(vencimientos!.corte)})` : '';
    const anchorLabel = gdpAnchor ? String(gdpAnchor.fecha) : 'sin dato';

    const stockArea: AreaConfig = { key: 'stock_usd', name: 'Deuda bruta', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2.5, showDots: false };
    const ratioArea: AreaConfig = { key: 'deuda_pbi_oficial', name: 'Deuda bruta / PBI', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2.5, connectNulls: true };
    const maturityAreas: AreaConfig[] = [
        { key: 'capital', name: 'Capital', color: SERIES_PALETTE.blueSoft, type: 'bar', stackId: 'vencimientos' },
        { key: 'interes', name: 'Interés', color: UI_COLORS.imperialGoldLight, type: 'bar', stackId: 'vencimientos' },
    ];
    const pbiMethodology = { title: '% del PBI', description: `Stock: ratio oficial Deuda Bruta de la Administración Central / PIB de la hoja A.4.7 de los datos trimestrales (anual hasta el último año cerrado, trimestral después). Vencimientos: cada año se divide por el PBI en dólares implícito en el último ratio de A.4.7 (${anchorLabel}): deuda bruta de ese mes del boletín mensual dividida por ese ratio. Es el mismo PBI para todos los años porque no hay proyección oficial del PBI en dólares.` };
    const stockMethodology = [
        { title: 'Stock', description: 'Deuda bruta de la Administración Central a fin de mes, en millones de USD: hoja A.1, fila «A- Deuda bruta (I + II + III)», del boletín mensual de la Secretaría de Finanzas. Los últimos meses son provisorios.' },
        pbiMethodology,
    ];
    const maturityMethodology = [
        { title: 'Vencimientos por año', description: `Capital e interés de la deuda en situación de pago normal, en millones de USD al tipo de cambio del corte (${vencimientos?.corte ?? 'sin dato'}): hoja A.3.6 de los datos trimestrales de la deuda. El año del corte solo incluye los meses restantes; el último tramo agrupa todos los años posteriores.` },
        { title: 'Próximos 12 meses', description: 'Total de capital e interés de la hoja A.3.1 del mismo archivo.' },
        pbiMethodology,
    ];
    const flowAreas: AreaConfig[] = [
        { key: 'toma_deuda', name: 'Toma deuda', color: UI_COLORS.imperialGold, type: 'bar', stackId: 'deuda' },
        { key: 'vencimientos', name: 'Vencimientos', color: SERIES_PALETTE.blueSoft, type: 'bar', stackId: 'deuda' },
        { key: 'pagos', name: 'Pagos', color: SERIES_PALETTE.blueDeep, type: 'bar', stackId: 'deuda' },
        { key: 'deuda_pbi', name: 'Deuda/PBI', color: SEMANTIC_COLORS.negative, type: 'line', yAxisId: 'right', strokeWidth: 2 },
        { key: 'deuda_proyectada', name: 'Deuda/PBI proyectada', color: SEMANTIC_COLORS.negative, type: 'line', yAxisId: 'right', dash: [4, 4], strokeWidth: 1 },
    ];
    const flowMethodology = [
        { title: 'Fuente Nación', description: 'Ministerio de Economía, Secretaría de Finanzas, datos trimestrales de deuda, boletín mensual y colocaciones de deuda.' },
        { title: 'Colocaciones', description: 'Monto mensual tomado por el Tesoro: colocaciones de títulos/letras de MECON más desembolsos de préstamos de organismos internacionales del boletín mensual, incluyendo FMI.' },
        { title: 'Vencimientos', description: 'Calendario de vencimientos de capital e interés (línea punteada = proyectados).' },
        { title: 'Pagos', description: 'Pagos efectivos de capital e interés (barras vacías = sin relleno).' },
        { title: 'Deuda/PBI', description: 'Stock de deuda pública bruta dividido por PBI real.' },
        { title: 'Deuda/PBI proyectada', description: 'Proyección del stock usando flujos (línea punteada).' },
        { title: 'Normalización', description: 'Las colocaciones en pesos y los vencimientos convertidos a pesos se expresan a precios de enero de 2017 con IPC núcleo y se dividen por el PBI real estimado disponible.' },
    ];
    const stockTitle = 'Stock de deuda bruta de la Administración Central';
    const maturityTitle = 'Vencimientos por año: capital e interés';
    const usd = (chartTitle: string, modeData: ChartDataRow[], areas: AreaConfig[]): ChartModeConfig => ({ id: 'usd', label: 'Millones de USD', chartTitle, data: modeData, areas, yAxisLabel: 'millones de USD', valueFormat: 'millions', leftYAxisDomain: [0, 'auto'] });
    const pbi = (chartTitle: string, modeData: ChartDataRow[], areas: AreaConfig[]): ChartModeConfig => ({ id: 'pbi', label: '% del PBI', chartTitle, data: modeData, areas, yAxisLabel: '% del PBI', valueFormat: 'percent', yAxisDecimals: 1, leftYAxisDomain: [0, 'auto'] });

    return {
        subtitle: `${indicator.fuente}${nextLine}`,
        chartTitle: stockTitle,
        data: stockRows,
        areas: [stockArea],
        methodology: stockMethodology,
        valueFormat: 'millions',
        yAxisLabel: 'millones de USD',
        leftYAxisDomain: [0, 'auto'],
        indicatorId: indicator.id,
        views: [
            { id: 'stock', label: 'Stock', chartTitle: stockTitle, data: stockRows, areas: [stockArea], methodology: stockMethodology, valueFormat: 'millions', yAxisLabel: 'millones de USD', leftYAxisDomain: [0, 'auto'],
                modes: [usd(stockTitle, stockRows, [stockArea]), pbi(stockTitle, ratioRows, [ratioArea])] },
            { id: 'vencimientos', label: 'Vencimientos por año', chartTitle: maturityTitle, data: maturityRows, areas: maturityAreas, methodology: maturityMethodology, valueFormat: 'millions', yAxisLabel: 'millones de USD', leftYAxisDomain: [0, 'auto'], showTooltipTotal: true,
                modes: [usd(maturityTitle, maturityRows, maturityAreas), pbi(maturityTitle, maturityPbiRows, maturityAreas)] },
            { id: 'flujos', label: 'Flujos', chartTitle: 'Perfil de compromisos de deuda pública', data: rows, areas: flowAreas, methodology: flowMethodology, valueFormat: 'percent', yAxisDecimals: 1, yAxisLabel: 'Flujo mensual (% PBI real)', secondaryYAxis: { label: 'Deuda / PBI real', color: SEMANTIC_COLORS.negative, format: 'percent' } },
        ],
    };
}

async function pobrezaConfig(indicator: Indicator): Promise<DetailConfig> {
    const areas: AreaConfig[] = [
        { key: 'pobreza_indec', name: 'Pobreza INDEC', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2.5, connectNulls: true },
        { key: 'pobreza_utdt', name: 'Nowcast UTDT', color: SEMANTIC_COLORS.negative, type: 'line', dash: [6, 4], strokeWidth: 2, connectNulls: true, showDots: false },
        { key: 'pobreza_uca', name: 'Pobreza UCA', color: SERIES_PALETTE.sky, type: 'line', strokeWidth: 2, connectNulls: true, showDots: true },
    ];
    const methodology = [
        { title: 'INDEC', description: 'Serie oficial semestral de población con ingresos debajo de la línea de pobreza, total EPH continua. Línea amarilla sólida; los puntos marcan el mes exacto de publicación.' },
        { title: 'UTDT', description: 'Nowcast de Martín González-Rozada (UTDT). Cada mes se toma la serie vigente del gráfico interactivo (EPH + proyección) y, si hace falta, del último PDF o del titular de la página; los puntos nuevos pisan los anteriores de esas fechas y el resto de la historia se conserva.' },
        { title: 'UCA', description: 'Serie anual de la Encuesta de la Deuda Social Argentina (EDSA-ODSA/UCA): incidencia de pobreza en personas, tercer trimestre, aglomerados urbanos de más de 80 mil habitantes. No es comparable uno a uno con INDEC/EPH: muestra, cobertura y método son distintos. Los puntos marcan cada relevamiento anual.' },
        { title: 'Frecuencia', description: 'INDEC publica datos semestrales; UTDT publica proyecciones mensuales actualizadas cada mes; UCA publica un dato anual de tercer trimestre.' },
    ];
    return { subtitle: indicator.fuente, chartTitle: 'Incidencia de la pobreza', data: await getIndicatorData('pobreza'), areas, methodology, valueFormat: 'percent', yAxisDecimals: 1, yAxisLabel: '% de población', leftYAxisDomain: 'auto-pad', indicatorId: indicator.id };
}

/** Share of the REM color kept by the oldest branch, so it fades without vanishing into the panel. */
const REM_OLDEST_BRANCH_WEIGHT = 0.25;
const REM_COLOR = SEMANTIC_COLORS.positive;

async function inflacionConfig(indicator: Indicator): Promise<DetailConfig> {
    const areas: AreaConfig[] = [
        { key: 'ipc_indec', name: 'IPC INDEC', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2, showValueLabels: true, labelOffsetY: -12, labelLeader: true },
        { key: 'ipc_nucleo_indec', name: 'IPC Núcleo INDEC', color: SEMANTIC_COLORS.warning, type: 'line', strokeWidth: 2, dash: [6, 3], showValueLabels: true, labelOffsetY: 20, labelLeader: true },
        { key: 'ipim', name: 'IPIM', color: SERIES_PALETTE.sky, type: 'line', strokeWidth: 2, dash: [4, 3], showValueLabels: true, labelOffsetY: -48, labelLeader: true },
        { key: 'ipc_equilibra', name: 'IPC Equilibra', color: SEMANTIC_COLORS.negative, type: 'line', strokeWidth: 2, showValueLabels: true, labelOffsetY: -30, labelLeader: true },
        { key: 'rem', name: 'REM BCRA', color: REM_COLOR, type: 'line', strokeWidth: 2, showValueLabels: true, labelOffsetY: 34, labelLeader: true },
    ];
    const methodology = [
        { title: 'INDEC', description: 'Índice de Precios al Consumidor Nacional (IPC General y Núcleo) base diciembre 2016=100. La variación mensual se calcula como (índice actual - índice anterior) / índice anterior * 100.' },
        { title: 'IPIM', description: 'Índice de precios internos al por mayor (nivel general) del SIPM de INDEC, base diciembre 2015=100. La variación mensual se calcula igual que el IPC.' },
        { title: 'Equilibra', description: 'Proyección mensual de inflación de Equilibra.ar basada en relevamientos de precios propios.' },
        { title: 'REM', description: 'Relevamiento de Expectativas de Mercado del Banco Central. En esta vista se muestra la mediana mensual de la última encuesta desde el último mes con IPC INDEC, para comparar, y los meses posteriores como proyección.' },
        { title: 'Serie principal', description: 'El dato destacado usa INDEC General como principal. Las consultoras se muestran superpuestas para comparabilidad.' },
        { title: 'Interanual', description: 'El modo Interanual acumula las variaciones mensuales de los últimos 12 meses de cada serie. Si falta algún mes, el dato no se muestra.' },
    ];

    const [ipcRaw, surveys] = await Promise.all([
        getIndicatorData('inflacion'),
        fetchRemExpectationsHistory(),
    ]);
    const ipcData = keepRemAfterLastIndec(ipcRaw);
    const yearOverYearData = toYearOverYearInflacion(ipcData);

    const actualIpcByMonth = new Map<string, number>();
    for (const row of ipcData) {
        if (typeof row.iso_fecha === 'string' && typeof row.ipc_indec === 'number') {
            actualIpcByMonth.set(row.iso_fecha, row.ipc_indec);
        }
    }

    const expectationData = normalizeRemExpectations(surveys, actualIpcByMonth) as ChartDataRow[];
    const expectationAreas: AreaConfig[] = [
        { key: 'ipc_indec', name: 'IPC INDEC (dato real)', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 3, showDots: false },
        ...surveys.map((survey, i) => ({
            key: `enc_${survey.surveyDate}`,
            name: `Enc. ${survey.surveyLabel}`,
            color: mixHexColors(LEGEND_BACKGROUND, REM_COLOR, REM_OLDEST_BRANCH_WEIGHT + (1 - REM_OLDEST_BRANCH_WEIGHT) * (i + 1) / surveys.length),
            type: 'line' as const,
            strokeWidth: 1.5,
            showDots: false,
            dash: [4, 3],
        })),
    ];
    const expectationMethodology: MethodologyItem[] = [
        { title: 'Tronco', description: 'La línea dorada sólida muestra la inflación mensual real publicada por INDEC (IPC Nivel General).' },
        { title: 'Ramas', description: 'Cada línea punteada emerge del dato real del mes de la encuesta y proyecta los pronósticos REM hacia los meses futuros. Si una rama se acerca a la línea dorada, las expectativas se ajustaron al resultado real. El verde es más tenue cuanto más vieja es la encuesta.' },
        { title: 'Fuente', description: 'XLSX oficial del Relevamiento de Expectativas de Mercado del BCRA. Cada encuesta mensual contiene pronósticos de mediana de inflación para los próximos meses.' },
        { title: 'Cobertura', description: `Se muestran las últimas ${surveys.length} encuestas disponibles.` },
    ];

    return {
        subtitle: indicator.fuente,
        chartTitle: 'Inflación mensual',
        data: ipcData,
        areas,
        methodology,
        valueFormat: 'percent',
        yAxisDecimals: 1,
        yAxisLabel: '% mensual',
        leftYAxisDomain: 'auto-pad',
        indicatorId: indicator.id,
        views: [
            {
                id: 'ipc',
                label: 'IPC',
                chartTitle: 'Inflación mensual',
                areas,
                methodology,
                valueFormat: 'percent',
                yAxisDecimals: 1,
                yAxisLabel: '% mensual',
                leftYAxisDomain: 'auto-pad',
                modes: [
                    { id: 'mensual', label: 'Mensual', chartTitle: 'Inflación mensual', data: ipcData, yAxisLabel: '% mensual' },
                    { id: 'interanual', label: 'Interanual', chartTitle: 'Inflación interanual', data: yearOverYearData, yAxisLabel: '% interanual' },
                ],
            },
            {
                id: 'expectativas',
                label: 'Expectativas',
                chartTitle: 'Evolución de expectativas REM',
                data: expectationData,
                areas: expectationAreas,
                methodology: expectationMethodology,
                valueFormat: 'percent',
                yAxisDecimals: 1,
                yAxisLabel: '% mensual',
                leftYAxisDomain: 'auto-pad',
            },
        ],
    };
}

async function icgConfig(indicator: Indicator): Promise<DetailConfig> {
    const mandates = ICG_PRESIDENTIAL_MANDATES;
    const rawData = await getIndicatorData('icg');
    const data: ChartDataRow[] = rawData.map(row => {
        if (typeof row.iso_fecha !== 'string') return row;
        const mandate = mandates.find(item => row.iso_fecha! >= item.start && (!item.end || row.iso_fecha! < item.end));
        if (!mandate) return row;
        const [year, month] = row.iso_fecha.split('-').map(Number);
        const [startYear, startMonth] = mandate.start.split('-').map(Number);
        const comparisonMonth = ((year * 12 + month - (2001 * 12 + 12)) % 48 + 48) % 48 + 1;
        return {
            ...row,
            mandate_key: mandate.key,
            mandate_name: mandate.name,
            mandate_color: mandate.color,
            mandate_secondary_color: mandate.secondaryColor,
            mandate_month: (year - startYear) * 12 + month - startMonth + 1,
            comparison_month: comparisonMonth,
            comparison_term: mandate.key === 'cristina_2' ? 2 : 1,
            comparison_group: `${mandate.key === 'cristina_2' ? 2 : 1}:${comparisonMonth}`,
        };
    });
    const areas: AreaConfig[] = [
        { key: 'icg', name: 'ICG', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2.5, comparisonMode: 'mandate-month' },
    ];
    const methodology = [
        { title: 'Índice', description: 'El Índice de Confianza en el Gobierno de la Universidad Torcuato Di Tella mide mensualmente la opinión pública sobre la labor del gobierno nacional.' },
        { title: 'Dimensiones', description: 'Combina la evaluación general, la orientación al bien común, la eficiencia del gasto público, la honestidad y la capacidad para resolver problemas.' },
        { title: 'Escala', description: 'El índice varía entre 0 y 5 puntos. Valores más altos indican mayor confianza.' },
        { title: 'Comparación interactiva', description: 'Al señalar un dato se comparan y resaltan las observaciones del mismo mes calendario entre mandatos equivalentes. El segundo mandato consecutivo de Cristina Fernández se considera una continuidad y sólo se compara con otros eventuales segundos mandatos consecutivos.' },
    ];
    const mandateSeries = mandates.map(mandate => ({
        ...mandate,
        rows: data.filter(row => typeof row.iso_fecha === 'string'
            && row.iso_fecha >= mandate.start
            && (!mandate.end || row.iso_fecha < mandate.end)),
    }));
    const mandateData: ChartDataRow[] = Array.from(
        { length: Math.max(...mandateSeries.flatMap(mandate => mandate.rows.map(row => typeof row.mandate_month === 'number' ? row.mandate_month : 0))) },
        (_, index) => ({
            fecha: `Mes ${index + 1}`,
            ...Object.fromEntries(mandateSeries.map(mandate => [mandate.key, mandate.rows.find(row => row.mandate_month === index + 1)?.icg ?? null])),
        }),
    );
    const mandateAreas: AreaConfig[] = mandates.map(mandate => ({
        key: mandate.key,
        name: mandate.name,
        color: mandate.color,
        secondaryColor: mandate.secondaryColor,
        type: 'line',
        strokeWidth: 2,
        showDots: false,
        valueDecimals: 2,
        transparentTooltip: true,
    }));
    const mandateMethodology = [
        ...methodology,
        { title: 'Comparación por mandato', description: 'Cada presidencia conserva el valor original del ICG y se alinea por mes transcurrido desde la asunción. La cobertura comienza en noviembre de 2001, por lo que Fernando de la Rúa sólo cuenta con sus últimos dos meses.' },
    ];

    return {
        subtitle: indicator.fuente,
        chartTitle: 'Índice de Confianza en el Gobierno',
        data,
        areas,
        methodology,
        valueFormat: 'index',
        yAxisDecimals: 2,
        yAxisLabel: 'Puntos (0-5)',
        leftYAxisDomain: 'auto-pad',
        indicatorId: indicator.id,
        views: [
            { id: 'general', label: 'GENERAL', chartTitle: 'Índice de Confianza en el Gobierno', areas, methodology, valueFormat: 'index', yAxisDecimals: 2, yAxisLabel: 'Puntos (0-5)', leftYAxisDomain: 'auto-pad' },
            { id: 'mandatos', label: 'POR MANDATO', chartTitle: 'Confianza en el Gobierno por mandato', data: mandateData, areas: mandateAreas, methodology: mandateMethodology, valueFormat: 'index', yAxisDecimals: 2, yAxisLabel: 'Puntos (0-5)', leftYAxisDomain: 'auto-pad' },
        ],
    };
}

async function sipaConfig(indicator: Indicator): Promise<DetailConfig> {
    const data: ChartDataRow[] = (await getIndicatorData('sipa')).map(row => ({
        ...row,
        preliminary: Boolean(row.provisional),
    }));
    const areas: AreaConfig[] = [
        ...SIPA_BREAKDOWN_SERIES.map((series, index) => ({
            key: series.key,
            name: series.name,
            color: series.color,
            type: 'bar' as const,
            stackId: 'sipa',
            preliminaryKey: 'preliminary',
            preliminaryColor: `${series.color}99`,
            ...(index === 0 ? { preliminaryLabel: 'Provisorio: declaración AFIP incompleta' } : {}),
        })),
        { key: 'total', name: 'Total registrado', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 3, showDots: false, hideInTooltip: true },
    ];
    const methodology: MethodologyItem[] = [
        { title: 'Fuente', description: 'Situación y evolución del trabajo registrado (SIPA) de la Secretaría de Trabajo, Empleo y Seguridad Social, sobre registros administrativos de ARCA.' },
        { title: 'Cobertura', description: 'Incluye asalariados privados y públicos, trabajo en casas particulares, autónomos, monotributistas y monotributistas sociales.' },
        { title: 'Desestacionalización', description: 'Las series del detalle corresponden a la tabla T.2.2 sin estacionalidad. El total coincide con la suma de las modalidades.' },
        { title: 'Dato provisorio', description: 'Los meses marcados con asterisco en el anexo oficial se muestran con relleno atenuado porque las declaraciones juradas aún pueden corregirse.' },
        { title: 'Unidad', description: 'Valores en miles de trabajadores registrados.' },
    ];

    return {
        subtitle: indicator.fuente,
        chartTitle: 'Trabajo registrado por modalidad (SIPA)',
        data,
        areas,
        methodology,
        valueFormat: 'index',
        yAxisDecimals: 1,
        yAxisLabel: 'Miles de trabajadores',
        leftYAxisDomain: [0, 'auto'],
        showTooltipTotal: true,
        indicatorId: indicator.id,
    };
}

async function balanzaConfig(indicator: Indicator): Promise<DetailConfig> {
    const data = (await getIndicatorData('balanza-comercial')).map(row => withNegativeImports(row));
    const pbiData = data.map(row => ({
        ...row,
        ...Object.fromEntries(BALANZA_SERIES_KEYS.map(key => [key, usdMillionsToPctPbi(row[key], row.pbi_usd)])),
    }));
    const areas: AreaConfig[] = [
        { key: 'exportaciones', name: 'Exportaciones', color: SEMANTIC_COLORS.positive, type: 'bar', stackId: 'balanza' },
        { key: 'importaciones', name: 'Importaciones', color: SEMANTIC_COLORS.negative, type: 'bar', stackId: 'balanza' },
        { key: 'saldo', name: 'Saldo', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2 },
    ];
    const breakdownAreas: AreaConfig[] = [
        ...BALANZA_EXPORT_RUBROS.map(item => ({ key: item.key, name: item.label, color: item.color, type: 'bar' as const, stackId: 'balanza' })),
        ...BALANZA_IMPORT_USOS.map(item => ({ key: item.key, name: item.label, color: item.color, type: 'bar' as const, stackId: 'balanza' })),
    ];
    const methodology = [
        { title: 'Fuente', description: 'Intercambio Comercial Argentino (ICA) de INDEC, series mensuales en millones de dólares de datos.gob.ar.' },
        { title: 'Exportaciones', description: 'Valor FOB total de las exportaciones de bienes (serie 74.3_IET_0_M_16). Se grafican con signo positivo.' },
        { title: 'Importaciones', description: 'Valor CIF total de las importaciones de bienes (serie 74.3_IIT_0_M_25). Se grafican con signo negativo para apilarlas en la misma columna que las exportaciones.' },
        { title: 'Saldo', description: 'Balanza comercial mensual (serie 74.3_ISC_0_M_19). Si falta el dato oficial se calcula como exportaciones menos importaciones.' },
        { title: 'Porcentaje del PBI', description: 'El dato mensual del ICA se divide por el PBI anual en dólares corrientes. Desde 2004 se usa INDEC (9.2_PDPC_2004_T_30); 1992-2003 se empalma con el PBI en dólares del Banco Mundial.' },
    ];
    const breakdownMethodology = [
        { title: 'Signo', description: 'Los rubros de exportación van hacia arriba y los usos de importación hacia abajo, apilados en la misma columna. La suma de la pila coincide con el saldo comercial.' },
        { title: 'Exportaciones por rubro', description: 'Grandes rubros de INDEC: productos primarios, manufacturas de origen agropecuario (MOA), manufacturas de origen industrial (MOI) y combustibles y energía.' },
        { title: 'Importaciones por uso', description: 'Usos económicos de INDEC: bienes de capital, bienes intermedios, combustibles y lubricantes, piezas y accesorios, bienes de consumo, vehículos automotores de pasajeros y resto.' },
        { title: 'Porcentaje del PBI', description: 'Misma conversión que el agregado: cada rubro mensual sobre el PBI anual en dólares.' },
    ];
    const usdMode = (chartTitle: string): ChartModeConfig => ({ id: 'usd', label: 'USD M', chartTitle, data, yAxisLabel: 'millones de USD', valueFormat: 'millions', leftYAxisDomain: 'auto-pad' });
    const pbiMode = (chartTitle: string): ChartModeConfig => ({ id: 'pbi', label: '% PBI', chartTitle, data: pbiData, yAxisLabel: '% del PBI', valueFormat: 'percent', yAxisDecimals: 1, leftYAxisDomain: 'auto-pad' });
    return {
        subtitle: indicator.fuente,
        chartTitle: 'Balanza comercial',
        data,
        areas,
        methodology,
        valueFormat: 'millions',
        yAxisLabel: 'millones de USD',
        leftYAxisDomain: 'auto-pad',
        indicatorId: indicator.id,
        views: [
            {
                id: 'agregado',
                label: 'Agregado',
                chartTitle: 'Balanza comercial',
                areas,
                methodology,
                valueFormat: 'millions',
                yAxisLabel: 'millones de USD',
                leftYAxisDomain: 'auto-pad',
                referenceLines: [{ value: 0, color: SERIES_PALETTE.slateDark, dash: [4, 4] }],
                modes: [usdMode('Balanza comercial'), pbiMode('Balanza comercial')],
            },
            {
                id: 'desagregado',
                label: 'Desagregado',
                chartTitle: 'Balanza comercial por rubro y uso',
                data,
                areas: breakdownAreas,
                methodology: breakdownMethodology,
                valueFormat: 'millions',
                yAxisLabel: 'millones de USD',
                leftYAxisDomain: 'auto-pad',
                showTooltipTotal: true,
                referenceLines: [{ value: 0, color: SERIES_PALETTE.slateDark, dash: [4, 4] }],
                modes: [usdMode('Balanza comercial por rubro y uso'), { ...pbiMode('Balanza comercial por rubro y uso'), showTooltipTotal: true }],
            },
            {
                id: 'apertura',
                label: 'Apertura comercial',
                chartTitle: 'Apertura comercial',
                data: buildAperturaComercial(data),
                areas: [
                    { key: 'exportaciones', name: 'Exportaciones', color: SEMANTIC_COLORS.positive, type: 'bar', stackId: 'apertura', preliminaryKey: 'preliminary', preliminaryColor: SERIES_PALETTE.greenPale, preliminaryLabel: 'Preliminar: año en curso anualizado' },
                    { key: 'importaciones', name: 'Importaciones', color: SEMANTIC_COLORS.negative, type: 'bar', stackId: 'apertura', preliminaryKey: 'preliminary', preliminaryColor: SERIES_PALETTE.redPale },
                    { key: 'apertura', name: 'Total', color: UI_COLORS.imperialGold, type: 'line', strokeWidth: 2, hideInTooltip: true },
                ],
                showTooltipTotal: true,
                methodology: [
                    { title: 'Definición', description: 'Suma anual de exportaciones e importaciones de bienes del ICA, dividida por el PBI anual en dólares corrientes.' },
                    { title: 'Frecuencia', description: 'Serie anual. El último año, si aún no tiene los 12 meses, se anualiza y se marca como preliminar.' },
                ],
                valueFormat: 'percent',
                yAxisDecimals: 1,
                yAxisLabel: '% del PBI',
                leftYAxisDomain: 'auto-pad',
            },
        ],
    };
}
