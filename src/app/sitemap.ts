import type { MetadataRoute } from 'next';
import { catalogBaseFromRows } from '@/lib/catalog-service';
import { getIndicatorsCatalog } from '@/lib/db';
import { indicatorPath } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

export const revalidate = 21600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    // A database outage must not fail the build or the sitemap: use the default catalog instead.
    const stored = await getIndicatorsCatalog().catch(() => []);
    // Same base as the home catalog: an empty or partial stored catalog is completed with the default indicators.
    const indicators = catalogBaseFromRows(stored);
    return [
        { url: SITE_URL },
        ...indicators.filter(indicator => indicator.has_details).map(indicator => ({ url: `${SITE_URL}${indicatorPath(indicator.id)}` })),
    ];
}
