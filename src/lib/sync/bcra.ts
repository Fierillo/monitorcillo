import type { BcraApiResponse, BcraVariablePage, BcraVariableRow, EmisionRawRow } from '@/types';
import { fetchJson } from '../protocols';

async function fetchBcraVariablePage(idVariable: number, from: string, to: string, offset: number): Promise<BcraVariablePage> {
    const url = `https://api.bcra.gob.ar/estadisticas/v4.0/Monetarias/${idVariable}?Desde=${from}&Hasta=${to}&limit=3000&offset=${offset}`;
    const { content } = await fetchJson(url);
    const parsed = content as BcraApiResponse;

    return {
        detalle: parsed.results?.[0]?.detalle || [],
        count: parsed.metadata?.resultset?.count || 0,
        limit: parsed.metadata?.resultset?.limit || 3000,
    };
}

export async function fetchBcraVariable(idVariable: number, from: string, to: string): Promise<BcraVariableRow[]> {
    const allRows: BcraVariableRow[] = [];
    let offset = 0;
    let count = 0;
    let limit = 3000;

    do {
        const page = await fetchBcraVariablePage(idVariable, from, to, offset);
        allRows.push(...page.detalle);
        count = page.count;
        limit = page.limit;
        offset += limit;
    } while (offset < count);

    return allRows;
}

/** BCRA monetary effect (positive injects pesos) of its operations with the Treasury: 48 net foreign-currency purchases,
 * 49 temporary advances, 50 transfers of profits, 51 the rest (the auctions' cash among them). */
const TESORO_VARIABLES = [48, 49, 50, 51];
/** BCRA monetary effect of its other operations (government-bond trading and OMAs, BOPREAL, repos, expenses, FX futures), published with the Treasury variables. */
const OTROS_VARIABLES = [59];
/** Deposits of financial institutions in their current account at the BCRA (bank reserves): a daily stock, in millions of pesos. */
const ENCAJES_VARIABLE = 19;

export async function fetchEmisionRaw(from: string, to: string): Promise<{ compraData: BcraVariableRow[]; tcData: BcraVariableRow[]; tesoroData: BcraVariableRow[][]; otrosData: BcraVariableRow[][]; encajesData: BcraVariableRow[] }> {
    const fetchAll = (variables: number[]) => Promise.all(variables.map(variable => fetchBcraVariable(variable, from, to)));
    const [compraData, tcData, tesoroData, otrosData, encajesData] = await Promise.all([
        fetchBcraVariable(78, from, to),
        fetchBcraVariable(4, from, to),
        fetchAll(TESORO_VARIABLES),
        fetchAll(OTROS_VARIABLES),
        fetchBcraVariable(ENCAJES_VARIABLE, from, to).catch(() => []),
    ]);

    return { compraData, tcData, tesoroData, otrosData, encajesData };
}

function finiteValuesByDate(rows: BcraVariableRow[]): Map<string, number> {
    return new Map(rows
        .map(row => [row.fecha, Number(row.valor)] as const)
        .filter((row): row is readonly [string, number] => Number.isFinite(row[1])));
}

/** Sum of the given variables of each day that has all of them. */
function sumByDate(variables: number[], variablesData: BcraVariableRow[][]): Map<string, number> {
    const emptyVariable = variables.find((_, index) => !variablesData[index]?.length);
    if (emptyVariable !== undefined) {
        throw new Error(`Failed to sync emission data. BCRA variable ${emptyVariable} returned no observations, so existing data was preserved.`);
    }
    const [first, ...others] = variablesData.map(finiteValuesByDate);
    const sums = new Map<string, number>();
    for (const [fecha, value] of first) {
        const rest = others.map(values => values.get(fecha));
        if (rest.every((item): item is number => item !== undefined)) sums.set(fecha, rest.reduce((sum, item) => sum + item, value));
    }
    return sums;
}

export function buildEmissionRows(compraData: BcraVariableRow[], tcData: BcraVariableRow[], tesoroData: BcraVariableRow[][], otrosData: BcraVariableRow[][], encajesData: BcraVariableRow[] = []): EmisionRawRow[] {
    if (compraData.length === 0) {
        throw new Error('Failed to sync emission data. BCRA variable 78 returned no observations, so existing data was preserved.');
    }
    if (tcData.length === 0) {
        throw new Error('Failed to sync emission data. BCRA variable 4 returned no exchange rates, so existing data was preserved.');
    }

    const tcByIso = finiteValuesByDate(tcData);
    const missingExchangeRateDates = compraData.filter(row => !tcByIso.has(row.fecha)).map(row => row.fecha);
    if (missingExchangeRateDates.length > 0) {
        throw new Error(`Failed to sync emission data. Missing BCRA exchange rates for ${missingExchangeRateDates.slice(0, 5).join(', ')}${missingExchangeRateDates.length > 5 ? ' and more dates' : ''}. Existing data was preserved.`);
    }
    const tesoroByIso = sumByDate(TESORO_VARIABLES, tesoroData);
    const otrosByIso = sumByDate(OTROS_VARIABLES, otrosData);
    // Unlike the Treasury variables, missing reserves never stop the sync: those days just have no reserves figure.
    const encajesByIso = finiteValuesByDate(encajesData);

    return compraData.map((row) => {
        const compra = Number(row.valor);
        const tc = tcByIso.get(row.fecha)!;
        if (!Number.isFinite(compra)) {
            throw new Error(`Failed to sync emission data. Invalid BCRA purchase value for ${row.fecha}. Existing data was preserved.`);
        }
        const tesoro = tesoroByIso.get(row.fecha);
        const otros = otrosByIso.get(row.fecha);
        return { fecha: row.fecha, compra_dolares: compra, tc, bcra: compra * tc, ...(tesoro === undefined ? {} : { tesoro }), ...(otros === undefined ? {} : { otros_bcra: otros }), ...(encajesByIso.has(row.fecha) ? { encajes: encajesByIso.get(row.fecha) } : {}) };
    });
}
