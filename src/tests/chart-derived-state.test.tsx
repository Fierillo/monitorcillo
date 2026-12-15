import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IndicatorCompositeView from '../components/IndicatorCompositeView';
import CompositeChartCard from '../components/indicators/CompositeChartCard';
import type { ChartAxisDomain, ChartDataRow, ChartReferenceLine, ChartViewConfig } from '@/types';

type Handed = { visibleData: ChartDataRow[]; sortedData: ChartDataRow[]; labelByXAxisValue: Map<string, string>; highlightedAreas: Set<string>; leftAxisDomain: ChartAxisDomain; referenceLines: ChartReferenceLine[] };
const received = vi.hoisted(() => [] as Array<{ selectedMonth: string | null; committedRange: [number, number]; visibleCount: number; chartTitle: string; rangeSelectControl: unknown; rangeResetControl: unknown; rangeSelection: unknown; chartSize: { width: number; height: number } } & Handed>);

vi.mock('../components/indicators/CompositeChartCard', () => ({
    default: (props: ComponentProps<typeof CompositeChartCard>) => {
        received.push({
            selectedMonth: props.selectedMonth ?? null,
            committedRange: props.committedRange,
            visibleCount: props.visibleData.length,
            chartTitle: props.chartTitle,
            rangeSelectControl: props.rangeSelectControl,
            rangeResetControl: props.rangeResetControl,
            rangeSelection: props.rangeSelection,
            chartSize: props.chartSize,
            visibleData: props.visibleData,
            sortedData: props.sortedData,
            labelByXAxisValue: props.labelByXAxisValue,
            highlightedAreas: props.highlightedAreas,
            leftAxisDomain: props.leftAxisDomain,
            referenceLines: props.referenceLines,
        });
        return (
            <div ref={props.chartContainerRef}>
                {props.viewSelector}
                {props.rangeSelectControl}
                {props.rangeResetControl}
                <button type="button" onClick={() => props.onSelectMonth('2017-02-01')}>Elegir febrero</button>
                <button type="button" onClick={() => props.onToggleHighlight('valor')}>Destacar valor</button>
                <button type="button" onClick={() => props.onToggleHighlight('otro')}>Destacar otro</button>
            </div>
        );
    },
}));

const areas = [{ key: 'valor', name: 'Valor', color: '#fff', type: 'line' as const }];

function monthlyRows(count: number): ChartDataRow[] {
    return Array.from({ length: count }, (_, index) => ({
        fecha: `MES ${index + 1}`,
        iso_fecha: `2017-${String(index + 1).padStart(2, '0')}-01`,
        valor: index,
    }));
}

function view(id: string, label: string, rows: ChartDataRow[]): ChartViewConfig {
    return { id, label, chartTitle: `Vista ${label}`, data: rows, areas, methodology: [] };
}

function renderChart(data: ChartDataRow[], extra: Partial<ComponentProps<typeof IndicatorCompositeView>> = {}) {
    return render(<IndicatorCompositeView title="Test" chartTitle="Test" data={data} areas={areas} methodology={[]} indicatorId="test" valueFormat="index" {...extra} />);
}

describe('chart derived state', () => {
    beforeEach(() => {
        window.localStorage.clear();
        received.length = 0;
    });
    afterEach(cleanup);

    it('waits for the chart font before sizing the chart and selecting ticks', async () => {
        let resolveFonts!: () => void;
        const fonts = { status: 'loading', ready: new Promise<void>(resolve => { resolveFonts = resolve; }) };
        const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts');
        Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
        let frame: FrameRequestCallback = () => undefined;
        vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frame = callback; return 1; });
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 640, height: 360 } as DOMRect);
        try {
            renderChart(monthlyRows(12));
            act(() => frame(0));
            expect(received.at(-1)?.chartSize.width).toBe(0);

            await act(async () => {
                fonts.status = 'loaded';
                resolveFonts();
                await fonts.ready;
            });
            expect(received.at(-1)?.chartSize).toEqual({ width: 640, height: 360 });
        } finally {
            cleanup();
            if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts);
            else Reflect.deleteProperty(document, 'fonts');
            vi.unstubAllGlobals();
            vi.restoreAllMocks();
        }
    });

    it('never hands the chart a month that is no longer in the data', () => {
        const { rerender } = renderChart(monthlyRows(3));
        fireEvent.click(screen.getByRole('button', { name: 'Elegir febrero' }));
        expect(received.at(-1)?.selectedMonth).toBe('2017-02-01');

        received.length = 0;
        rerender(<IndicatorCompositeView title="Test" chartTitle="Test" data={[monthlyRows(3)[0], monthlyRows(3)[2]]} areas={areas} methodology={[]} indicatorId="test" valueFormat="index" />);

        expect(received.map(render => render.selectedMonth)).not.toContain('2017-02-01');
    });

    it('never hands the chart a range that runs past the end of the data', () => {
        const { rerender } = renderChart(monthlyRows(12));
        expect(received.at(-1)?.committedRange).toEqual([0, 11]);

        received.length = 0;
        rerender(<IndicatorCompositeView title="Test" chartTitle="Test" data={monthlyRows(4)} areas={areas} methodology={[]} indicatorId="test" valueFormat="index" />);

        const overflowing = received.filter(render => render.committedRange[1] > 3);
        expect(overflowing).toEqual([]);
    });

    it('keeps showing every row once the data shrinks', () => {
        const { rerender } = renderChart(monthlyRows(12));

        received.length = 0;
        rerender(<IndicatorCompositeView title="Test" chartTitle="Test" data={monthlyRows(4)} areas={areas} methodology={[]} indicatorId="test" valueFormat="index" />);

        expect(received.at(-1)?.visibleCount).toBe(4);
    });

    it('shows the stored view on the first paint', () => {
        window.localStorage.setItem('monitorcillo:chart:test', JSON.stringify({ selectedViewId: 'beta' }));

        renderChart(monthlyRows(4), {
            views: [view('alpha', 'Alpha', monthlyRows(4)), view('beta', 'Beta', monthlyRows(8))],
        });

        expect(received[0]?.chartTitle).toBe('Vista Beta');
    });

    it('keeps the URL view when storage has a different one', () => {
        window.localStorage.setItem('monitorcillo:chart:test', JSON.stringify({ selectedViewId: 'beta' }));

        renderChart(monthlyRows(4), {
            initialViewId: 'alpha',
            views: [view('alpha', 'Alpha', monthlyRows(4)), view('beta', 'Beta', monthlyRows(8))],
        });

        expect(received[0]?.chartTitle).toBe('Vista Alpha');
    });

    it('shows the stored range on the first paint', () => {
        window.localStorage.setItem('monitorcillo:chart:test', JSON.stringify({ rangeByView: { default: [2, 5] } }));

        renderChart(monthlyRows(12));

        expect(received[0]?.committedRange).toEqual([2, 5]);
        expect(received[0]?.visibleCount).toBe(4);
    });

    it('keeps a selected range ending shortly before the newest observation', () => {
        window.localStorage.setItem('monitorcillo:chart:test', JSON.stringify({ rangeByView: { default: [2, 9] } }));
        renderChart(monthlyRows(12));

        expect(received.at(-1)?.committedRange).toEqual([2, 9]);
        expect(received.at(-1)?.visibleCount).toBe(8);
    });

    it('shows every row of a longer view on the first paint after switching', () => {
        renderChart(monthlyRows(4), {
            views: [view('alpha', 'Alpha', monthlyRows(4)), view('beta', 'Beta', monthlyRows(12))],
        });

        received.length = 0;
        fireEvent.click(screen.getByRole('button', { name: 'Beta' }));

        const firstBeta = received.find(paint => paint.chartTitle === 'Vista Beta');
        expect(firstBeta).toMatchObject({ selectedMonth: null, committedRange: [0, 11], visibleCount: 12, chartTitle: 'Vista Beta' });
    });

    it('offers a range selector on mobile and asks for the first endpoint', () => {
        vi.stubGlobal('innerWidth', 375);
        renderChart(monthlyRows(12));

        fireEvent.click(screen.getByRole('button', { name: 'Acotar rango' }));

        expect(received.at(-1)?.rangeSelection).toMatchObject({
            selection: { phase: 'start', index: 0, startIndex: 0, endIndex: 11 },
            maxIndex: 11,
        });
        vi.unstubAllGlobals();
    });

    it('offers no reset while the chart already shows the whole series', () => {
        renderChart(monthlyRows(12));

        expect(received.at(-1)?.rangeResetControl).toBeFalsy();
    });

    it('restores the whole series and drops the reset control when asked', () => {
        window.localStorage.setItem('monitorcillo:chart:test', JSON.stringify({ rangeByView: { default: [2, 9] } }));
        renderChart(monthlyRows(12));
        expect(received.at(-1)?.committedRange).toEqual([2, 9]);

        fireEvent.click(screen.getByRole('button', { name: 'Restablecer rango' }));

        expect(received.at(-1)?.committedRange).toEqual([0, 11]);
        expect(received.at(-1)?.visibleCount).toBe(12);
        expect(received.at(-1)?.rangeResetControl).toBeFalsy();
    });

    it('offers a compact icon button that keeps an accessible name', () => {
        vi.stubGlobal('innerWidth', 375);
        renderChart(monthlyRows(12));

        const control = screen.getByRole('button', { name: 'Acotar rango' });

        expect(control.querySelector('svg')).not.toBeNull();
        expect(control.textContent).toBe('');
        vi.unstubAllGlobals();
    });

    it('offers the range selector outside mobile too', () => {
        vi.stubGlobal('innerWidth', 1280);
        renderChart(monthlyRows(12));

        expect(received.at(-1)?.rangeSelectControl).toBeTruthy();
        vi.unstubAllGlobals();
    });

    it('persists the range picked on the chart and closes the selector', () => {
        vi.stubGlobal('innerWidth', 375);
        renderChart(monthlyRows(12));
        fireEvent.click(screen.getByRole('button', { name: 'Acotar rango' }));

        const picker = received.at(-1)?.rangeSelection as { onCommit: (range: [number, number]) => void } | undefined;
        act(() => picker?.onCommit([3, 8]));

        expect(received.at(-1)?.committedRange).toEqual([3, 8]);
        expect(received.at(-1)?.visibleCount).toBe(6);
        expect(received.at(-1)?.rangeSelection).toBeFalsy();
        vi.unstubAllGlobals();
    });

    describe('derived data identity', () => {
        const sameData = (a: Handed, b: Handed) => a.visibleData === b.visibleData && a.sortedData === b.sortedData
            && a.labelByXAxisValue === b.labelByXAxisValue && a.highlightedAreas === b.highlightedAreas;

        it('hands the chart the same data after a re-render that changes nothing in it', () => {
            renderChart(monthlyRows(12));
            const before = received.at(-1)!;

            fireEvent.click(screen.getByRole('button', { name: 'Elegir febrero' }));

            expect(received.at(-1)).not.toBe(before);
            expect(received.at(-1)?.selectedMonth).toBe('2017-02-01');
            expect(sameData(received.at(-1)!, before)).toBe(true);
        });

        it('hands a rebaseable chart the same data after a re-render that changes nothing in it', () => {
            const rows = monthlyRows(12).map((row, index) => ({ ...row, valor: index + 1 }));
            renderChart(rows, { views: [{ ...view('indice', 'Índice', rows), rebaseable: true, defaultBaseDate: '2017-01-01' }] });
            const before = received.at(-1)!;

            fireEvent.click(screen.getByRole('button', { name: 'Elegir febrero' }));

            expect(received.at(-1)?.selectedMonth).toBe('2017-02-01');
            expect(sameData(received.at(-1)!, before)).toBe(true);
        });

        it('keeps the highlighted selection stable while the legend selection does not change', () => {
            renderChart(monthlyRows(12));
            fireEvent.click(screen.getByRole('button', { name: 'Destacar valor' }));
            const before = received.at(-1)!;
            expect([...before.highlightedAreas]).toEqual(['valor']);

            fireEvent.click(screen.getByRole('button', { name: 'Elegir febrero' }));

            expect(received.at(-1)?.selectedMonth).toBe('2017-02-01');
            expect(sameData(received.at(-1)!, before)).toBe(true);
        });

        it('rebuilds the data when the legend selection changes the cumulative line', () => {
            const rows = monthlyRows(6).map(row => ({ ...row, otro: 10 }));
            const stackAreas = [
                { key: 'valor', name: 'Valor', color: '#fff', type: 'bar' as const, stackId: 'stack' },
                { key: 'otro', name: 'Otro', color: '#0ff', type: 'bar' as const, stackId: 'stack' },
                { key: 'total', name: 'Total', color: '#f00', type: 'line' as const, cumulativeOf: 'stack' },
            ];
            renderChart(rows, { areas: stackAreas });
            expect(received.at(-1)?.sortedData.map(row => row.total)).toEqual([10, 21, 33, 46, 60, 75]);

            fireEvent.click(screen.getByRole('button', { name: 'Destacar valor' }));

            expect(received.at(-1)?.sortedData.map(row => row.total)).toEqual([0, 1, 3, 6, 10, 15]);
        });

        it('slices a new visible range when the stored range changes', () => {
            renderChart(monthlyRows(12));
            const picker = () => received.at(-1)?.rangeSelection as { onCommit: (range: [number, number]) => void } | undefined;
            fireEvent.click(screen.getByRole('button', { name: 'Acotar rango' }));
            act(() => picker()?.onCommit([3, 8]));

            expect(received.at(-1)?.visibleData).toHaveLength(6);
            expect(received.at(-1)?.visibleData[0]).toBe(received.at(-1)?.sortedData[3]);
        });
    });
    describe('axis inputs identity', () => {
        const rebaseRows = () => monthlyRows(12).map((row, index) => ({ ...row, valor: index + 1 }));
        const rebaseView = (): ChartViewConfig => ({ ...view('indice', 'Índice', rebaseRows()), rebaseable: true, defaultBaseDate: '2017-01-01', referenceLines: [{ value: 50 }] });
        const upperBound = () => (received.at(-1)!.leftAxisDomain as [number, number])[1];

        it('hands the chart the same left domain after a re-render that changes nothing in it', () => {
            renderChart(monthlyRows(12));
            const before = received.at(-1)!;

            fireEvent.click(screen.getByRole('button', { name: 'Elegir febrero' }));

            expect(received.at(-1)).not.toBe(before);
            expect(received.at(-1)?.leftAxisDomain).toBe(before.leftAxisDomain);
            expect(received.at(-1)?.referenceLines).toBe(before.referenceLines);
        });

        it('hands a rebaseable chart the same domain and reference lines after a re-render that changes nothing in them', () => {
            renderChart(rebaseRows(), { views: [rebaseView()] });
            const before = received.at(-1)!;

            fireEvent.click(screen.getByRole('button', { name: 'Elegir febrero' }));

            expect(received.at(-1)?.selectedMonth).toBe('2017-02-01');
            expect(received.at(-1)?.leftAxisDomain).toBe(before.leftAxisDomain);
            expect(received.at(-1)?.referenceLines).toBe(before.referenceLines);
        });

        it('recomputes the domain when the visible range changes', () => {
            vi.stubGlobal('innerWidth', 375);
            renderChart(monthlyRows(12));
            const before = received.at(-1)!.leftAxisDomain;
            expect(upperBound()).toBeCloseTo(11.55);

            fireEvent.click(screen.getByRole('button', { name: 'Acotar rango' }));
            act(() => (received.at(-1)?.rangeSelection as { onCommit: (range: [number, number]) => void }).onCommit([3, 8]));

            expect(received.at(-1)?.leftAxisDomain).not.toBe(before);
            expect(upperBound()).toBeCloseTo(8.25);
            vi.unstubAllGlobals();
        });

        it('recomputes the domain to the highlighted series when the legend selection changes', () => {
            const rows = monthlyRows(12).map(row => ({ ...row, otro: 100 }));
            const twoLines = [...areas, { key: 'otro', name: 'Otro', color: '#0ff', type: 'line' as const }];
            renderChart(rows, { areas: twoLines });
            expect(upperBound()).toBeCloseTo(105);

            fireEvent.click(screen.getByRole('button', { name: 'Destacar valor' }));

            expect(upperBound()).toBeCloseTo(11.55);
        });

        it('recomputes the domain when the rebase date changes', () => {
            renderChart(rebaseRows(), { views: [rebaseView()] });
            const before = received.at(-1)!.leftAxisDomain;
            expect(upperBound()).toBeCloseTo(1257.5); // 50 (reference line) to 1200, plus 5%

            fireEvent.change(screen.getByLabelText('Mes base del índice'), { target: { value: '2017-04-01' } });

            expect(received.at(-1)?.leftAxisDomain).not.toBe(before);
            expect(upperBound()).toBeCloseTo(313.75); // 25 to 300, plus 5%
        });

        it('recomputes the reference lines when the view stops or starts being rebased, and keeps them when only the base date moves', () => {
            const plain = { ...view('plano', 'Plano', rebaseRows()), referenceLines: [{ value: 50 }] };
            renderChart(rebaseRows(), { views: [rebaseView(), plain] });
            expect(received.at(-1)?.referenceLines.map(line => line.value)).toEqual([50, 100]);
            const rebased = received.at(-1)!.referenceLines;

            fireEvent.change(screen.getByLabelText('Mes base del índice'), { target: { value: '2017-04-01' } });
            expect(received.at(-1)?.referenceLines).toBe(rebased);

            fireEvent.click(screen.getByRole('button', { name: 'Plano' }));
            expect(received.at(-1)?.referenceLines.map(line => line.value)).toEqual([50]);

            fireEvent.click(screen.getByRole('button', { name: 'Índice' }));
            expect(received.at(-1)?.referenceLines.map(line => line.value)).toEqual([50, 100]);
        });
    });
});
