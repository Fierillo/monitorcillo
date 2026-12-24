import { describe, expect, it, vi } from 'vitest';

const indicators = vi.hoisted(() => ({ getStoredIndicators: vi.fn(), getStoredIndicator: vi.fn() }));
const catalogDb = vi.hoisted(() => ({ getIndicatorsCatalog: vi.fn() }));
const rutasDb = vi.hoisted(() => ({ getRutasTramos: vi.fn(), getRutasLargos: vi.fn() }));

vi.mock('@/lib/indicators', () => indicators);
vi.mock('@/lib/db/rutas', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/db/rutas')>()), ...rutasDb }));
vi.mock('@/lib/db/client', () => ({ sql: {} }));
vi.mock('@/lib/db/catalog', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/db/catalog')>()), ...catalogDb }));
vi.mock('next/font/google', () => ({
    Cinzel: () => ({ variable: 'cinzel' }),
    Libre_Baskerville: () => ({ variable: 'baskerville' }),
}));
vi.mock('@vercel/analytics/next', () => ({ Analytics: () => null }));

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { metadata as rootMetadata } from '@/app/layout';
import { metadata as homeMetadata } from '@/app/page';
import { metadata as adminMetadata } from '@/app/admin/page';
import { generateMetadata } from '@/app/indicador/[id]/page';
import { DEFAULT_CATALOG } from '@/lib/catalog/defaults';
import { SITE_URL } from '@/lib/site';
import { indicatorDatasetJsonLd, serializeJsonLd, websiteJsonLd } from '@/lib/seo';
import type { Indicator } from '@/types';
import type { RutaTramo } from '@/lib/rutas/status';

const inflacion: Indicator = { id: 'inflacion', indicador: 'Inflación (IPC)', referencia: '', dato: '1,5%', fecha: 'NOV 26', fuente: 'INDEC', sourceUrl: 'https://www.indec.gob.ar/', hasDetails: true };
const rutas: Indicator = { id: 'rutas-nacionales', indicador: 'Rutas nacionales', referencia: '', dato: 'Sin tramos cargados', fecha: 'DIC 24', fuente: 'DNV', hasDetails: true };

const tramo = (id: string, rutas: string[], etapa: RutaTramo['etapa']): RutaTramo => ({
    id, nombre: id, rutas, km: null, concesionaria: 'X', fechaTomaPosesion: null, obrasInicialesPct: null, fechaHabilitacionTarifa: null, etapa, pavimento: 'bueno',
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe('robots and sitemap', () => {
    it('allows the site, blocks admin and api, and points to the production sitemap', () => {
        expect(SITE_URL).toBe('https://monitorcillo.fierillo.world');
        expect(robots()).toEqual({
            rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] },
            sitemap: 'https://monitorcillo.fierillo.world/sitemap.xml',
        });
    });

    it('lists home and every stored indicator with details on the production URL', async () => {
        catalogDb.getIndicatorsCatalog.mockResolvedValue(DEFAULT_CATALOG.map(row => row.id === 'rutas-nacionales' ? { ...row, has_details: false } : row));
        const urls = (await sitemap()).map(entry => entry.url);
        expect(urls[0]).toBe(SITE_URL);
        expect(urls.slice(1).sort()).toEqual(DEFAULT_CATALOG.filter(row => row.id !== 'rutas-nacionales').map(row => `${SITE_URL}/indicador/${row.id}`).sort());
    });

    it('merges a partial stored catalog with the default indicators, as the home does', async () => {
        catalogDb.getIndicatorsCatalog.mockResolvedValue([DEFAULT_CATALOG.find(row => row.id === 'inflacion')!]);
        const urls = (await sitemap()).map(entry => entry.url);
        expect(urls[0]).toBe(SITE_URL);
        expect(urls.slice(1).sort()).toEqual(DEFAULT_CATALOG.filter(row => row.has_details).map(row => `${SITE_URL}/indicador/${row.id}`).sort());
    });

    it('falls back to the default catalog when the stored catalog is empty', async () => {
        catalogDb.getIndicatorsCatalog.mockResolvedValue([]);
        const urls = (await sitemap()).map(entry => entry.url);
        expect(urls[0]).toBe(SITE_URL);
        expect(urls.slice(1).sort()).toEqual(DEFAULT_CATALOG.map(row => `${SITE_URL}/indicador/${row.id}`).sort());
    });

    it('falls back to the default catalog when the database is unreachable', async () => {
        catalogDb.getIndicatorsCatalog.mockRejectedValue(new Error('fetch failed'));
        const urls = (await sitemap()).map(entry => entry.url);
        expect(urls.slice(1).sort()).toEqual(DEFAULT_CATALOG.map(row => `${SITE_URL}/indicador/${row.id}`).sort());
    });
});

describe('canonical and admin robots metadata', () => {
    it('canonicalizes the home and sets the production metadata base', () => {
        expect(homeMetadata.alternates?.canonical).toBe('/');
        expect(String(rootMetadata.metadataBase)).toBe(`${SITE_URL}/`);
    });

    it('canonicalizes indicator pages to the clean path, ignoring query params', async () => {
        indicators.getStoredIndicator.mockResolvedValue(inflacion);
        expect((await generateMetadata(params('inflacion'))).alternates?.canonical).toBe('/indicador/inflacion');
    });

    it('marks /admin as noindex, nofollow', () => {
        expect(adminMetadata.robots).toEqual({ index: false, follow: false });
    });
});

describe('home metadata', () => {
    it('names the brand and the Argentine economy keywords in title and description', () => {
        const title = rootMetadata.title as { default: string };
        expect(title.default).toContain('Monitorcillo');
        expect(title.default).toMatch(/econom[ií]a argentina/i);
        for (const keyword of [/inflaci[oó]n/i, /IPC/, /d[oó]lar/i, /BCRA/, /reservas/i, /PBI/]) {
            expect(rootMetadata.description).toMatch(keyword);
        }
    });

    it('declares Open Graph website, es_AR and site name while keeping the shared image', () => {
        expect(rootMetadata.openGraph).toMatchObject({ type: 'website', locale: 'es_AR', siteName: 'Monitorcillo', images: ['/og.png?v=2'] });
        expect(rootMetadata.twitter).toMatchObject({ card: 'summary_large_image', images: ['/og.png?v=2'] });
    });
});

describe('rutas nacionales description', () => {
    it('describes the concessioned km shown on the map instead of the empty catalog placeholder', async () => {
        indicators.getStoredIndicator.mockResolvedValue(rutas);
        rutasDb.getRutasTramos.mockResolvedValue([tramo('a', ['9'], 'concesionado'), tramo('b', ['12'], 'en-licitacion')]);
        rutasDb.getRutasLargos.mockResolvedValue([]);
        const metadata = await generateMetadata(params('rutas-nacionales'));
        expect(metadata.description).toMatch(/^1\.975 km concesionados · DNV$/);
    });

    it('keeps the catalog text when no tramos are loaded', async () => {
        indicators.getStoredIndicator.mockResolvedValue(rutas);
        rutasDb.getRutasTramos.mockResolvedValue([]);
        rutasDb.getRutasLargos.mockResolvedValue([]);
        expect((await generateMetadata(params('rutas-nacionales'))).description).toBe('Sin tramos cargados · DNV');
    });

    it('keeps the dato · fuente description for other indicators', async () => {
        indicators.getStoredIndicator.mockResolvedValue(inflacion);
        expect((await generateMetadata(params('inflacion'))).description).toBe('1,5% · INDEC');
    });
});

describe('JSON-LD', () => {
    it('describes the site as a WebSite', () => {
        expect(websiteJsonLd()).toMatchObject({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Monitorcillo', url: SITE_URL });
    });

    it('describes each indicator as a Dataset with its source', () => {
        expect(indicatorDatasetJsonLd(inflacion, '1,5% · INDEC')).toMatchObject({
            '@context': 'https://schema.org',
            '@type': 'Dataset',
            name: 'Inflación (IPC)',
            description: '1,5% · INDEC',
            url: `${SITE_URL}/indicador/inflacion`,
            creator: { '@type': 'Organization', name: 'INDEC', url: 'https://www.indec.gob.ar/' },
            publisher: { '@type': 'Organization', name: 'Monitorcillo', url: SITE_URL },
        });
    });

    it('escapes < so the JSON cannot close the script tag', () => {
        const json = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
        expect(json).not.toContain('<');
        expect(JSON.parse(json).name).toBe('</script><script>alert(1)</script>');
    });
});
