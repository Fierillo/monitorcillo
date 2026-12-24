import type { Metadata } from 'next';
import { getStoredIndicator } from '@/lib/indicators';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Indicator, IndicatorPageProps } from '@/types';
import IndicatorCompositeView from '@/components/IndicatorCompositeView';
import RutasMap from '@/components/rutas/RutasMap';
import { getRutasLargos, getRutasOfertas, getRutasRed, getRutasTramos } from '@/lib/db/rutas';
import { getIndicatorDetailConfig } from '@/lib/indicator-detail-configs';
import { UI_COLORS } from '@/lib/theme/colors';
import JsonLd from '@/components/JsonLd';
import { indicatorDatasetJsonLd, indicatorDescription, indicatorPath, rutasDescription } from '@/lib/seo';

export const revalidate = 21600;

async function pageDescription(indicator: Indicator): Promise<string> {
    if (indicator.id !== 'rutas-nacionales') return indicatorDescription(indicator);
    const [tramos, largos] = await Promise.all([getRutasTramos(), getRutasLargos()]);
    return rutasDescription(indicator, tramos, largos);
}

export async function generateMetadata({ params }: IndicatorPageProps): Promise<Metadata> {
    const { id } = await params;
    const indicator = await getStoredIndicator(id);
    if (!indicator) return { title: 'Indicador' };

    return {
        title: indicator.indicador,
        description: await pageDescription(indicator),
        alternates: { canonical: indicatorPath(indicator.id) },
    };
}

export default async function IndicatorDetailPage({ params, searchParams }: IndicatorPageProps) {
    const resolvedParams = await params;
    const query = searchParams ? await searchParams : {};
    const indicator = await getStoredIndicator(resolvedParams.id);

    if (!indicator) return notFound();

    const jsonLd = indicator.hasDetails
        ? <JsonLd data={indicatorDatasetJsonLd(indicator, await pageDescription(indicator))} />
        : null;

    if (!indicator.hasDetails) {
        return <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-8 text-center"><h1 className="text-2xl text-imperial-gold mb-4">No hay detalles disponibles para este indicador.</h1><Link href="/" className="text-imperial-cyan font-bold hover:underline">Volver atrás</Link></div>;
    }

    if (indicator.id === 'rutas-nacionales') {
        return <>{jsonLd}<RutasMap tramos={await getRutasTramos()} ofertas={await getRutasOfertas()} red={await getRutasRed()} largos={await getRutasLargos()} title={indicator.indicador} /></>;
    }

    const config = await getIndicatorDetailConfig(indicator);
    if (!config) return <>{jsonLd}<IndicatorCompositeView title={indicator.indicador} subtitle={`Fuente: ${indicator.fuente} | Dato: ${indicator.dato}`} chartTitle={`Evolución de ${indicator.indicador}`} data={[{ fecha: '2024-01', valor: 0 }]} areas={[{ key: 'valor', name: indicator.indicador, color: UI_COLORS.imperialGold, type: 'line' }]} methodology={[{ title: indicator.indicador, description: 'Datos históricos pendientes de integración.' }]} indicatorId={indicator.id} initialViewId={query.view} initialModeId={query.mode} /></>;

    return <>{jsonLd}<IndicatorCompositeView title={indicator.indicador} subtitle={config.subtitle} chartTitle={config.chartTitle} data={config.data} areas={config.areas} methodology={config.methodology} valueFormat={config.valueFormat} yAxisDecimals={config.yAxisDecimals} yAxisLabel={config.yAxisLabel} secondaryYAxis={config.secondaryYAxis} leftYAxisDomain={config.leftYAxisDomain} showTooltipTotal={config.showTooltipTotal} indicatorId={indicator.id} views={config.views} initialViewId={query.view} initialModeId={query.mode} /></>;
}
