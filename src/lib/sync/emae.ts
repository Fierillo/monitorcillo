import type { EmaeRawRow } from '@/types';
import { EMAE_SECTOR_KEYS } from '../emae/schema';
import { EMAE_HISTORICAL_CSV, parseEmaePublicationDate, prependHistoricalEmae } from '../emae-source';
import { buildMonthlyPopulationSeries, parseWorldBankPopulation } from '../population-source';
import { sql } from '../db/client';
import { EMAE_PUBLICATION_PAGE_URL } from './constants';
import { fetchEmaeSectorWorkbookRows, fetchEmaeWorkbookRows } from './cache';
import { fetchTextFromUrl } from './http-client';
import { mergeByFecha } from './merge-raw';
import { fetchJson, fetchTableSeries } from '../protocols';

export async function fetchEmaeRaw(): Promise<{ rows: EmaeRawRow[]; publishedAt: string | null }> {
    const [rows, sectorRows, publicationHtml, historicalRows, populationResponse] = await Promise.all([
        fetchEmaeWorkbookRows(),
        fetchEmaeSectorWorkbookRows(),
        fetchTextFromUrl(EMAE_PUBLICATION_PAGE_URL),
        fetchTableSeries(EMAE_HISTORICAL_CSV),
        fetchJson('https://api.worldbank.org/v2/country/ARG/indicator/SP.POP.TOTL?format=json&date=1992:2025&per_page=100'),
    ]);

    const publishedAt = parseEmaePublicationDate(publicationHtml);
    if (!publishedAt) {
        throw new Error('Failed to parse EMAE publication date. Verify INDEC publication page structure.');
    }

    const extendedRows = prependHistoricalEmae(rows, historicalRows);
    if (extendedRows[0]?.fecha !== '1993-01-01') {
        throw new Error(`Failed to extend EMAE history to 1993. Verify dates and seasonally adjusted indices in ${EMAE_HISTORICAL_CSV.url}, including overlap with the INDEC workbook.`);
    }

    const populationRows = parseWorldBankPopulation(populationResponse.content);
    if (populationRows.length < 2) {
        throw new Error('Failed to parse Argentina population history. Verify World Bank series SP.POP.TOTL.');
    }

    const mergedRows = mergeByFecha(extendedRows, sectorRows);
    const population = buildMonthlyPopulationSeries(populationRows, mergedRows.map(row => row.fecha));
    return { rows: mergedRows.map(row => ({ ...row, poblacion: population.get(row.fecha) ?? null })), publishedAt };
}

export async function ensureEmaeSectorTables(): Promise<void> {
    await sql.query('ALTER TABLE emae_raw ADD COLUMN IF NOT EXISTS poblacion NUMERIC', []);
    for (const column of EMAE_SECTOR_KEYS) await sql.query(`ALTER TABLE emae_raw ADD COLUMN IF NOT EXISTS ${column} NUMERIC`, []);
}
