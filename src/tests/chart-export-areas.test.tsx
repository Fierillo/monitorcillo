import { createRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import CompositeChartCard from '../components/indicators/CompositeChartCard';
import type { AreaConfig } from '@/types/chart';

const stackedAreas: AreaConfig[] = [
    { key: 'total', name: 'Total', color: '#C9A44C', stackId: '2', type: 'monotone' },
    { key: 'first', name: 'Primera', color: '#8888cc' },
    { key: 'second', name: 'Segunda', color: '#cc4444' },
];

afterEach(cleanup);

function monthlyRows(count: number) {
    return Array.from({ length: count }, (_, index) => ({
        fecha: `MES ${index}`,
        iso_fecha: new Date(Date.UTC(2017, index, 1)).toISOString().slice(0, 10),
        first: 2,
        second: 1,
        total: 3,
    }));
}

function renderExport(count: number) {
    const rows = monthlyRows(count);
    return render(<CompositeChartCard
        title="Indicador" chartTitle="Gráfico"
        captureRef={createRef<HTMLDivElement>()} chartContainerRef={createRef<HTMLDivElement>()}
        chartSize={{ width: 1000, height: 400 }} visibleData={rows} sortedData={rows}
        areas={stackedAreas} methodology={[]} valueFormat="percent" yAxisDecimals={1} leftAxisDomain={[0, 5]}
        xAxisKey="iso_fecha" labelByXAxisValue={new Map()} highlightedAreas={new Set()}
        selectedMonth={null} selectByMonth={false} showTooltipTotal={false} referenceLines={[]}
        rangePreview={null} committedRange={[0, count - 1]} crosshair={null} captureTooltip={null}
        isMobile={false} isCapturing
        onPrepareDownload={() => undefined} onDownloadChart={() => undefined} onSelectMonth={() => undefined}
        onToggleHighlight={() => undefined} onCrosshairClick={() => undefined} onCrosshairUnlock={() => undefined}
        onHoverTooltipChange={() => undefined}
    />);
}

describe('chart export areas', () => {
    it('draws every area series across the whole x axis on the first export frame', () => {
        const { container } = renderExport(119);
        const axisLine = container.querySelector('.xAxis .recharts-cartesian-axis-line')!;
        const axisWidth = Number(axisLine.getAttribute('x2')) - Number(axisLine.getAttribute('x1'));
        const areas = container.querySelectorAll('.recharts-area');

        expect(areas).toHaveLength(stackedAreas.length);
        for (const area of areas) {
            const clipId = area.querySelector('[clip-path]')?.getAttribute('clip-path')?.match(/url\(#(.+)\)/)?.[1];
            const clipRect = clipId ? container.querySelector(`[id="${clipId}"] rect`) : null;
            if (clipRect) expect(Number(clipRect.getAttribute('width'))).toBeGreaterThanOrEqual(axisWidth);
        }
    });
});
