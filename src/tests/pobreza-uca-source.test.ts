import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetchText: vi.fn(), fetchPdf: vi.fn(), lastModified: vi.fn() }));
vi.mock('@/lib/sync/http-client', async (importOriginal) => ({ ...await importOriginal<object>(), fetchTextFromUrl: mocks.fetchText, fetchLastModifiedDate: mocks.lastModified }));
vi.mock('@/lib/protocols/pdf', () => ({ fetchPdf: mocks.fetchPdf, parsePdf: vi.fn() }));

import { fetchUcaPobrezaReport, parseUcaAnnualReportPovertyRows } from '@/lib/pobreza-source';

const fixtures = join(__dirname, 'fixtures/uca');
const reportText = readFileSync(join(fixtures, 'informe-anual-2026-tasas-pobreza.txt'), 'utf8');
type CmsFixture = { landing: unknown; lists: Record<string, unknown>; posts: Record<string, { data: Array<{ body: string }> }> };
const cms = JSON.parse(readFileSync(join(fixtures, 'cms-observatorio.json'), 'utf8')) as CmsFixture;

const CMS_API = 'https://wadmin.uca.edu.ar/api/';
const REPORT_PDF = 'https://wadmin.uca.edu.ar/public/ckeditor/Observatorio%20Deuda%20Social/Documentos/2026/OBSERVATORIO_INFORME_2D_.pdf';
const REPO_PDF = 'https://repositorio.uca.edu.ar/bitstream/1/20/1/serie.pdf';
const REPO_TEXT = `
Años 2018-2025. En porcentaje de población.
TOTALES
Estadístico33,639,944,742,443,144,745,036,3
Figura 2.4
`;
const repoRows = [33.6, 39.9, 44.7, 42.4, 43.1, 44.7, 45.0, 36.3].map((pobreza_uca, index) => ({ fecha: `${2018 + index}-09-01`, pobreza_uca }));
const reportRows = [28.2, 33.6, 39.9, 44.7, 42.4, 43.1, 44.7, 45.0, 36.3, 43.4].map((pobreza_uca, index) => ({ fecha: `${2017 + index}-09-01`, pobreza_uca }));

function cmsResponse(url: string, posts = cms.posts): string {
    const path = url.slice(CMS_API.length).replace(/&locale=es$/, '');
    if (path === 'simplepage/get/?q=observatorio-de-la-deuda-social-argentina') return JSON.stringify(cms.landing);
    if (path in cms.lists) return JSON.stringify(cms.lists[path]);
    const slug = path.match(/^post\/get\/\?q=(.+)$/)?.[1];
    if (slug && posts[slug]) return JSON.stringify(posts[slug]);
    throw new Error(`Failed to download ${url}. Status 404`);
}

function network({ repo = true, cmsDown = false, posts = cms.posts, reportPdfText = reportText } = {}) {
    mocks.fetchText.mockImplementation(async (url: string) => {
        if (url.startsWith(CMS_API)) {
            if (cmsDown) throw new Error('Failed to download wadmin. Status 503');
            return cmsResponse(url, posts);
        }
        if (!repo) throw new Error('Failed to download repositorio. Status 500');
        if (url.includes('/simple-search')) return '<td headers="t3"><a href="/handle/1/20">Condiciones materiales de vida de los hogares y la población (2010-2025)</a></td>';
        if (url.endsWith('/handle/1/20')) return `<a href="${REPO_PDF.replace('https://repositorio.uca.edu.ar', '')}">serie.pdf</a>`;
        throw new Error(`unexpected ${url}`);
    });
    mocks.fetchPdf.mockImplementation(async (url: string) => {
        if (url === REPO_PDF) return { url, content: { text: REPO_TEXT, pages: 1 } };
        if (url === REPORT_PDF) return { url, content: { text: reportPdfText, pages: 1 } };
        throw new Error(`unexpected PDF ${url}`);
    });
    mocks.lastModified.mockImplementation(async (url: string) => url === REPORT_PDF ? '2026-12-02' : '2026-04-10');
}

const downloadedPdfs = () => mocks.fetchPdf.mock.calls.map(([url]) => url);
const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('parseUcaAnnualReportPovertyRows', () => {
    it('reads the people (POBLACIÓN) series of the ODSA annual report chart, one row per third quarter', () => {
        expect(parseUcaAnnualReportPovertyRows(reportText)).toEqual(reportRows);
    });

    it('returns nothing when the chart is missing or only one of its two series is present', () => {
        expect(parseUcaAnnualReportPovertyRows('Informe sin la figura de pobreza monetaria')).toEqual([]);
        expect(parseUcaAnnualReportPovertyRows(reportText.slice(0, reportText.indexOf('Fuente:')))).toEqual([]);
    });
});

describe('fetchUcaPobrezaReport', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        quiet();
    });

    it('keeps the repository series when it already has the expected year, without querying the CMS', async () => {
        network();
        const report = await fetchUcaPobrezaReport('2026-11-01');

        expect(report).toEqual({ rows: repoRows, publishedAt: '2026-04-10' });
        expect(mocks.fetchText).not.toHaveBeenCalledWith(expect.stringContaining(CMS_API));
    });

    it('takes the newest annual report linked from the ODSA news when the repository is a year behind, downloading only that PDF', async () => {
        network();
        const report = await fetchUcaPobrezaReport('2026-12-12');

        expect(report).toEqual({ rows: reportRows, publishedAt: '2026-12-02' });
        expect(downloadedPdfs()).toEqual([REPO_PDF, REPORT_PDF]);
    });

    it.each([
        ['the CMS is down', { cmsDown: true }],
        ['no post links a report covering the expected year', { posts: Object.fromEntries(Object.entries(cms.posts).filter(([slug]) => !slug.startsWith('pasado-sin-futuro'))) }],
        ['the report PDF has no poverty chart', { reportPdfText: 'Documento sin la figura' }],
    ])('falls back to the repository series when %s', async (_, options) => {
        network(options);
        const report = await fetchUcaPobrezaReport('2026-12-12');

        expect(report).toEqual({ rows: repoRows, publishedAt: '2026-04-10' });
    });

    it('returns no rows, without throwing, when every source fails', async () => {
        network({ repo: false, cmsDown: true });
        await expect(fetchUcaPobrezaReport('2026-12-12')).resolves.toEqual({ rows: [], publishedAt: null });
    });
});
