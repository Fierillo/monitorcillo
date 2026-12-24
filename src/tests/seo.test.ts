import { describe, expect, it, vi } from 'vitest';

const indicators = vi.hoisted(() => ({ getStoredIndicators: vi.fn(), getStoredIndicator: vi.fn() }));

vi.mock('@/lib/indicators', () => indicators);
vi.mock('@/lib/db/client', () => ({ sql: {} }));
vi.mock('next/font/google', () => ({
    Cinzel: () => ({ variable: 'cinzel' }),
    Libre_Baskerville: () => ({ variable: 'baskerville' }),
}));
vi.mock('@vercel/analytics/next', () => ({ Analytics: () => null }));

import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { DEFAULT_CATALOG } from '@/lib/catalog/defaults';
import { SITE_URL } from '@/lib/site';
import type { Indicator } from '@/types';

const inflacion: Indicator = { id: 'inflacion', indicador: 'Inflación (IPC)', referencia: '', dato: '1,5%', fecha: 'NOV 26', fuente: 'INDEC', sourceUrl: 'https://www.indec.gob.ar/', hasDetails: true };
const rutas: Indicator = { id: 'rutas-nacionales', indicador: 'Rutas nacionales', referencia: '', dato: 'Sin tramos cargados', fecha: 'DIC 24', fuente: 'DNV', hasDetails: true };

describe('robots and sitemap', () => {
    it('allows the site, blocks admin and api, and points to the production sitemap', () => {
        expect(SITE_URL).toBe('https://monitorcillo.fierillo.world');
        expect(robots()).toEqual({
            rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/'] },
            sitemap: 'https://monitorcillo.fierillo.world/sitemap.xml',
        });
    });

    it('lists home and every stored indicator with details on the production URL', async () => {
        indicators.getStoredIndicators.mockResolvedValue([inflacion, rutas, { ...inflacion, id: 'sin-detalle', hasDetails: false }]);
        const urls = (await sitemap()).map(entry => entry.url);
        expect(urls).toEqual([SITE_URL, `${SITE_URL}/indicador/inflacion`, `${SITE_URL}/indicador/rutas-nacionales`]);
    });

    it('falls back to the default catalog when the stored catalog is empty', async () => {
        indicators.getStoredIndicators.mockResolvedValue([]);
        const urls = (await sitemap()).map(entry => entry.url);
        expect(urls[0]).toBe(SITE_URL);
        expect(urls.slice(1).sort()).toEqual(DEFAULT_CATALOG.map(row => `${SITE_URL}/indicador/${row.id}`).sort());
    });

    it('falls back to the default catalog when the database is unreachable', async () => {
        indicators.getStoredIndicators.mockRejectedValue(new Error('fetch failed'));
        const urls = (await sitemap()).map(entry => entry.url);
        expect(urls.slice(1).sort()).toEqual(DEFAULT_CATALOG.map(row => `${SITE_URL}/indicador/${row.id}`).sort());
    });
});
