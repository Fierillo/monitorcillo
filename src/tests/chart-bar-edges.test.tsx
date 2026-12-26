import { createRef } from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CompositeChartCard from '../components/indicators/CompositeChartCard';
import type { AreaConfig } from '@/types/chart';

const PIXEL_TOLERANCE = 1;
const stackedBars: AreaConfig[] = [
    { key: 'nation', name: 'Nación', color: '#8B5CF6', type: 'bar', stackId: 'spending' },
    { key: 'provinces', name: 'Provincias', color: '#0284C7', type: 'bar', stackId: 'spending' },
];

afterEach(cleanup);

function monthlyRows(count: number) {
    return Array.from({ length: count }, (_, index) => ({
        fecha: `MES ${index}`,
        iso_fecha: new Date(Date.UTC(2000, index, 1)).toISOString().slice(0, 10),
        nation: index + 1,
        provinces: 2,
        total: index + 3,
    }));
}

function renderChart({ count, areas = stackedBars, width = 1000, isMobile = false, isCapturing = true }: { count: number; areas?: AreaConfig[]; width?: number; isMobile?: boolean; isCapturing?: boolean }) {
    const rows = monthlyRows(count);
    const chartContainerRef = createRef<HTMLDivElement>();
    const chart = (capturing: boolean) => <CompositeChartCard
        title="Indicador" chartTitle="Gráfico"
        captureRef={createRef<HTMLDivElement>()} chartContainerRef={chartContainerRef}
        chartSize={{ width, height: 400 }} visibleData={rows} sortedData={rows}
        areas={areas} methodology={[]} valueFormat="percent" yAxisDecimals={1} leftAxisDomain={[0, count + 5]}
        xAxisKey="iso_fecha" labelByXAxisValue={new Map()} highlightedAreas={new Set()}
        selectedMonth={null} selectByMonth={false} showTooltipTotal={false} referenceLines={[]}
        chartRange={[0, count - 1]} onRangeChange={() => undefined} onRangeReset={() => undefined} crosshair={null}
        isMobile={isMobile} isCapturing={capturing}
        onDownloadChart={() => undefined} onSelectMonth={() => undefined}
        onToggleHighlight={() => undefined} onCrosshairClick={() => undefined} onCrosshairUnlock={() => undefined}
    />;
    const view = render(chart(true));
    if (!isCapturing) view.rerender(chart(false));
    return { ...view, chartContainerRef };
}

function xAxisBounds(container: HTMLElement) {
    const axisLine = container.querySelector('.xAxis .recharts-cartesian-axis-line')!;
    return { left: Number(axisLine.getAttribute('x1')), right: Number(axisLine.getAttribute('x2')) };
}

function barColumns(container: HTMLElement) {
    const columns = new Map<number, { left: number; right: number }>();
    for (const bar of container.querySelectorAll('.recharts-bar-rectangle .recharts-rectangle')) {
        const x = Number(bar.getAttribute('x'));
        const strokeInset = Number(bar.getAttribute('stroke-width')) / 2;
        columns.set(x, { left: x - strokeInset, right: x + Number(bar.getAttribute('width')) + strokeInset });
    }
    return [...columns.values()].sort((first, second) => first.left - second.left);
}

function expectWithinPixel(actual: number, expected: number) {
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
}

describe('bar chart edges', () => {
    it('closes the first and last bars on the x axis borders', () => {
        const { container } = renderChart({ count: 12 });
        const axis = xAxisBounds(container);
        const columns = barColumns(container);

        expect(columns).toHaveLength(12);
        expectWithinPixel(columns[0].left, axis.left);
        expectWithinPixel(columns.at(-1)!.right, axis.right);
    });

    it('keeps dense bars inside the axis without overlapping each other', () => {
        const { container } = renderChart({ count: 400 });
        const axis = xAxisBounds(container);
        const columns = barColumns(container);

        expect(columns).toHaveLength(400);
        expectWithinPixel(columns[0].left, axis.left);
        expectWithinPixel(columns.at(-1)!.right, axis.right);
        columns.slice(1).forEach((column, index) => expect(column.left).toBeGreaterThanOrEqual(columns[index].right));
    });

    it('closes the edge bars on the x axis borders on mobile', () => {
        const { container } = renderChart({ count: 30, width: 390, isMobile: true });
        const axis = xAxisBounds(container);
        const columns = barColumns(container);

        expectWithinPixel(columns[0].left, axis.left);
        expectWithinPixel(columns.at(-1)!.right, axis.right);
    });

    it('starts lines on the x axis border when the chart has no bars', () => {
        const { container } = renderChart({ count: 12, areas: [{ key: 'total', name: 'Total', color: '#C9A44C', type: 'line' }] });
        const axis = xAxisBounds(container);
        const [, firstX] = container.querySelector('.recharts-line-curve')!.getAttribute('d')!.match(/^M\s*([\d.]+)/)!;

        expectWithinPixel(Number(firstX), axis.left);
    });

    it('aims the mobile touch crosshair at the center of the touched bar', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const { container, chartContainerRef } = renderChart({ count: 30, width: 390, isMobile: true, isCapturing: false });
        const lastColumn = barColumns(container).at(-1)!;
        const lastColumnCenter = (lastColumn.left + lastColumn.right) / 2;
        const chart = chartContainerRef.current!;
        chart.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 390, bottom: 400, width: 390, height: 400, toJSON: () => ({}) });

        fireEvent.pointerDown(chart, { pointerId: 1, pointerType: 'touch', clientX: lastColumn.right - 1, clientY: 200, isPrimary: true });
        act(() => { vi.advanceTimersByTime(500); });
        fireEvent.pointerUp(chart, { pointerId: 1, pointerType: 'touch', clientX: lastColumn.right - 1, clientY: 200, isPrimary: true });

        vi.useRealTimers();
        expect(container.querySelector('[data-crosshair-tip]')?.textContent).toContain('MES 29');
        const guide = container.querySelector('.recharts-hover-crosshair-guide line')!;
        await waitFor(() => expect(guide.getAttribute('display')).toBe('block'));
        expectWithinPixel(Number(guide.getAttribute('x1')), lastColumnCenter);
    });
});

describe('open-bottom ghost bar', () => {
    const ghost: AreaConfig = { key: 'gap', name: 'Proyección', color: '#C9A44C', type: 'bar', stackId: 'spending', fill: false, dash: [3, 3], borderColor: '#C9A44C', borderWidth: 1.5, openBottom: true, preliminaryBlink: true };

    function bars(container: HTMLElement) {
        return [...container.querySelectorAll('path.recharts-rectangle')].map(path => ({ path, x: Number(path.getAttribute('x')), width: Number(path.getAttribute('width')) }));
    }

    it('draws only the top and sides, flush with the bar below, and blinks with it', () => {
        const { container } = renderChart({ count: 3, areas: [...stackedBars, ghost] });
        const open = container.querySelectorAll('path[data-open-bottom]');
        expect(open.length).toBeGreaterThan(0);
        const outline = open[0];
        const d = outline.getAttribute('d') ?? '';
        expect(d).not.toMatch(/z/i);
        expect(d.match(/L/g)).toHaveLength(3);
        expect(outline.getAttribute('stroke-dasharray')).toBe('3 3');
        expect(outline.getAttribute('fill')).toBe('none');
        expect(outline.getAttribute('class')).toContain('preliminary-blink');
        const below = bars(container).find(bar => bar.path.getAttribute('fill') === '#0284C7')!;
        const [left, right] = [Number(outline.getAttribute('data-left')), Number(outline.getAttribute('data-right'))];
        // Outer edges of the dotted stroke match the outer edges of the stacked bar below.
        expect(left - 0.75).toBeCloseTo(below.x - 0.25, 6);
        expect(right + 0.75).toBeCloseTo(below.x + below.width + 0.25, 6);
    });

    it('keeps closed rectangles for bars without openBottom', () => {
        const { container } = renderChart({ count: 3 });
        expect(container.querySelector('path[data-open-bottom]')).toBeNull();
        expect(container.querySelector('.preliminary-blink')).toBeNull();
    });
});
