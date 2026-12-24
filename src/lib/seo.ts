import type { Indicator } from '@/types';
import geometryAsset from './rutas/geometry.json';
import { concessionedKm, paintRoutes, type RutaLargo, type RutaTramo, type RutasGeometry } from './rutas/status';
import { SITE_TITLE, SITE_URL } from './site';

const KM_FORMAT = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

/**
 * The rutas catalog row keeps the placeholder 'Sin tramos cargados', so its description uses the
 * concessioned km the map shows; with no tramos loaded the placeholder stays.
 */
export function rutasDescription(indicator: Indicator, tramos: RutaTramo[], largos: RutaLargo[]): string {
    if (tramos.length === 0) return indicatorDescription(indicator);
    const geometry = geometryAsset as RutasGeometry;
    const painted = paintRoutes(geometry.routes, tramos, 'concesion', largos);
    const stageById = new Map(tramos.map(tramo => [tramo.id, tramo.etapa]));
    return `${KM_FORMAT.format(concessionedKm(painted, stageById))} km concesionados · ${indicator.fuente}`;
}

export function indicatorPath(id: string): string {
    return `/indicador/${encodeURIComponent(id)}`;
}

export function indicatorDescription(indicator: Indicator): string {
    return `${indicator.dato} · ${indicator.fuente}`;
}

export function websiteJsonLd() {
    return {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: SITE_TITLE,
        url: SITE_URL,
        inLanguage: 'es-AR',
    };
}

export function indicatorDatasetJsonLd(indicator: Indicator, description: string) {
    return {
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        name: indicator.indicador,
        description,
        url: `${SITE_URL}${indicatorPath(indicator.id)}`,
        creator: { '@type': 'Organization', name: indicator.fuente, ...(indicator.sourceUrl ? { url: indicator.sourceUrl } : {}) },
        publisher: { '@type': 'Organization', name: SITE_TITLE, url: SITE_URL },
    };
}

/** JSON safe to inline in a <script> tag: '<' becomes \u003c so no '</script>' can appear. */
export function serializeJsonLd(data: unknown): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}
