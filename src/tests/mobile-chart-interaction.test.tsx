import { cloneElement, createRef } from 'react';
import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CompositeChartCard from '../components/indicators/CompositeChartCard';
import { desktopExportLayout } from '../components/chart/export-layout';

const recharts = vi.hoisted(() => ({ barProps: null as Record<string, unknown> | null, chartProps: null as Record<string, unknown> | null, xAxisProps: null as Record<string, unknown> | null }));

vi.mock('recharts', () => ({
    Area: () => null,
    Bar: (props: Record<string, unknown>) => {
        recharts.barProps = props;
        return null;
    },
    CartesianGrid: () => null,
    ComposedChart: (props: Record<string, unknown>) => {
        recharts.chartProps = props;
        const hover = props.onMouseMove as ((state: unknown) => void) | undefined;
        return <div data-testid="chart-surface" onClick={props.onClick as () => void} onMouseMove={() => hover?.({ activeTooltipIndex: 1, activeCoordinate: { x: 160, y: 100 } })}>{props.children as ReactNode}</div>;
    },
    Customized: () => null,
    Line: () => null,
    Rectangle: () => null,
    ReferenceDot: () => null,
    ReferenceLine: () => null,
    Tooltip: () => null,
    XAxis: (props: Record<string, unknown>) => {
        recharts.xAxisProps = props;
        return null;
    },
    YAxis: () => null,
}));

/** Text of the on-screen hover tooltip, or null when no crosshair is active. */
const hoverTip = () => document.querySelector('[data-crosshair-tip]')?.textContent ?? null;

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});
const holdTouch = () => act(() => { vi.advanceTimersByTime(500); });

describe('mobile chart interaction', () => {
    it('keeps selected ticks separated within the plot after axes and edge padding', () => {
        const rows = Array.from({ length: 122 }, (_, index) => ({
            fecha: `P ${String(index).padStart(4, '0')}`,
            iso_fecha: new Date(Date.UTC(2016, index, 1)).toISOString().slice(0, 10),
            value: index,
        }));
        const chart = <CompositeChartCard
            title="Indicador" chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()} chartContainerRef={createRef<HTMLDivElement>()}
            chartSize={{ width: 640, height: 360 }} visibleData={rows} sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' }]}
            methodology={[]} valueFormat="currency" yAxisDecimals={1} leftAxisDomain={[0, 121]}
            secondaryYAxis={{ format: 'percent' }}
            xAxisKey="iso_fecha" labelByXAxisValue={new Map(rows.map(row => [row.iso_fecha, row.fecha]))}
            highlightedAreas={new Set()} selectedMonth={null} selectByMonth={false}
            showTooltipTotal={false} referenceLines={[]} rangePreview={null} committedRange={[0, 120]}
            crosshair={null} isMobile={false} isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined} onToggleHighlight={() => undefined}
            onCrosshairClick={() => undefined} onCrosshairUnlock={() => undefined}
        />;
        const { rerender } = render(chart);

        const ticks = recharts.xAxisProps?.ticks as string[];
        const padding = (recharts.xAxisProps?.padding ?? { left: 0, right: 0 }) as { left: number; right: number };
        const margin = recharts.chartProps?.margin as { left: number; right: number };
        const plotWidth = 640 - margin.left - margin.right - 90 - 60 - padding.left - padding.right;
        const indices = ticks.map(tick => rows.findIndex(row => row.iso_fecha === tick));

        expect(ticks.length).toBeGreaterThan(1);
        for (let index = 1; index < indices.length; index++) {
            const distance = (indices[index] - indices[index - 1]) * plotWidth / (rows.length - 1);
            expect(distance).toBeGreaterThanOrEqual(18);
        }

        rerender(cloneElement(chart, { xAxisKey: 'fecha' }));
        expect(recharts.xAxisProps?.ticks).toBeInstanceOf(Array);
        const labelTicks = recharts.xAxisProps?.ticks as string[];
        expect(labelTicks.length).toBeLessThanOrEqual(Math.floor(plotWidth / 18) + 1);
        const labelIndices = labelTicks.map(tick => rows.findIndex(row => row.fecha === tick));
        for (let index = 1; index < labelIndices.length; index++) {
            expect((labelIndices[index] - labelIndices[index - 1]) * plotWidth / (rows.length - 1)).toBeGreaterThanOrEqual(18);
        }

        rerender(cloneElement(chart, { chartSize: { width: 1336, height: 360 } }));
        const wideTicks = recharts.xAxisProps?.ticks as string[];
        expect(wideTicks.length).toBeGreaterThanOrEqual(20);
        expect(wideTicks[0]).toBe(rows[0].iso_fecha);
        expect(wideTicks.at(-1)).toBe(rows.at(-1)?.iso_fecha);
        const wideIndices = wideTicks.map(tick => rows.findIndex(row => row.iso_fecha === tick));
        const widePlotWidth = plotWidth + 1336 - 640;
        for (let index = 1; index < wideIndices.length; index++) {
            expect((wideIndices[index] - wideIndices[index - 1]) * widePlotWidth / (rows.length - 1)).toBeGreaterThanOrEqual(18);
        }
        const firstDistance = (wideIndices[1] - wideIndices[0]) * widePlotWidth / (rows.length - 1);
        const lastDistance = (wideIndices.at(-1)! - wideIndices.at(-2)!) * widePlotWidth / (rows.length - 1);
        expect(firstDistance).toBeGreaterThanOrEqual(18);
        expect(lastDistance).toBeGreaterThanOrEqual(18);

        const fewRows = rows.slice(0, 4).map(row => ({ ...row, other: row.value + 1 }));
        rerender(cloneElement(chart, {
            secondaryYAxis: undefined,
            visibleData: fewRows,
            sortedData: fewRows,
            areas: [
                { key: 'value', name: 'Valor', color: '#C9A44C', type: 'bar', maxBarSize: 200 },
                { key: 'other', name: 'Otro', color: '#7FA7C4', type: 'bar', maxBarSize: 200 },
            ],
        }));
        const barMargin = recharts.chartProps?.margin as { right: number };
        expect((recharts.chartProps?.barSize as number) * 2).toBeLessThanOrEqual(barMargin.right * 2);
        expect(recharts.chartProps?.barGap).toBe(0);
    });

    it('draws every x axis label vertically, endpoints included', () => {
        const rows = Array.from({ length: 50 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-${String(index + 1).padStart(2, '0')}-01`, value: index }));
        render(<CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={createRef<HTMLDivElement>()}
            chartSize={{ width: 1000, height: 360 }}
            visibleData={rows}
            sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'bar' }]}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map([['2026-01-01', 'ENE 26']])}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[0, 49]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            onCrosshairClick={() => undefined}
            onCrosshairUnlock={() => undefined}
        />);

        type TickProps = { index: number; visibleTicksCount: number; x: number; y: number; payload: { value: string }; tickFormatter?: (value: unknown, index: number) => string };
        type TickElement = { props: { textAnchor: string; dominantBaseline: string; transform: string; children: string } };
        const axisProps = recharts.xAxisProps as Record<string, unknown> & { tickFormatter: (value: unknown, index: number) => string };
        const tick = axisProps.tick as (props: TickProps) => TickElement;
        const tickCount = (axisProps.ticks as string[]).length;
        const renderTick = (index: number, value: string) => tick({ index, visibleTicksCount: tickCount, x: 40 + index * 20, y: 300, payload: { value }, tickFormatter: axisProps.tickFormatter });

        expect(tickCount).toBeGreaterThan(2);
        expect(axisProps.scale).toBe('point');
        for (const index of [0, Math.floor(tickCount / 2), tickCount - 1]) {
            const { props } = renderTick(index, '2026-01-01');
            expect(props.textAnchor).toBe('end');
            expect(props.dominantBaseline).toBe('central');
            expect(props.transform).toBe(`rotate(-90, ${40 + index * 20}, 300)`);
        }
        expect(renderTick(0, '2026-01-01').props.children).toBe('ENE 26');
        expect(renderTick(0, '2026-02-01').props.children).toBe('2026-02-01');
        expect(tickCount).toBeLessThanOrEqual(rows.length);
    });

    it('selects sparse ticks before rendering rather than letting the axis prune them', () => {
        const rows = Array.from({ length: 200 }, (_, index) => ({ fecha: `Mes ${index}`, iso_fecha: `2020-${String((index % 12) + 1).padStart(2, '0')}-01`, value: index }));
        render(<CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={createRef<HTMLDivElement>()}
            chartSize={{ width: 320, height: 360 }}
            visibleData={rows}
            sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'bar' }]}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map()}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[0, 199]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            onCrosshairClick={() => undefined}
            onCrosshairUnlock={() => undefined}
        />);

        expect(recharts.xAxisProps?.interval).toBe(0);
        expect((recharts.xAxisProps?.ticks as string[]).length).toBeLessThan(rows.length);
    });

    it('fits the whole series in the mobile viewport without a pan slider', async () => {
        const rows = Array.from({ length: 50 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-${String(index + 1).padStart(2, '0')}-01`, value: index }));
        const chartContainerRef = createRef<HTMLDivElement>();
        render(<CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef}
            chartSize={{ width: 320, height: 360 }}
            visibleData={rows}
            sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'bar' }]}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map()}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[0, 49]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            onCrosshairClick={() => undefined}
            onCrosshairUnlock={() => undefined}
        />);

        const viewport = screen.getByTestId('chart-scroll-viewport');
        Object.defineProperties(viewport, {
            clientWidth: { value: 320, configurable: true },
            scrollWidth: { value: 800, configurable: true },
            scrollLeft: { value: 0, writable: true, configurable: true },
        });
        fireEvent(window, new Event('resize'));

        expect(screen.queryByTestId('chart-pan-slider')).toBeNull();
        expect(chartContainerRef.current?.style.minWidth).toBe('');
        expect(chartContainerRef.current?.style.touchAction).toBe('pan-x pan-y');
        expect(recharts.chartProps).not.toHaveProperty('onTouchStart');
        expect(recharts.chartProps).not.toHaveProperty('onTouchMove');
        expect(recharts.chartProps).not.toHaveProperty('onTouchEnd');
        expect(recharts.barProps?.isAnimationActive).toBe(true);
    });

    it('draws dense bar histories without animating every bar', () => {
        const rows = Array.from({ length: 501 }, (_, index) => ({ fecha: `Mes ${index}`, iso_fecha: String(index), value: index }));
        render(<CompositeChartCard
            title="Indicador" chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()} chartContainerRef={createRef<HTMLDivElement>()}
            chartSize={{ width: 320, height: 360 }} visibleData={rows} sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'bar' }]}
            methodology={[]} valueFormat="percent" yAxisDecimals={1} leftAxisDomain={[0, 501]}
            xAxisKey="iso_fecha" labelByXAxisValue={new Map()} highlightedAreas={new Set()}
            selectedMonth={null} selectByMonth={false} showTooltipTotal={false} referenceLines={[]}
            rangePreview={null} committedRange={[0, 500]} crosshair={null}
            isMobile isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined} onToggleHighlight={() => undefined}
            onCrosshairClick={() => undefined} onCrosshairUnlock={() => undefined}
        />);

        expect(recharts.barProps?.isAnimationActive).toBe(false);
    });

    it('places the range selector next to the download button above the chart', () => {
        const rows = Array.from({ length: 6 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-0${index + 1}-01`, value: index }));
        const chartContainerRef = createRef<HTMLDivElement>();
        render(<CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef}
            chartSize={{ width: 320, height: 360 }}
            visibleData={rows}
            sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' }]}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map()}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[0, 5]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            rangeSelectControl={<button type="button">Acotar rango</button>}
            onCrosshairClick={() => undefined}
            onCrosshairUnlock={() => undefined}
        />);

        const axis = screen.getByTestId('chart-scroll-viewport');
        const control = screen.getByRole('button', { name: 'Acotar rango' });
        const save = screen.getByTitle('Descargar gráfico');

        expect(control.parentElement).toBe(save.parentElement);
        expect(axis.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    });

    it('places the guide on the picked month when the chart shows only a slice', () => {
        const rows = Array.from({ length: 10 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-${String((index % 12) + 1).padStart(2, '0')}-01`, value: index }));
        const chartContainerRef = createRef<HTMLDivElement>();
        render(<CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef}
            chartSize={{ width: 320, height: 360 }}
            visibleData={rows.slice(3, 8)}
            sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' }]}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map()}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[3, 7]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            rangeSelection={{ selection: { phase: 'end', index: 5, startIndex: 3, endIndex: 7 }, maxIndex: 9, onSelectionChange: () => undefined, onCommit: () => undefined, onCancel: () => undefined }}
            onCrosshairClick={() => undefined}
            onCrosshairUnlock={() => undefined}
        />);

        expect(screen.getByTestId('range-picker-date').textContent).toBe('MES 5');
        expect(screen.getByTestId('range-picker-guide').style.left).toBe('160px');
    });

    it('anchors the range picker guide to the chart plot area on both viewports', () => {
        const rows = Array.from({ length: 5 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-0${index + 1}-01`, value: index }));
        const chartContainerRef = createRef<HTMLDivElement>();
        const selection = { phase: 'end' as const, index: 2, startIndex: 1, endIndex: 4 };
        const card = (isMobile: boolean) => <CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef}
            chartSize={{ width: 320, height: 360 }}
            visibleData={rows}
            sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' }]}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map()}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[0, 4]}
            crosshair={null}
            isMobile={isMobile}
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            rangeSelection={{ selection, maxIndex: 4, onSelectionChange: () => undefined, onCommit: () => undefined, onCancel: () => undefined }}
            onCrosshairClick={() => undefined}
            onCrosshairUnlock={() => undefined}
        />;

        const { rerender } = render(card(true));
        const mobileGuide = screen.getByTestId('range-picker-guide').style.left;
        rerender(card(false));
        const desktopGuide = screen.getByTestId('range-picker-guide').style.left;

        expect(mobileGuide).toBe('160px');
        expect(desktopGuide).toBe('186px');
    });

    it('scrubs the tooltip with a relative drag once a long press activates it, without resizing the chart', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const rows = Array.from({ length: 3 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-0${index + 1}-01`, value: index }));
        const chartContainerRef = createRef<HTMLDivElement>();
        const onCrosshairClick = vi.fn();
        render(<CompositeChartCard
            title="Indicador" chartTitle="Gráfico" captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef} chartSize={{ width: 320, height: 360 }}
            visibleData={rows} sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' }]}
            methodology={[]} valueFormat="percent" yAxisDecimals={1} leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha" labelByXAxisValue={new Map()} highlightedAreas={new Set()}
            selectedMonth={null} selectByMonth={false} showTooltipTotal={false}
            referenceLines={[]} rangePreview={null} committedRange={[0, 2]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined} onToggleHighlight={() => undefined}
            onCrosshairClick={onCrosshairClick} onCrosshairUnlock={() => undefined}
        />);

        const chart = chartContainerRef.current!;
        chart.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 320, bottom: 360, width: 320, height: 360, toJSON: () => ({}) });
        const initialWidth = chart.style.minWidth;
        fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 100, isPrimary: true });
        holdTouch();
        fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 100, isPrimary: true });
        expect(hoverTip()).toContain('MES 0');
        fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 330, isPrimary: true });
        fireEvent.pointerMove(chart, { pointerId: 1, pointerType: 'touch', clientX: 280, clientY: 330, isPrimary: true });

        expect(hoverTip()).toContain('MES 2');
        fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'touch', clientX: 280, clientY: 330, isPrimary: true });
        expect(chart.style.minWidth).toBe(initialWidth);
        expect(onCrosshairClick).not.toHaveBeenCalled();
        expect(screen.queryByTestId('chart-axis-zoom-feedback')).toBeNull();
    });

    it('keeps tracking the finger when the parent re-renders mid-gesture', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const rows = Array.from({ length: 3 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-0${index + 1}-01`, value: index }));
        const areas = [{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' as const }];
        const chartContainerRef = createRef<HTMLDivElement>();
        const chart = (visible: typeof rows) => <CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef}
            chartSize={{ width: 320, height: 360 }}
            visibleData={visible}
            sortedData={visible}
            areas={areas}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map()}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[0, 2]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            onCrosshairClick={() => undefined}
            onCrosshairUnlock={() => undefined}
        />;

        const { rerender } = render(chart(rows));
        const element = chartContainerRef.current!;
        element.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 320, bottom: 360, width: 320, height: 360, toJSON: () => ({}) });

        fireEvent.pointerDown(element, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 100, isPrimary: true });
        holdTouch();
        fireEvent.pointerUp(element, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 100, isPrimary: true });
        fireEvent.pointerDown(element, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 100, isPrimary: true });
        rerender(chart([...rows]));
        fireEvent.pointerMove(element, { pointerId: 1, pointerType: 'touch', clientX: 280, clientY: 100, isPrimary: true });

        expect(hoverTip()).toContain('MES 2');
    });

    it('leaves an inactive chart to the page when the thumb slides over it', () => {
        const rows = Array.from({ length: 3 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-0${index + 1}-01`, value: index }));
        const chartContainerRef = createRef<HTMLDivElement>();
        const onCrosshairClick = vi.fn();
        render(<CompositeChartCard
            title="Indicador"
            chartTitle="Gráfico"
            captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef}
            chartSize={{ width: 320, height: 360 }}
            visibleData={rows}
            sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' }]}
            methodology={[]}
            valueFormat="percent"
            yAxisDecimals={1}
            leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha"
            labelByXAxisValue={new Map()}
            highlightedAreas={new Set()}
            selectedMonth={null}
            selectByMonth={false}
            showTooltipTotal={false}
            referenceLines={[]}
            rangePreview={null}
            committedRange={[0, 2]}
            crosshair={null}
            isMobile
            isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined}
            onToggleHighlight={() => undefined}
            onCrosshairClick={onCrosshairClick}
            onCrosshairUnlock={() => undefined}
        />);

        const chart = chartContainerRef.current!;
        chart.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 320, bottom: 360, width: 320, height: 360, toJSON: () => ({}) });
        fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 100, isPrimary: true });
        fireEvent.pointerMove(chart, { pointerId: 1, pointerType: 'touch', clientX: 220, clientY: 120, isPrimary: true });
        fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'touch', clientX: 220, clientY: 120, isPrimary: true });

        expect(hoverTip()).toBeNull();
        expect(chart.style.touchAction).toBe('pan-x pan-y');
        expect(onCrosshairClick).not.toHaveBeenCalled();

        fireEvent.click(chart.querySelector('[data-testid="chart-surface"]') ?? chart);
        expect(onCrosshairClick).not.toHaveBeenCalled();
    });

    const renderTouchChart = (overrides: Partial<Parameters<typeof CompositeChartCard>[0]> = {}) => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const rows = Array.from({ length: 3 }, (_, index) => ({ fecha: `MES ${index}`, iso_fecha: `2026-0${index + 1}-01`, value: index }));
        const chartContainerRef = createRef<HTMLDivElement>();
        const onCrosshairClick = vi.fn();
        const onCrosshairUnlock = vi.fn();
        const { container } = render(<CompositeChartCard
            title="Indicador" chartTitle="Gráfico" captureRef={createRef<HTMLDivElement>()}
            chartContainerRef={chartContainerRef} chartSize={{ width: 320, height: 360 }}
            visibleData={rows} sortedData={rows}
            areas={[{ key: 'value', name: 'Valor', color: '#C9A44C', type: 'line' }]}
            methodology={[]} valueFormat="percent" yAxisDecimals={1} leftAxisDomain={[0, 20]}
            xAxisKey="iso_fecha" labelByXAxisValue={new Map()} highlightedAreas={new Set()}
            selectedMonth={null} selectByMonth={false} showTooltipTotal={false}
            referenceLines={[]} rangePreview={null} committedRange={[0, 2]}
            crosshair={null} isMobile isCapturing={false}
            onDownloadChart={() => undefined}
            onSelectMonth={() => undefined} onToggleHighlight={() => undefined}
            onCrosshairClick={onCrosshairClick} onCrosshairUnlock={onCrosshairUnlock}
            {...overrides}
        />);
        const chart = chartContainerRef.current!;
        chart.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 320, bottom: 360, width: 320, height: 360, toJSON: () => ({}) });
        const tap = (clientX: number, clientY: number) => {
            fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', clientX, clientY, isPrimary: true });
            fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'touch', clientX, clientY, isPrimary: true });
        };
        const longPress = (clientX: number, clientY: number) => {
            fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', clientX, clientY, isPrimary: true });
            holdTouch();
            fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'touch', clientX, clientY, isPrimary: true });
        };
        return { container, chart, tap, longPress, onCrosshairClick, onCrosshairUnlock };
    };

    it('activates the hover crosshair on a long press anywhere without pinning it; a short tap does nothing', () => {
        const { chart, tap, longPress, onCrosshairClick } = renderTouchChart();
        tap(40, 80);
        holdTouch();
        expect(hoverTip()).toBeNull();
        longPress(160, 355);
        fireEvent.click(chart.querySelector('[data-testid="chart-surface"]') ?? chart);

        expect(hoverTip()).toContain('MES 1');
        expect(onCrosshairClick).not.toHaveBeenCalled();
        expect(chart.style.touchAction).toBe('none');
        expect(chart.style.userSelect).toBe('none');
        expect(fireEvent.contextMenu(chart)).toBe(false);
    });

    it('a simple tap anywhere deactivates the crosshair, on the chart or elsewhere on the page', () => {
        const { chart, tap, longPress, onCrosshairClick, onCrosshairUnlock } = renderTouchChart();
        longPress(40, 80);
        tap(160, 100);
        expect(hoverTip()).toBeNull();
        expect(chart.style.touchAction).toBe('pan-x pan-y');

        longPress(40, 80);
        fireEvent.pointerDown(document.body, { pointerId: 2, pointerType: 'touch', clientX: 5, clientY: 5, isPrimary: true });
        fireEvent.pointerUp(document.body, { pointerId: 2, pointerType: 'touch', clientX: 5, clientY: 5, isPrimary: true });
        expect(hoverTip()).toBeNull();
        expect(onCrosshairUnlock).not.toHaveBeenCalled();
        expect(onCrosshairClick).not.toHaveBeenCalled();
    });

    it('stays off after a deactivating tap even when the browser emits compatibility mouse events', () => {
        const { chart, longPress } = renderTouchChart();
        const surface = chart.querySelector('[data-testid="chart-surface"]')!;
        longPress(40, 80);
        const tapPoint = { clientX: 160, clientY: 100 };
        fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', ...tapPoint, isPrimary: true });
        fireEvent.touchStart(chart);
        fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'touch', ...tapPoint, isPrimary: true });
        fireEvent.touchEnd(chart);
        fireEvent.mouseMove(surface, tapPoint);
        fireEvent.mouseDown(surface, tapPoint);
        fireEvent.mouseUp(surface, tapPoint);
        fireEvent.click(surface, tapPoint);

        expect(hoverTip()).toBeNull();
        expect(chart.style.touchAction).toBe('pan-x pan-y');
    });

    it('still hovers with a real mouse on a mobile-sized chart', () => {
        const { chart } = renderTouchChart();
        fireEvent.pointerMove(chart, { pointerId: 9, pointerType: 'mouse', clientX: 160, clientY: 100 });
        fireEvent.mouseMove(chart.querySelector('[data-testid="chart-surface"]')!);
        expect(hoverTip()).toContain('MES 1');
    });

    it('tapping Guardar keeps the active crosshair and its hover through the whole mobile tap sequence', () => {
        const { chart, longPress } = renderTouchChart();
        longPress(160, 100);
        const save = screen.getByTitle('Descargar gráfico');
        const at = { clientX: 300, clientY: 10 };
        fireEvent.pointerDown(save, { pointerId: 3, pointerType: 'touch', ...at, isPrimary: true });
        fireEvent.touchStart(save);
        fireEvent.pointerUp(save, { pointerId: 3, pointerType: 'touch', ...at, isPrimary: true });
        fireEvent.touchEnd(save);
        fireEvent.mouseMove(save, at);
        fireEvent.mouseDown(save, at);
        fireEvent.mouseUp(save, at);
        fireEvent.click(save, at);

        expect(hoverTip()).toContain('MES 1');
        expect(chart.style.touchAction).toBe('none');
    });

    const exportChart = (crosshair: Parameters<typeof CompositeChartCard>[0]['crosshair']) => renderTouchChart({ isMobile: false, isCapturing: true, forceDesktopLayout: true, chartSize: desktopExportLayout().chartSize, crosshair });

    it('exports a pinned crosshair and its tooltip on its data point at the same relative height, whatever size it was pinned at', () => {
        const { container } = exportChart({ x: 160, y: 100, locked: true, label: 'MES 1', chartHeight: 360 });
        const [vertical, horizontal] = [...container.querySelectorAll('.recharts-crosshair-guide line')];
        const { width, height } = desktopExportLayout().chartSize;
        expect(Number(horizontal.getAttribute('y1'))).toBeCloseTo(100 * height / 360);
        expect(Number(vertical.getAttribute('x1'))).toBeGreaterThan(width * 0.4);
        expect(Number(vertical.getAttribute('x1'))).toBeLessThan(width * 0.6);
        expect(container.querySelector('[data-crosshair-tip]')?.textContent).toContain('MES 1');
    });

    it('exports no crosshair and no tooltip when it is not pinned', () => {
        const { container } = exportChart({ x: 160, y: 100, locked: false, label: 'MES 1', chartHeight: 360, tooltipPosition: { y: 50 } });
        expect(container.querySelector('.recharts-crosshair-guide')).toBeNull();
        expect(container.querySelector('[data-crosshair-tip]')).toBeNull();
    });

    it('auto-scrolls the page while the active crosshair is dragged near the viewport bottom', () => {
        const frames: FrameRequestCallback[] = [];
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => frames.push(callback));
        const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {
            window.scrollY += 16;
        });
        Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
        const { chart, longPress } = renderTouchChart({ chartSize: { width: 320, height: 800 } });
        chart.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 320, bottom: 800, width: 320, height: 800, toJSON: () => ({}) });
        longPress(40, 100);
        fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', clientX: 40, clientY: 100, isPrimary: true });
        fireEvent.pointerMove(chart, { pointerId: 1, pointerType: 'touch', clientX: 40, clientY: window.innerHeight - 1, isPrimary: true });
        for (let frame = 0; frame < 5 && frames.length; frame++) frames.shift()!(0);

        expect(scrollBy).toHaveBeenCalledWith({ top: expect.any(Number) });
        expect((scrollBy.mock.calls[0][0] as ScrollToOptions).top).toBeLessThanOrEqual(16);
        vi.restoreAllMocks();
    });

});
