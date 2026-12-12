import type { PobrezaRawRow } from '@/types';
import { argentinaToday, isoDate, monthNumber } from './normalize/dates';
import { extractFileLinks, fetchJson, fetchPdf, parseUtdtAssetDate } from './protocols';
import { fetchLastModifiedDate, fetchTextFromUrl } from './sync/http-client';
import { mergeByFecha } from './sync/merge-raw';
import { firstUsable, minLatestAnnualPeriod } from './sync/source-chain';
import { fetchTimeSeries } from './sync/time-series-client';

const INDEC_POBREZA_SERIES_ID = '64.2_POBLACION_NUA_0_0_34_74';
const UTDT_POBREZA_URL = 'https://www.utdt.edu/ver_contenido.php?id_contenido=22217&id_item_menu=36605';
const UTDT_ORIGIN = 'https://www.utdt.edu';
const UTDT_SHINY_URL = 'https://mrozada.shinyapps.io/shinynowcast/';
const UCA_REPO_ORIGIN = 'https://repositorio.uca.edu.ar';
const UCA_POBREZA_SEARCH_URL = `${UCA_REPO_ORIGIN}/simple-search?query=%22privaciones+socio-econ%C3%B3micas+de+los+hogares+urbanos%22+OR+%22condiciones+materiales+de+vida+de+los+hogares+y+la+poblaci%C3%B3n%22&sort_by=dc.date.issued_dt&order=desc&rpp=20`;
const UCA_POBREZA_TITLE = /condiciones materiales de vida de los hogares|privaciones socio-econ[oó]micas de los hogares urbanos/i;
const PDF_FETCH_CONCURRENCY = 4;
const SHINY_TIMEOUT_MS = 30_000;
const UCA_FETCH_TIMEOUT_MS = 30_000;
const UCA_EDSA_START_YEAR = 2010;
const UCA_CMS_ORIGIN = 'https://wadmin.uca.edu.ar';
const UCA_CMS_ODSA_PAGE = 'simplepage/get/?q=observatorio-de-la-deuda-social-argentina';
/** EDSA surveys the third quarter (dated September); ODSA presents it in early December. */
const UCA_SURVEY_MONTH = 9;
const UCA_RELEASE_LAG_DAYS = 90;

type UcaRow = PobrezaRawRow & { publishedAt: string | null };

function periodToFecha(period: string): string | null {
    const match = period.match(/([A-Za-z]{3})(\d{2})([A-Za-z]{3})(\d{2})/);
    if (!match) return null;
    const endMonth = monthNumber(match[3]);
    return endMonth ? isoDate(2000 + Number(match[4]), endMonth, 1) : null;
}

export type UtdtPeriodPdfLink = {
    period: string;
    url: string;
};

export type UtdtShinyTrace = {
    name?: string;
    text?: unknown[];
    y?: unknown[];
};

type PobrezaSourceReport = {
    rows: PobrezaRawRow[];
    publishedAt: string | null;
    sourcePublications?: Array<{ id: string; publishedAt: string; periodDate: string | null }>;
};

function latestDate(a: string | null, b: string | null): string | null {
    if (!a) return b;
    if (!b) return a;
    return a > b ? a : b;
}

function absoluteUtdtUrl(url: string): string {
    return url.startsWith('http') ? url : `${UTDT_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

function stripHtml(html: string): string {
    return html.replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function parsePercentToken(token: string): number | null {
    const value = Number(token.replace(',', '.'));
    return Number.isFinite(value) ? value : null;
}

export function parseUtdtChartImageUrl(html: string): string | null {
    const section = html.match(/El siguiente gr[aá]fico[\s\S]*?<img\s+src=["']([^"']+\.(?:png|webp|jpe?g))["']/i);
    const matched = section?.[1]
        ?? Array.from(html.matchAll(/<img\s+src=["']([^"']+\.(?:png|webp|jpe?g))["']/gi))
            .map(match => match[1])
            .find(src => /\/imagen\/_\d+\.(?:png|webp|jpe?g)$/i.test(src));
    return matched ? absoluteUtdtUrl(matched) : null;
}

/** Archive of monthly nowcast reports linked on the UTDT page (period label → PDF). */
export function parseUtdtPeriodPdfLinks(html: string): UtdtPeriodPdfLink[] {
    const byPeriod = new Map<string, UtdtPeriodPdfLink>();

    for (const link of extractFileLinks(html, { origin: UTDT_ORIGIN, extensions: ['pdf'] })) {
        if (!/^[A-Za-z]{3}\d{2}[A-Za-z]{3}\d{2}$/.test(link.label)) continue;
        if (!byPeriod.has(link.label)) byPeriod.set(link.label, { period: link.label, url: link.href });
    }

    return Array.from(byPeriod.values());
}

export function parseUtdtPublicationDate(html: string): string | null {
    const dates = [
        parseUtdtAssetDate(parseUtdtChartImageUrl(html) ?? ''),
        ...parseUtdtPeriodPdfLinks(html).map(link => parseUtdtAssetDate(link.url)),
    ];
    return dates.reduce(latestDate, null);
}

export function parsePovertyRateFromPdfText(text: string): number | null {
    const normalized = text.replace(/\s+/g, ' ');
    const patterns = [
        /nowcast estima una tasa de pobreza de\s*([\d.,]+)\s*(?:%|por\s*ciento)/i,
        /estima una tasa de pobreza de\s*([\d.,]+)\s*(?:%|por\s*ciento)/i,
        /tasa de pobreza de\s*([\d.,]+)\s*(?:%|por\s*ciento)/i,
    ];

    for (const pattern of patterns) {
        const match = normalized.match(pattern);
        if (!match) continue;
        const value = parsePercentToken(match[1]);
        if (value != null && value >= 15 && value <= 70) return value;
    }

    return null;
}

export function parseLatestUtdtNowcastRow(html: string): PobrezaRawRow | null {
    const text = stripHtml(html);
    const match = text.match(/pobreza\s+de\s+([\d.,]+)%\s+para\s+el\s+semestre\s+([A-Za-z]{3}\d{2}[A-Za-z]{3}\d{2})/i)
        ?? text.match(/pobreza\s+de\s+([\d.,]+)\s+por\s+ciento\s+para\s+el\s+semestre\s+([A-Za-z]{3}\d{2}[A-Za-z]{3}\d{2})/i);
    if (!match) return null;
    const fecha = periodToFecha(match[2]);
    const value = parsePercentToken(match[1]);
    return fecha && value != null ? { fecha, pobreza_utdt: value } : null;
}

export function utdtShinyTracesIncludeProjection(traces: UtdtShinyTrace[]): boolean {
    return traces.some(trace => trace.name === 'proy' && (trace.y?.length ?? 0) > 0);
}

function utdtShinyTraceRows(trace: UtdtShinyTrace | undefined): PobrezaRawRow[] {
    return (trace?.text ?? []).flatMap((text, index) => {
        const period = String(text).match(/Semestre\s*:\s*([A-Za-z]{3}\d{2}[A-Za-z]{3}\d{2})/i)?.[1];
        const value = Number(trace?.y?.[index]);
        const fecha = period ? periodToFecha(period) : null;
        return fecha && Number.isFinite(value) ? [{ fecha, pobreza_utdt: value }] : [];
    });
}

export function parseUtdtShinyRows(traces: UtdtShinyTrace[]): PobrezaRawRow[] {
    const tracesByName = new Map(traces.map(trace => [trace.name, trace]));
    return mergeByFecha(...(['oficial', 'serie', 'proy'] as const).map(name => utdtShinyTraceRows(tracesByName.get(name))));
}

export function composeUtdtNowcastRows(sources: {
    shiny?: PobrezaRawRow[];
    pdf?: PobrezaRawRow[];
    latest?: PobrezaRawRow | null;
}): PobrezaRawRow[] {
    return mergeByFecha(sources.shiny ?? [], sources.pdf ?? [], sources.latest ? [sources.latest] : []);
}

export function indecFechaToSemesterEnd(fecha: string): string | null {
    const [year, month] = fecha.split('-').map(Number);
    if (!year || !month) return null;
    return new Date(Date.UTC(year, month - 2, 1)).toISOString().split('T')[0];
}

function lastMatchIndex(text: string, pattern: RegExp): number {
    let last = -1;
    const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
    for (const match of text.matchAll(new RegExp(pattern.source, flags))) {
        if (match.index != null) last = match.index;
    }
    return last;
}

function parseUcaPercentRun(text: string): number[] {
    return [...text.matchAll(/\d{1,2}[.,]\d/g)]
        .map(match => Number(match[0].replace(',', '.')))
        .filter(value => Number.isFinite(value));
}

function selectUcaEstimates(values: number[], expectedCount: number): number[] {
    if (values.length >= expectedCount * 2) return values.slice(0, expectedCount);
    if (values.length >= expectedCount) return values.slice(0, expectedCount);
    return values;
}

function parseUcaYearRange(text: string): { startYear: number; expectedCount: number } | null {
    const match = text.match(/Años\s+(\d{4})-(\d{4})/i);
    if (!match) return null;
    const startYear = Number(match[1]);
    const endYear = Number(match[2]);
    if (!Number.isFinite(startYear) || !Number.isFinite(endYear) || endYear < startYear) return null;
    return { startYear, expectedCount: endYear - startYear + 1 };
}

function parseUcaTotalesFromWindow(window: string): PobrezaRawRow[] {
    const totalsIdx = window.lastIndexOf('TOTALES');
    if (totalsIdx < 0) return [];

    const afterTotals = window.slice(totalsIdx);
    const estadistico = afterTotals.match(/Estad[ií]stico(?:\s+L[ií]mite\s+superior)?[^\d\n]*([^\n]+)/i);
    if (!estadistico) return [];

    const yearRange = parseUcaYearRange(window);
    const startYear = yearRange?.startYear ?? UCA_EDSA_START_YEAR;
    const expectedCount = yearRange?.expectedCount ?? 0;
    const values = parseUcaPercentRun(estadistico[1]);
    const estimates = expectedCount > 0 ? selectUcaEstimates(values, expectedCount) : values;
    if (estimates.length < 8 || estimates.some(value => value < 15 || value > 70)) return [];

    return estimates.map((pobreza_uca, index) => ({
        fecha: `${startYear + index}-09-01`,
        pobreza_uca,
    }));
}

export function parseUcaEdsaPovertyRows(text: string): PobrezaRawRow[] {
    const caption = lastMatchIndex(text, /Figura\s*2\.4/gi);
    const windows = caption >= 0
        ? [text.slice(Math.max(0, caption - 5000), caption), text.slice(caption, caption + 4000)]
        : [text];

    for (const window of windows) {
        const rows = parseUcaTotalesFromWindow(window);
        if (rows.length > 0) return rows;
    }

    return [];
}

/** People-poverty series of the ODSA annual report chart: two runs (households, people) of one value per year; people is the higher one. */
export function parseUcaAnnualReportPovertyRows(text: string): PobrezaRawRow[] {
    const heading = text.search(/TASAS DE POBREZA MONETARIA EN BASE A EDSA-ODSA/i);
    if (heading < 0) return [];
    const nextChart = text.slice(heading + 1).search(/TASAS DE /i);
    const chart = text.slice(heading, nextChart < 0 ? undefined : heading + 1 + nextChart);
    const years = chart.match(/(\d{4})\s*[-–]\s*(\d{4})/);
    if (!years) return [];
    const startYear = Number(years[1]);
    const count = Number(years[2]) - startYear + 1;

    const runs: number[][] = [[]];
    for (const line of chart.split('\n')) {
        const value = line.trim().match(/^(\d{1,2})[.,]\s?(\d)$/);
        if (value) runs.at(-1)!.push(Number(`${value[1]}.${value[2]}`));
        else if (runs.at(-1)!.length > 0) runs.push([]);
    }
    const series = runs.filter(run => run.length === count);
    if (series.length !== 2) return [];
    const [people, households] = series[0].every((value, index) => value >= series[1][index]) ? series : [series[1], series[0]];
    if (people.some((value, index) => value < households[index] || value < 15 || value > 70)) return [];

    return people.map((pobreza_uca, index) => ({ fecha: `${startYear + index}-09-01`, pobreza_uca }));
}

function decodeHtmlEntities(value: string): string {
    return value
        .replace(/&#x20;/gi, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
        .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(Number.parseInt(code, 16)));
}

export function parseUcaPovertyItemUrl(html: string): string | null {
    for (const match of html.matchAll(/<td headers=["']t3["'][^>]*>\s*<a href=["'](\/handle\/\d+\/\d+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        const title = decodeHtmlEntities(stripHtml(match[2]));
        if (!UCA_POBREZA_TITLE.test(title)) continue;
        return `${UCA_REPO_ORIGIN}${match[1]}`;
    }

    return null;
}

export function parseUcaPovertyPdfUrl(html: string): string | null {
    const link = extractFileLinks(html, { origin: UCA_REPO_ORIGIN, extensions: ['pdf'] })
        .find(candidate => /\/bitstream\//i.test(candidate.href));
    return link?.href ?? null;
}

export function overlayIndecOnNowcast(rows: PobrezaRawRow[]): PobrezaRawRow[] {
    const nowcastFechas = new Set(rows.filter(row => row.pobreza_utdt != null).map(row => row.fecha));
    const official = rows.flatMap(row => {
        const indec = Number(row.pobreza_indec);
        const semesterEnd = indecFechaToSemesterEnd(row.fecha);
        return Number.isFinite(indec) && semesterEnd && nowcastFechas.has(semesterEnd)
            ? [{ fecha: semesterEnd, pobreza_utdt: indec }]
            : [];
    });
    return mergeByFecha(rows, official);
}

export function parseUtdtShinyWorkerId(message: string): string | null {
    try {
        const workerId = JSON.parse(message)?.config?.workerId;
        return typeof workerId === 'string' && workerId.length > 0 ? workerId : null;
    } catch {
        return null;
    }
}

async function fetchUtdtRowsFromShiny(): Promise<PobrezaRawRow[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SHINY_TIMEOUT_MS);

    try {
        const tokenResponse = await fetch(`${UTDT_SHINY_URL}__token__/`, { signal: controller.signal });
        if (!tokenResponse.ok) throw new Error(`UTDT Shiny token request failed with HTTP ${tokenResponse.status}.`);
        const token = (await tokenResponse.text()).trim();
        const bootstrapServerId = String(Math.floor(Math.random() * 1_000)).padStart(3, '0');
        const bootstrapSessionId = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
        const bootstrapUrl = `wss://mrozada.shinyapps.io/shinynowcast/__sockjs__/n=monitorcillo/t=${token}/s=0/${bootstrapServerId}/${bootstrapSessionId}/websocket`;
        const workerId = await new Promise<string>((resolve, reject) => {
            const socket = new WebSocket(bootstrapUrl);
            let settled = false;

            const finish = (value: string | null, error?: Error) => {
                if (settled) return;
                settled = true;
                socket.close();
                if (value) resolve(value);
                else reject(error);
            };

            controller.signal.addEventListener('abort', () => finish(null, new Error('UTDT Shiny worker request timed out.')), { once: true });
            socket.onerror = () => finish(null, new Error('UTDT Shiny worker WebSocket connection failed.'));
            socket.onclose = () => finish(null, new Error('UTDT Shiny worker WebSocket closed before returning its ID.'));
            socket.onmessage = event => {
                const value = parseUtdtShinyWorkerId(String(event.data));
                if (value) finish(value);
            };
        });
        const serverId = String(Math.floor(Math.random() * 1_000)).padStart(3, '0');
        const sessionId = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
        const socketUrl = `wss://mrozada.shinyapps.io/shinynowcast/__sockjs__/n=monitorcillo/t=${token}/w=${workerId}/s=0/${serverId}/${sessionId}/websocket`;

        return await new Promise<PobrezaRawRow[]>((resolve, reject) => {
            const socket = new WebSocket(socketUrl);
            let settled = false;
            let bestRows: PobrezaRawRow[] = [];

            const finish = (rows: PobrezaRawRow[], error?: Error) => {
                if (settled) return;
                settled = true;
                socket.close();
                if (error && rows.length === 0) reject(error);
                else resolve(rows);
            };

            controller.signal.addEventListener('abort', () => {
                finish(bestRows, bestRows.length > 0 ? undefined : new Error('UTDT Shiny request timed out.'));
            }, { once: true });
            socket.onerror = () => finish(bestRows, bestRows.length > 0 ? undefined : new Error('UTDT Shiny WebSocket connection failed.'));
            socket.onclose = () => finish(bestRows, bestRows.length > 0 ? undefined : new Error('UTDT Shiny WebSocket closed before returning graph data.'));
            socket.onmessage = (event) => {
                const message = String(event.data);
                if (message === 'o') {
                    socket.send(JSON.stringify(['0#0|o|']));
                    const data = {
                        '.clientdata_output_graph_width': 1400,
                        '.clientdata_output_graph_height': 560,
                        '.clientdata_output_graph_hidden': false,
                        '.clientdata_pixelratio': 1,
                        '.clientdata_url_protocol': 'https:',
                        '.clientdata_url_hostname': 'mrozada.shinyapps.io',
                        '.clientdata_url_port': '',
                        '.clientdata_url_pathname': '/shinynowcast/',
                        '.clientdata_url_search': '',
                        '.clientdata_url_hash': '',
                        '.clientdata_url_hash_initial': '',
                        '.clientdata_singletons': '',
                    };
                    socket.send(JSON.stringify([`1#0|m|${JSON.stringify({ method: 'init', data })}`]));
                    return;
                }

                if (!message.startsWith('a[')) return;
                for (const robustMessage of JSON.parse(message.slice(1)) as string[]) {
                    const payloadText = robustMessage.match(/^\d+#\d+\|m\|([\s\S]+)$/)?.[1];
                    if (!payloadText) continue;
                    const payload = JSON.parse(payloadText);
                    const traces = payload.values?.graph?.x?.data;
                    if (!Array.isArray(traces)) continue;
                    const rows = parseUtdtShinyRows(traces);
                    if (rows.length > bestRows.length) bestRows = rows;
                    if (utdtShinyTracesIncludeProjection(traces) && rows.length > 0) finish(rows);
                }
            };
        });
    } finally {
        clearTimeout(timeout);
    }
}

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
    if (items.length === 0) return [];
    const results = new Array<R>(items.length);
    let nextIndex = 0;

    async function worker() {
        while (nextIndex < items.length) {
            const index = nextIndex++;
            results[index] = await mapper(items[index]);
        }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
    return results;
}

export async function fetchUtdtRowsFromPeriodPdfs(links: UtdtPeriodPdfLink[]): Promise<PobrezaRawRow[]> {
    const rows = await mapWithConcurrency(links, PDF_FETCH_CONCURRENCY, async (link) => {
        const fecha = periodToFecha(link.period);
        if (!fecha) return null;

        try {
            const document = await fetchPdf(link.url);
            const value = parsePovertyRateFromPdfText(document.content.text);
            if (value == null) {
                console.warn(`UTDT PDF ${link.period}: could not extract poverty rate`);
                return null;
            }
            return { fecha, pobreza_utdt: value } satisfies PobrezaRawRow;
        } catch (error) {
            console.error(`UTDT PDF ${link.period}: download/parse failed`, error);
            return null;
        }
    });

    return mergeByFecha(rows.filter(row => row !== null));
}

export async function fetchIndecPobrezaRows(): Promise<PobrezaRawRow[]> {
    const response = await fetchTimeSeries({ ids: [INDEC_POBREZA_SERIES_ID] });
    return (response.data ?? [])
        .filter(row => typeof row[0] === 'string' && row[1] != null)
        .map(row => ({ fecha: row[0], pobreza_indec: Number(row[1]) * 100 }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

async function fetchUtdtPobrezaReport(): Promise<PobrezaSourceReport> {
    try {
        const shinyPromise = fetchUtdtRowsFromShiny().catch((error) => {
            console.error('Failed to extract UTDT nowcast from Shiny:', error);
            return [] as PobrezaRawRow[];
        });
        const html = await fetchTextFromUrl(UTDT_POBREZA_URL);
        const periodLinks = parseUtdtPeriodPdfLinks(html);
        const publishedAt = parseUtdtPublicationDate(html);
        const latestPdfLinks = periodLinks.slice(0, 1);

        const [shinyRows, pdfRows] = await Promise.all([
            shinyPromise,
            latestPdfLinks.length > 0
                ? fetchUtdtRowsFromPeriodPdfs(latestPdfLinks)
                : Promise.resolve([] as PobrezaRawRow[]),
        ]);

        const rows = composeUtdtNowcastRows({
            shiny: shinyRows,
            pdf: pdfRows,
            latest: parseLatestUtdtNowcastRow(html),
        });
        if (rows.length === 0) {
            console.error('UTDT nowcast: no rows extracted from Shiny, the latest PDF, or page text.');
        }

        return { rows, publishedAt };
    } catch (error) {
        console.error('Failed to extract UTDT nowcast:', error);
        return { rows: [], publishedAt: null };
    }
}

/** Any UCA poverty document: the repository statistical document (Figura 2.4) or the ODSA annual report chart. */
async function fetchUcaDocumentRows(pdfUrl: string): Promise<UcaRow[]> {
    const [document, publishedAt] = await Promise.all([
        fetchPdf(pdfUrl, { timeoutMs: UCA_FETCH_TIMEOUT_MS }),
        fetchLastModifiedDate(pdfUrl),
    ]);
    const edsaRows = parseUcaEdsaPovertyRows(document.content.text);
    const rows = edsaRows.length > 0 ? edsaRows : parseUcaAnnualReportPovertyRows(document.content.text);
    return rows.map(row => ({ ...row, publishedAt }));
}

async function fetchUcaRepositoryRows(): Promise<UcaRow[]> {
    const itemUrl = parseUcaPovertyItemUrl(await fetchTextFromUrl(UCA_POBREZA_SEARCH_URL, { timeoutMs: UCA_FETCH_TIMEOUT_MS }));
    if (!itemUrl) throw new Error('no poverty statistical document found in the repository search');
    const pdfUrl = parseUcaPovertyPdfUrl(await fetchTextFromUrl(itemUrl, { timeoutMs: UCA_FETCH_TIMEOUT_MS }));
    if (!pdfUrl) throw new Error(`no PDF bitstream linked from ${itemUrl}`);
    return fetchUcaDocumentRows(pdfUrl);
}

async function fetchUcaCms<T>(route: string): Promise<T[]> {
    const { content } = await fetchJson(`${UCA_CMS_ORIGIN}/api/${route}&locale=es`, { timeoutMs: UCA_FETCH_TIMEOUT_MS });
    const data = (content as { data?: unknown } | null)?.data;
    return Array.isArray(data) ? data as T[] : [];
}

/** PDFs whose link names a year range ending at or after minYear (e.g. «… (2017-2026)»), newest range first. */
function ucaReportPdfCandidates(postBodies: string[], minYear: number): string[] {
    return postBodies
        .flatMap(body => extractFileLinks(body, { origin: UCA_CMS_ORIGIN, extensions: ['pdf'] }))
        .map(link => ({ url: link.href, endYear: Number([...link.label.matchAll(/\d{4}\s*(?:[-–]|&ndash;)\s*(\d{4})/g)].at(-1)?.[1] ?? 0) }))
        .filter(link => link.endYear >= minYear)
        .sort((a, b) => b.endYear - a.endYear)
        .map(link => link.url);
}

/** ODSA landing page (UCA CMS) → its news lists → posts → linked report PDFs, newest year range first. */
async function fetchUcaNewsReportRows(minLatest: string): Promise<UcaRow[]> {
    const [landing] = await fetchUcaCms<{ pages?: Record<string, Array<{ entityType?: string; route?: string }>> }>(UCA_CMS_ODSA_PAGE);
    const listRoutes = Object.values(landing?.pages ?? {}).flat()
        .flatMap(entry => entry.entityType === 'EntityList' && entry.route ? [entry.route] : []);
    const lists = await Promise.all(listRoutes.map(route => fetchUcaCms<{ entityList?: Array<{ entity?: Array<{ typeEntity?: string; systemTitle?: string }> }> }>(route)));
    const postSlugs = lists.flatMap(([list]) => list?.entityList ?? []).flatMap(list => list.entity ?? [])
        .flatMap(entity => entity.typeEntity === 'Post' && entity.systemTitle ? [entity.systemTitle] : []);
    const posts = await Promise.all(postSlugs.map(slug => fetchUcaCms<{ body?: string }>(`post/get/?q=${encodeURIComponent(slug)}`)));
    const candidates = ucaReportPdfCandidates(posts.map(([post]) => post?.body ?? ''), Number(minLatest.slice(0, 4)));
    if (candidates.length === 0) throw new Error(`no ODSA news post links a report covering ${minLatest.slice(0, 4)}`);

    return firstUsable('UCA ODSA report PDFs', candidates.map(url => ({ name: url, run: () => fetchUcaDocumentRows(url) })), { minLatest });
}

/** UCA EDSA people poverty: institutional repository → ODSA annual report linked from the UCA news, whichever has the expected year. */
export async function fetchUcaPobrezaReport(today: string = argentinaToday()): Promise<PobrezaSourceReport> {
    const minLatest = minLatestAnnualPeriod(today, UCA_SURVEY_MONTH, UCA_RELEASE_LAG_DAYS);
    const rows = await firstUsable('UCA EDSA pobreza', [
        { name: 'repositorio', run: fetchUcaRepositoryRows },
        { name: 'novedades ODSA', run: () => fetchUcaNewsReportRows(minLatest) },
    ], { minLatest });

    return {
        rows: rows.map(({ fecha, pobreza_uca }) => ({ fecha, pobreza_uca })),
        publishedAt: rows.reduce<string | null>((latest, row) => latestDate(latest, row.publishedAt), null),
    };
}

export async function fetchPobrezaRawReport(today: string = argentinaToday()): Promise<PobrezaSourceReport> {
    const [indecRows, utdtReport, ucaReport] = await Promise.all([
        fetchIndecPobrezaRows(),
        fetchUtdtPobrezaReport(),
        fetchUcaPobrezaReport(today),
    ]);

    const rows = overlayIndecOnNowcast(mergeByFecha(indecRows, utdtReport.rows, ucaReport.rows));

    return {
        rows,
        publishedAt: utdtReport.publishedAt,
        sourcePublications: [
            { id: 'pobreza-utdt', publishedAt: utdtReport.publishedAt, periodDate: utdtReport.rows.at(-1)?.fecha ?? null },
            { id: 'pobreza-uca', publishedAt: ucaReport.publishedAt, periodDate: ucaReport.rows.at(-1)?.fecha ?? null },
        ].filter((source): source is { id: string; publishedAt: string; periodDate: string | null } => source.publishedAt !== null),
    };
}
