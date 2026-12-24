import type { MetadataRoute } from 'next';
import { DEFAULT_CATALOG } from '@/lib/catalog/defaults';
import { getStoredIndicators } from '@/lib/indicators';
import { indicatorPath } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

export const revalidate = 21600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    // A database outage must not fail the build or the sitemap: use the default catalog instead.
    const stored = await getStoredIndicators().catch(() => []);
    // Same fallback as getStoredIndicator: an empty catalog still serves the default indicators.
    const indicators = stored.length > 0 ? stored : DEFAULT_CATALOG.map(row => ({ id: row.id, hasDetails: row.has_details }));
    return [
        { url: SITE_URL },
        ...indicators.filter(indicator => indicator.hasDetails).map(indicator => ({ url: `${SITE_URL}${indicatorPath(indicator.id)}` })),
    ];
}
