'use client';

import { toPng } from 'html-to-image';
import { MoveHorizontal, RotateCcw } from 'lucide-react';
import { startTransition, useRef, useState, useEffect, useSyncExternalStore } from 'react';
import type { ChartClickState, ChartCrosshairState, ChartReferenceLine, IndicatorCompositeViewProps } from '@/types/chart';
import CompositeChartCard from './indicators/CompositeChartCard';
import IndicatorHeader from './IndicatorHeader';
import LoadingModal from './LoadingModal';
import { resolveChartHoverPoint } from './chart/utils';
import { hideSeries } from './chart/seriesInteraction';
import { useCompositeChartData } from './chart/useCompositeChartData';
import { desktopExportLayout } from './chart/export-layout';
import { useStoredConfig, writeStoredConfig } from '@/lib/chart-config-store';
import { beginRangeSelection } from '@/lib/chart-range-selection';
import type { RangeSelection } from '@/lib/chart-range-selection';
import { UI_COLORS } from '@/lib/theme/colors';

type PersistedChartConfig = {
    selectedViewId?: string;
    highlightedAreasByView?: Record<string, string[]>;
    rangeByView?: Record<string, [number, number]>;
    baseDateByView?: Record<string, string>;
};

function parseChartConfig(raw: string | null): PersistedChartConfig | null {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as unknown;
        return parsed && typeof parsed === 'object' ? parsed as PersistedChartConfig : null;
    } catch {
        return null;
    }
}

function pickViewId(views: IndicatorCompositeViewProps['views'], initialViewId: string | undefined, persistedViewId: string | undefined): string {
    if (views?.some(view => view.id === initialViewId)) return initialViewId!;
    if (persistedViewId && (views?.some(view => view.id === persistedViewId) || (!views?.length && persistedViewId === 'default'))) return persistedViewId;
    return views?.[0]?.id ?? 'default';
}

function restoreBaseDateByView(config: Record<string, string> | undefined, views: IndicatorCompositeViewProps['views']): Record<string, string> {
    if (!config) return {};
    return Object.fromEntries((views?.length ? views : [{ id: 'default', modes: [] }]).flatMap(view => {
        const defaultModeId = view.modes?.[0]?.id ?? 'default';
        const date = config[view.id] ?? config[`${view.id}:${defaultModeId}`];
        return date ? [[view.id, date]] : [];
    }));
}

export function restoreHighlightedAreasByView(config: Record<string, string[]>, views: IndicatorCompositeViewProps['views']): Record<string, Set<string>> {
    if (!views?.length) {
        const keys = config.default ?? config['default:default'];
        return keys ? { default: new Set(keys) } : {};
    }
    return Object.fromEntries(views.flatMap(view => {
        const defaultModeId = view.modes?.[0]?.id ?? 'default';
        const keys = config[view.id] ?? config[`${view.id}:${defaultModeId}`];
        return keys ? [[view.id, new Set(keys)] as const] : [];
    }));
}

function formatBaseDate(date: string): string {
    const [year, month] = date.split('-');
    const labels = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
    return `${labels[Number(month) - 1]}-${year.slice(-2)}`;
}

const EMPTY_REFERENCE_LINES: ChartReferenceLine[] = [];

async function addImagePadding(dataUrl: string, horizontalPadding: number, verticalPadding: number, backgroundColor: string) {
    const image = new Image();
    image.src = dataUrl;
    await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Failed to add margins to chart image.'));
    });

    const canvas = document.createElement('canvas');
    canvas.width = image.width + horizontalPadding * 2;
    canvas.height = image.height + verticalPadding * 2;

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Failed to create chart image canvas.');

    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, horizontalPadding, verticalPadding);

    return canvas.toDataURL('image/png');
}

export default function IndicatorCompositeView({
    title,
    subtitle,
    chartTitle,
    data,
    areas,
    methodology,
    valueFormat = 'billions',
    yAxisDecimals = 0,
    yAxisLabel,
    secondaryYAxis,
    leftYAxisDomain,
    showTooltipTotal = false,
    indicatorId,
    views,
    initialViewId,
    initialModeId,
}: IndicatorCompositeViewProps) {
    const selectByMonth = indicatorId === 'recaudacion';
    const storageKey = `monitorcillo:chart:${indicatorId ?? title}`;
    const isClient = useSyncExternalStore(() => () => {}, () => true, () => false);
    const storedConfig = useStoredConfig(storageKey, parseChartConfig);
    const selectedViewId = pickViewId(views, initialViewId, storedConfig?.selectedViewId);
    const [selectedModeByView, setSelectedModeByView] = useState<Record<string, string>>(initialViewId && initialModeId ? { [initialViewId]: initialModeId } : {});
    const baseDateByView = restoreBaseDateByView(storedConfig?.baseDateByView, views);
    const highlightedAreasByView = storedConfig?.highlightedAreasByView
        ? restoreHighlightedAreasByView(storedConfig.highlightedAreasByView, views)
        : {};
    const selectedView = views?.find(view => view.id === selectedViewId) ?? views?.[0];
    const activeViewId = selectedView?.id ?? selectedViewId;
    const selectedMode = selectedView?.modes?.find(mode => mode.id === selectedModeByView[activeViewId]) ?? selectedView?.modes?.[0];
    const activeChartTitle = selectedMode?.chartTitle ?? selectedView?.chartTitle ?? chartTitle;
    const sourceData = selectedMode?.data ?? selectedView?.data ?? data;
    const activeAreas = selectedMode?.areas ?? selectedView?.areas ?? areas;
    const activeMethodology = selectedMode?.methodology ?? selectedView?.methodology ?? methodology;
    const activeValueFormat = selectedMode?.valueFormat ?? selectedView?.valueFormat ?? valueFormat;
    const activeYAxisDecimals = selectedMode?.yAxisDecimals ?? selectedView?.yAxisDecimals ?? yAxisDecimals;
    const configuredYAxisLabel = selectedMode?.yAxisLabel ?? selectedView?.yAxisLabel ?? yAxisLabel;
    const activeSecondaryYAxis = selectedView?.secondaryYAxis ?? secondaryYAxis;
    const activeLeftYAxisDomain = selectedMode?.leftYAxisDomain ?? selectedView?.leftYAxisDomain ?? leftYAxisDomain;
    const configuredReferenceLines = selectedView?.referenceLines ?? EMPTY_REFERENCE_LINES;
    const activeShowTooltipTotal = selectedMode?.showTooltipTotal ?? selectedView?.showTooltipTotal ?? showTooltipTotal;
    const memoryKey = activeViewId;
    const storedRange = storedConfig?.rangeByView?.[memoryKey]
        ?? storedConfig?.rangeByView?.[`${memoryKey}:${selectedView?.modes?.[0]?.id ?? 'default'}`];
    const { validBaseRows, effectiveBaseDate, validAreaKeys, highlightedAreas, sortedData, xAxisKey, labelByXAxisValue, referenceLines: activeReferenceLines, maxIndex, rangeStart, rangeEnd, visibleData, leftAxisDomain } = useCompositeChartData({
        sourceData,
        activeAreas,
        rebaseable: Boolean(selectedView?.rebaseable),
        baseDate: baseDateByView[memoryKey],
        defaultBaseDate: selectedView?.defaultBaseDate,
        highlightedKeys: highlightedAreasByView[activeViewId],
        storedRange,
        leftYAxisDomain: activeLeftYAxisDomain,
        configuredReferenceLines,
    });
    const activeYAxisLabel = selectedView?.rebaseable && effectiveBaseDate ? `Base 100 = ${formatBaseDate(effectiveBaseDate)}` : configuredYAxisLabel;

    const captureRef = useRef<HTMLDivElement>(null);
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const exportCaptureRef = useRef<HTMLDivElement>(null);
    const exportChartContainerRef = useRef<HTMLDivElement>(null);
    const exportLayout = desktopExportLayout();
    const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
    const [crosshair, setCrosshair] = useState<ChartCrosshairState | null>(null);
    const [exportCrosshair, setExportCrosshair] = useState<ChartCrosshairState | null>(null);
    const [chartSize, setChartSize] = useState({ width: 0, height: 0 });
    const [isCapturing, setIsCapturing] = useState(false);
    const [previewRange, setPreviewRange] = useState<[number, number] | null>(null);
    const [rangeSelection, setRangeSelection] = useState<RangeSelection | null>(null);
    const [isMobile, setIsMobile] = useState(false);
    const [isReturning, setIsReturning] = useState(false);

    const persistChartConfig = (patch: Partial<PersistedChartConfig>) => {
        writeStoredConfig(storageKey, {
            selectedViewId,
            highlightedAreasByView: Object.fromEntries(Object.entries(highlightedAreasByView).map(([viewId, keys]) => [viewId, [...keys]])),
            rangeByView: storedConfig?.rangeByView,
            baseDateByView,
            ...patch,
        });
    };

    const isSelectedMonthVisible = selectedMonth !== null && (selectByMonth
        ? visibleData.some(row => row.iso_fecha?.slice(5, 7) === selectedMonth)
        : visibleData.some(row => (row.iso_fecha || row.fecha) === selectedMonth));
    const activeMonth = isSelectedMonthVisible ? selectedMonth : null;

    useEffect(() => {
        if (!isClient) return;
        const url = new URL(window.location.href);
        if (selectedView?.id) url.searchParams.set('view', selectedView.id);
        if (selectedMode?.id) url.searchParams.set('mode', selectedMode.id);
        else url.searchParams.delete('mode');
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }, [isClient, selectedView?.id, selectedMode?.id]);

    useEffect(() => {
        const element = chartContainerRef.current;
        if (!element) return;

        const updateSize = () => {
            if (!element.isConnected || document.fonts?.status === 'loading') return;
            const rect = element.getBoundingClientRect();
            const width = Math.max(0, Math.floor(rect.width));
            const height = Math.max(0, Math.floor(rect.height));
            setChartSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
        };

        const frame = requestAnimationFrame(updateSize);
        document.fonts?.ready.then(updateSize);
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateSize);
        observer?.observe(element);
        if (!observer) window.addEventListener('resize', updateSize);

        return () => {
            cancelAnimationFrame(frame);
            observer?.disconnect();
            if (!observer) window.removeEventListener('resize', updateSize);
        };
    }, [isMobile]);

    useEffect(() => {
        const checkMobile = () => setIsMobile(window.innerWidth < 768);
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    const viewSelector = (views && views.length > 1) || selectedView?.rebaseable || selectedView?.modeSelector === 'select' ? (
        <div className="no-capture flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {views && views.length > 1 ? <div className="flex gap-1">
                {views.map(view => {
                    const isActive = view.id === (selectedView?.id ?? selectedViewId);
                    return <button key={view.id} type="button" onClick={() => persistChartConfig({ selectedViewId: view.id })} className={`border px-2 py-1 text-[10px] sm:text-xs font-bold uppercase transition-colors ${isActive ? 'border-imperial-gold bg-imperial-gold text-imperial-blue' : 'border-imperial-gold text-imperial-gold hover:bg-imperial-gold hover:text-imperial-blue'}`}>{view.label}</button>;
                })}
            </div> : null}
            {selectedView?.rebaseable && effectiveBaseDate ? (
                <label className="flex items-center gap-2 text-[10px] font-bold uppercase text-imperial-gold sm:text-xs">
                    Base
                    <select
                        aria-label="Mes base del índice"
                        value={effectiveBaseDate}
                        onChange={event => startTransition(() => persistChartConfig({ baseDateByView: { ...baseDateByView, [memoryKey]: event.target.value } }))}
                        className="border border-imperial-gold bg-imperial-blue px-2 py-1 text-imperial-gold outline-none"
                    >
                        {validBaseRows.map(row => <option key={String(row.iso_fecha)} value={String(row.iso_fecha)}>{row.fecha}</option>)}
                    </select>
                </label>
            ) : null}
            {selectedView?.modeSelector === 'select' && selectedMode ? (
                <label className="flex items-center gap-2 text-[10px] font-bold uppercase text-imperial-gold sm:text-xs">
                    Desagregación
                    <select
                        aria-label="Desagregación de morosidad"
                        value={selectedMode.id}
                        onChange={event => startTransition(() => setSelectedModeByView(previous => ({ ...previous, [activeViewId]: event.target.value })))}
                        className="max-w-[15rem] border border-imperial-gold bg-imperial-blue px-2 py-1 text-imperial-gold outline-none sm:max-w-none"
                    >
                        {selectedView.modes?.map(mode => <option key={mode.id} value={mode.id}>{mode.label}</option>)}
                    </select>
                </label>
            ) : null}
        </div>
    ) : null;

    const axisModeSelector = selectedView?.modeSelector !== 'select' && selectedView?.modes && selectedView.modes.length > 1 && selectedMode ? (
        <div role="group" aria-label="Unidad del eje Y" className="no-capture flex tracking-normal">
            {selectedView.modes.map(mode => (
                <button
                    key={mode.id}
                    type="button"
                    aria-pressed={mode.id === selectedMode.id}
                    onClick={() => startTransition(() => setSelectedModeByView(previous => ({ ...previous, [activeViewId]: mode.id })))}
                    className={`border border-imperial-gold px-2 py-0.5 text-[9px] font-bold uppercase transition-colors ${mode.id === selectedMode.id ? 'bg-imperial-gold text-imperial-blue' : 'text-imperial-gold hover:bg-imperial-gold hover:text-imperial-blue'}`}
                >
                    {mode.label}
                </button>
            ))}
        </div>
    ) : null;

    const handleToggleHighlight = (key: string) => {
        const next = new Set([...(highlightedAreasByView[activeViewId] ?? [])].filter(activeKey => validAreaKeys.has(activeKey)));
        if (next.has(key)) next.delete(key);
        else next.add(key);
        persistChartConfig({
            highlightedAreasByView: {
                ...Object.fromEntries(Object.entries(highlightedAreasByView).map(([viewId, keys]) => [viewId, [...keys]])),
                [activeViewId]: [...next],
            },
        });
    };

    const handleHideSeries = (key: string) => {
        const current = new Set([...(highlightedAreasByView[activeViewId] ?? [])].filter(activeKey => validAreaKeys.has(activeKey)));
        const next = hideSeries(current, key, [...validAreaKeys]);
        if (next === current) return;
        persistChartConfig({
            highlightedAreasByView: {
                ...Object.fromEntries(Object.entries(highlightedAreasByView).map(([viewId, keys]) => [viewId, [...keys]])),
                [activeViewId]: [...next],
            },
        });
    };

    const crosshairFromChartState = (state: ChartClickState | null, locked: boolean): ChartCrosshairState | null => {
        const hoverPoint = resolveChartHoverPoint(state, visibleData);
        if (!hoverPoint) return null;
        return { x: hoverPoint.x, y: hoverPoint.y, locked, label: hoverPoint.label };
    };

    const handleCrosshairClick = (state: ChartClickState | null) => {
        const pinned = crosshairFromChartState(state, true);
        setCrosshair(pinned && { ...pinned, chartHeight: chartSize.height });
    };

    const handleCrosshairUnlock = () => {
        setCrosshair(null);
    };

    const handleRangeCommit = (range: [number, number]) => {
        setRangeSelection(null);
        setPreviewRange(null);
        startTransition(() => persistChartConfig({
            rangeByView: { ...storedConfig?.rangeByView, [memoryKey]: range },
        }));
    };

    const handleRangeReset = () => {
        setRangeSelection(null);
        setPreviewRange(null);
        const nextRangeByView = { ...storedConfig?.rangeByView };
        delete nextRangeByView[memoryKey];
        startTransition(() => persistChartConfig({ rangeByView: nextRangeByView }));
    };

    const handleDownloadChart = async () => {
        if (isCapturing) return;
        try {
            // Frozen at click time: the export keeps this pinned crosshair (or none) even if the page crosshair changes while the image is made.
            setExportCrosshair(crosshair?.locked ? crosshair : null);
            setIsCapturing(true);
            await new Promise(resolve => setTimeout(resolve, 600));

            const target = exportCaptureRef.current;
            if (!target) return;
            const dataUrl = await toPng(target, {
                backgroundColor: UI_COLORS.imperialNight,
                pixelRatio: 2,
                filter: (node) => {
                    if (node.classList?.contains('no-capture')) return false;
                    if (node.classList?.contains('recharts-tooltip-wrapper')) return false;
                    return true;
                },
            });

            const link = document.createElement('a');
            link.download = `${title.replace(/\s+/g, '_').toLowerCase()}_${new Date().toISOString().split('T')[0]}.png`;
            link.href = await addImagePadding(dataUrl, 32, 24, UI_COLORS.imperialNight);
            link.click();
        } catch (err) {
            console.error('Error al descargar el gráfico:', err);
        } finally {
            setIsCapturing(false);
            setExportCrosshair(null);
        }
    };

    const feedbackContext = { surface: 'chart' as const, path: `/indicador/${indicatorId ?? 'sin-id'}`, metricId: indicatorId, metricTitle: title, chartTitle: activeChartTitle, viewId: selectedView?.id, viewTitle: selectedView?.label, modeId: selectedMode?.id, modeTitle: selectedMode?.label };

    if (!sortedData || sortedData.length === 0) {
        return <div className="text-imperial-gold p-8 text-center font-bold">Cargando datos...</div>;
    }

    const handleReturnClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (isReturning) {
            event.preventDefault();
            return;
        }
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        setIsReturning(true);
    };

    return (
        <>
            <div className="min-h-screen bg-background text-foreground flex flex-col items-center p-2 sm:p-6 lg:p-10" inert={isReturning ? true : undefined} aria-busy={isReturning}>
                <IndicatorHeader title={title} subtitle={subtitle} feedbackContext={feedbackContext} isReturning={isReturning} onReturnClick={handleReturnClick} />

                <CompositeChartCard
                    title={title} subtitle={subtitle} chartTitle={activeChartTitle} captureRef={captureRef} chartContainerRef={chartContainerRef}
                    chartSize={chartSize} visibleData={visibleData} sortedData={sortedData}
                    areas={activeAreas} methodology={activeMethodology} valueFormat={activeValueFormat}
                    yAxisDecimals={activeYAxisDecimals} yAxisLabel={activeYAxisLabel} secondaryYAxis={activeSecondaryYAxis}
                    leftAxisDomain={leftAxisDomain} xAxisKey={xAxisKey} labelByXAxisValue={labelByXAxisValue}
                    highlightedAreas={highlightedAreas} selectedMonth={activeMonth} selectByMonth={selectByMonth}
                    showTooltipTotal={activeShowTooltipTotal}
                    referenceLines={activeReferenceLines}
                    rangePreview={previewRange} committedRange={[rangeStart, rangeEnd]}
                    crosshair={crosshair} onCrosshairClick={handleCrosshairClick} onCrosshairUnlock={handleCrosshairUnlock}
                    isMobile={isMobile} isCapturing={false} onDownloadChart={handleDownloadChart}
                    rangeSelectControl={!isCapturing && sortedData.length > 1 ? (
                        <button
                            type="button"
                            onClick={() => setRangeSelection(beginRangeSelection([rangeStart, rangeEnd]))}
                            aria-label="Acotar rango"
                            title="Acotar rango"
                            aria-pressed={rangeSelection !== null}
                            className="no-capture flex size-9 shrink-0 items-center justify-center border border-imperial-gold/60 text-imperial-gold transition-colors hover:bg-imperial-gold hover:text-imperial-blue aria-pressed:border-imperial-gold aria-pressed:bg-imperial-gold aria-pressed:text-imperial-blue"
                        >
                            <MoveHorizontal size={16} aria-hidden="true" />
                        </button>
                    ) : null}
                    rangeResetControl={!isCapturing && (rangeStart > 0 || rangeEnd < maxIndex) ? (
                        <button
                            type="button"
                            onClick={handleRangeReset}
                            aria-label="Restablecer rango"
                            title="Restablecer rango"
                            className="no-capture flex size-9 shrink-0 items-center justify-center border border-negative/70 text-negative transition-colors hover:bg-negative hover:text-imperial-ivory"
                        >
                            <RotateCcw size={16} aria-hidden="true" />
                        </button>
                    ) : null}
                    rangeSelection={rangeSelection ? {
                        selection: rangeSelection,
                        maxIndex,
                        onSelectionChange: setRangeSelection,
                        onCommit: handleRangeCommit,
                        onCancel: () => setRangeSelection(null),
                    } : null}
                    onSelectMonth={setSelectedMonth} onToggleHighlight={handleToggleHighlight} onHideSeries={handleHideSeries} viewSelector={viewSelector} axisModeSelector={axisModeSelector} axisModeLabel={selectedMode?.label}
                />
                {isCapturing ? (
                    <div className="fixed left-[-10000px] top-0 z-[-1]">
                        <CompositeChartCard
                            title={title} subtitle={subtitle} chartTitle={activeChartTitle} captureRef={exportCaptureRef} chartContainerRef={exportChartContainerRef}
                            chartSize={exportLayout.chartSize} visibleData={visibleData} sortedData={sortedData}
                            areas={activeAreas} methodology={activeMethodology} valueFormat={activeValueFormat}
                            yAxisDecimals={activeYAxisDecimals} yAxisLabel={activeYAxisLabel} secondaryYAxis={activeSecondaryYAxis}
                            leftAxisDomain={leftAxisDomain} xAxisKey={xAxisKey} labelByXAxisValue={labelByXAxisValue}
                            highlightedAreas={highlightedAreas} selectedMonth={activeMonth} selectByMonth={selectByMonth}
                            showTooltipTotal={activeShowTooltipTotal}
                            referenceLines={activeReferenceLines}
                            rangePreview={null} committedRange={[rangeStart, rangeEnd]}
                            crosshair={exportCrosshair} onCrosshairClick={handleCrosshairClick} onCrosshairUnlock={handleCrosshairUnlock}
                            isMobile={false} isCapturing forceDesktopLayout onDownloadChart={handleDownloadChart}
                            onSelectMonth={setSelectedMonth} onToggleHighlight={handleToggleHighlight} onHideSeries={handleHideSeries} axisModeLabel={selectedMode?.label}
                        />
                    </div>
                ) : null}
            </div>
            {isReturning ? <LoadingModal message="Volviendo a la tabla general..." /> : null}
        </>
    );
}
