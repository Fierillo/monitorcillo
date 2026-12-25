import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CustomLegend from '../components/chart/CustomLegend';

const areas = [
    { key: 'a', name: 'Serie A', color: '#fff', type: 'line' as const },
    { key: 'bPos', legendKey: 'b', name: 'Serie B', color: '#0ff', type: 'bar' as const },
    { key: 'bNeg', legendKey: 'b', name: 'Serie B', color: '#0ff', type: 'bar' as const, hideInLegend: true },
];

describe('CustomLegend chainsaw', () => {
    afterEach(cleanup);

    it('hides the clicked metric on Ctrl + click instead of highlighting it', () => {
        const onToggleHighlight = vi.fn();
        const onHideSeries = vi.fn();
        render(<CustomLegend areas={areas} highlightedAreas={new Set()} onToggleHighlight={onToggleHighlight} onHideSeries={onHideSeries} />);

        fireEvent.click(screen.getByText('Serie B'), { ctrlKey: true });

        expect(onHideSeries).toHaveBeenCalledExactlyOnceWith('b');
        expect(onToggleHighlight).not.toHaveBeenCalled();
    });

    it('keeps highlighting the clicked metric on a plain click', () => {
        const onToggleHighlight = vi.fn();
        const onHideSeries = vi.fn();
        render(<CustomLegend areas={areas} highlightedAreas={new Set()} onToggleHighlight={onToggleHighlight} onHideSeries={onHideSeries} />);

        fireEvent.click(screen.getByText('Serie A'));

        expect(onToggleHighlight).toHaveBeenCalledExactlyOnceWith('a');
        expect(onHideSeries).not.toHaveBeenCalled();
    });

    it('does not highlight on Ctrl + click even when no hide handler is provided', () => {
        const onToggleHighlight = vi.fn();
        render(<CustomLegend areas={areas} highlightedAreas={new Set()} onToggleHighlight={onToggleHighlight} />);

        fireEvent.click(screen.getByText('Serie A'), { ctrlKey: true });

        expect(onToggleHighlight).not.toHaveBeenCalled();
    });
});
