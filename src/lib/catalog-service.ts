import type { CatalogIndicatorRow, DataRow, IndicatorType } from '@/types';
import { buildIndicatorCatalogItem, buildIndicatorsCatalog, CATALOG_INDICATOR_SPECS, DEFAULT_CATALOG } from './catalog';
import { latestRawDate, latestRow, rowDate } from './catalog/rows';
import { argentinaToday } from './normalize/dates';

export type CatalogDataSources = {
    loadedRowsAreAuthoritative?: boolean;
    getCatalogRows: () => Promise<CatalogIndicatorRow[]>;
    getNormalizedRows: (type: IndicatorType) => Promise<DataRow[] | null>;
    getRawRows: (type: IndicatorType) => Promise<DataRow[] | null>;
    getLatestNormalizedRow?: (type: IndicatorType, valueColumn: string, fallbackColumns?: string[]) => Promise<DataRow | null>;
    getNormalizedRowByDate?: (type: IndicatorType, date: string) => Promise<DataRow | null>;
    getRawRowByDate?: (type: IndicatorType, date: string) => Promise<DataRow | null>;
    getLatestRawDate?: (type: IndicatorType, fields: string[]) => Promise<string | null>;
    getPublicationDate?: (id: string) => Promise<string | null>;
    getPublicationDates?: (ids: string[]) => Promise<Record<string, string | null>>;
};

async function defaultCatalogDataSources(): Promise<CatalogDataSources> {
    const db = await import('./db');

    return {
        loadedRowsAreAuthoritative: true,
        getCatalogRows: db.getIndicatorsCatalog,
        getNormalizedRows: async (type) => db.getNormalizedData(type) as Promise<DataRow[] | null>,
        getRawRows: async (type) => db.getRawData(type) as Promise<DataRow[]>,
        getLatestNormalizedRow: async (type, valueColumn, fallbackColumns) => db.getLatestNormalizedData(type, valueColumn, fallbackColumns ?? []) as Promise<DataRow | null>,
        getNormalizedRowByDate: async (type, date) => db.getNormalizedDataByDate(type, date) as Promise<DataRow | null>,
        getRawRowByDate: async (type, date) => db.getRawDataByDate(type, date) as Promise<DataRow | null>,
        getLatestRawDate: db.getLatestRawDate,
        getPublicationDate: db.getIndicatorPublicationDate,
        getPublicationDates: async (ids) => Object.fromEntries(await Promise.all(ids.map(async id => [id, await db.getUpcomingPublicationDate(id, argentinaToday())]))),
    };
}

const SOURCE_PUBLICATION_IDS: Partial<Record<string, string[]>> = {
    inflacion: ['indec-ipc', 'inflacion-equilibra', 'bcra-rem'],
    emision: ['tesoro-licitacion'],
    recaudacion: ['mecon-recaudacion'],
    pobreza: ['indec-canasta', 'pobreza-uca', 'indec-pobreza'],
    'poder-adquisitivo': ['indec-salarios', 'indec-ipc'],
    emae: ['indec-emae'],
    'balanza-comercial': ['indec-ica'],
    icg: ['icg-next'],
    deuda: ['deuda-boletin'],
};

function rowByDate(rows: DataRow[], date: string): DataRow | null {
    return rows.find(row => rowDate(row) === date) ?? null;
}

export function catalogBaseFromRows(rows: CatalogIndicatorRow[]): CatalogIndicatorRow[] {
    if (rows.length === 0) return DEFAULT_CATALOG.map(row => ({ ...row }));

    const knownIds = new Set(rows.map(row => row.id));
    const missingDefaults = DEFAULT_CATALOG
        .filter(row => !knownIds.has(row.id))
        .map(row => ({ ...row }));

    return [...rows.map(row => ({ ...row })), ...missingDefaults];
}

export async function buildCurrentIndicatorsCatalog(sources?: CatalogDataSources): Promise<CatalogIndicatorRow[]> {
    const dataSources = sources ?? await defaultCatalogDataSources();
    const baseCatalog = catalogBaseFromRows(await dataSources.getCatalogRows());

    if (dataSources.getLatestNormalizedRow && dataSources.getLatestRawDate) {
        return Promise.all(baseCatalog.map(async item => {
            const spec = CATALOG_INDICATOR_SPECS[item.id];
            if (!spec) return { ...item };

            let normalizedRows: DataRow[] = [];
            let rawRows: DataRow[] = [];
            let rowsRequestCompleted = false;
            try {
                const [normalizedRowsResult, rawRowsResult] = await Promise.all([
                    dataSources.getNormalizedRows(spec.type),
                    dataSources.getRawRows(spec.type),
                ]);
                normalizedRows = normalizedRowsResult ?? [];
                rawRows = rawRowsResult ?? [];
                rowsRequestCompleted = true;
            } catch (error) {
                // Falls back to single-row queries below; log so a failing table load is visible.
                console.error(`[catalog] loading rows for ${item.id} failed:`, error);
            }

            const normalizedRowsAvailable = rowsRequestCompleted && (dataSources.loadedRowsAreAuthoritative === true || normalizedRows.length > 0);
            const rawRowsAvailable = rowsRequestCompleted && (dataSources.loadedRowsAreAuthoritative === true || rawRows.length > 0);

            const valueRow = normalizedRowsAvailable
                ? latestRow(normalizedRows, row => spec.selectValue(row) != null)
                : await dataSources.getLatestNormalizedRow!(spec.type, spec.normalizedValueColumn, spec.fallbackValueColumns);

            const sourcePublicationIds = SOURCE_PUBLICATION_IDS[item.id] ?? [];
            const [rawDate, publicationDate, sourcePublicationDates] = await Promise.all([
                rawRowsAvailable ? Promise.resolve(latestRawDate(rawRows, Object.keys(spec.rawDateFields))) : dataSources.getLatestRawDate!(spec.type, Object.keys(spec.rawDateFields)), // Limitation: without loaded rows the cadence is unknown, so daily fields still count here.
                dataSources.getPublicationDate ? dataSources.getPublicationDate(item.id) : Promise.resolve(null),
                sourcePublicationIds.length > 0 && dataSources.getPublicationDates ? dataSources.getPublicationDates(sourcePublicationIds) : Promise.resolve(undefined),
            ]);
            const lastPublicationIds = [...new Set(Object.values(spec.lastPublicationIds ?? {}))];
            const lastSourcePublications = lastPublicationIds.length > 0 && dataSources.getPublicationDate
                ? Object.fromEntries(await Promise.all(lastPublicationIds.map(async id => [id, await dataSources.getPublicationDate!(id)] as const)))
                : undefined;

            const valueDate = valueRow ? rowDate(valueRow) : null;
            const referenceDate = valueDate ? spec.getReferenceDate(valueDate) : null;
            const referenceRow = referenceDate && dataSources.getNormalizedRowByDate && dataSources.getRawRowByDate
                ? (spec.referenceSource === 'raw' ? rawRowsAvailable : normalizedRowsAvailable)
                    ? rowByDate(spec.referenceSource === 'raw' ? rawRows : normalizedRows, referenceDate)
                    : spec.referenceSource === 'raw'
                        ? await dataSources.getRawRowByDate!(spec.type, referenceDate)
                        : await dataSources.getNormalizedRowByDate!(spec.type, referenceDate)
                : null;

            return buildIndicatorCatalogItem(item, spec, valueRow, rawDate, publicationDate, referenceRow, normalizedRows ?? [], rawRows ?? [], sourcePublicationDates, lastSourcePublications);
        }));
    }

    const types = Array.from(new Set(Object.values(CATALOG_INDICATOR_SPECS).map(spec => spec.type)));
    const normalizedData: Partial<Record<IndicatorType, DataRow[] | null>> = {};
    const rawData: Partial<Record<IndicatorType, DataRow[] | null>> = {};

    await Promise.all(types.map(async type => {
        const [normalizedRows, rawRows] = await Promise.all([
            dataSources.getNormalizedRows(type),
            dataSources.getRawRows(type),
        ]);

        normalizedData[type] = normalizedRows;
        rawData[type] = rawRows;
    }));

    return buildIndicatorsCatalog(baseCatalog, normalizedData, rawData);
}
