import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import IndicatorsTable, { columnIndexAt, expandedColumnWidths, fitColumnWidths } from '@/components/IndicatorsTable';
import type { Indicator } from '@/types';

describe('IndicatorsTable column expansion widths', () => {
    const resting = [300, 150, 120, 120, 200, 110];

    it('finds the column under a horizontal offset from the resting widths, whatever the current widths are', () => {
        expect(columnIndexAt(0, resting)).toBe(0);
        expect(columnIndexAt(299, resting)).toBe(0);
        expect(columnIndexAt(300, resting)).toBe(1);
        expect(columnIndexAt(999, resting)).toBe(5);
        expect(columnIndexAt(1000, resting)).toBe(5);
        expect(columnIndexAt(-1, resting)).toBeNull();
        expect(columnIndexAt(1001, resting)).toBeNull();
    });

    it('grows the hovered column to the width its content needs and takes the rest from the others in proportion', () => {
        const needed = [300, 250, 120, 120, 200, 110];
        const widths = expandedColumnWidths(resting, needed, 1);
        expect(widths[1]).toBe(250);
        expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1000);
        // The other columns give up 100px in proportion to 300, 120, 120, 200 and 110.
        expect(widths[0]).toBeCloseTo(300 - 100 * 300 / 850);
        expect(widths[5]).toBeCloseTo(110 - 100 * 110 / 850);
    });

    it('keeps the resting widths when the hovered column already shows all its content', () => {
        expect(expandedColumnWidths(resting, [...resting], 3)).toEqual(resting);
    });

    it('never grows the hovered column beyond the table, so the table does not need horizontal scrolling', () => {
        const widths = expandedColumnWidths(resting, [300, 150, 120, 120, 5000, 110], 4);
        expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1000);
        expect(widths[4]).toBeLessThan(1000);
        expect(widths.filter((_, index) => index !== 4).every(width => width > 0)).toBe(true);
    });
});

describe('IndicatorsTable fitting into its container', () => {
    it('shrinks the natural column widths in proportion when the table is wider than its container', () => {
        const fitted = fitColumnWidths([350, 250, 160, 140, 270, 254], 1200);
        expect(fitted.reduce((sum, width) => sum + width, 0)).toBeCloseTo(1200);
        expect(fitted[0] / fitted[1]).toBeCloseTo(350 / 250);
        expect(fitted[5]).toBeCloseTo(254 * 1200 / 1424);
    });

    it('keeps the natural widths when the table already fits its container', () => {
        expect(fitColumnWidths([350, 250, 160, 140, 270, 254], 1800)).toEqual([350, 250, 160, 140, 270, 254]);
    });
});

describe('IndicatorsTable column expansion on hover', () => {
    const data: Indicator[] = [
        { id: 'ipc', fecha: '15 DIC 26', fuente: 'INDEC y consultoras', indicador: 'Inflación (IPC)', referencia: 'Pronóstico REM', dato: '1,5%', proximaFecha: '14 ENE 27' },
    ];
    // Resting layout: table starts at x=100; columns 300, 150, 120, 120, 200, 110 wide. Fuente needs 250.
    const resting = [300, 150, 120, 120, 200, 110];
    const needed = [300, 250, 120, 120, 200, 110];

    function layout() {
        const table = screen.getByRole('table') as HTMLTableElement;
        const headers = screen.getAllByRole('columnheader');
        vi.spyOn(table, 'getBoundingClientRect').mockReturnValue({ left: 100 } as DOMRect);
        headers.forEach((header, index) => {
            vi.spyOn(header, 'getBoundingClientRect').mockImplementation(() => ({ width: header.closest('table')!.querySelector('col')?.style.width ? 0 : resting[index] } as DOMRect));
        });
        for (const row of table.rows) {
            [...row.cells].forEach((cell, index) => {
                Object.defineProperty(cell, 'scrollWidth', { configurable: true, value: needed[index] });
            });
        }
        return table;
    }

    const colWidths = () => [...screen.getByRole('table').querySelectorAll('col')].map(col => (col as HTMLElement).style.width);
    const xOf = (column: number, within = 10) => 100 + resting.slice(0, column).reduce((sum, width) => sum + width, 0) + within;

    beforeEach(() => {
        vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('expands the column under the mouse and restores the resting layout when the mouse leaves the table', () => {
        render(<IndicatorsTable data={data} />);
        const table = layout();
        expect(colWidths()).toEqual(['', '', '', '', '', '']);

        fireEvent.mouseMove(screen.getAllByRole('cell')[1], { clientX: xOf(1) });
        const expanded = colWidths();
        expect(Number.parseFloat(expanded[1])).toBeCloseTo(250);
        expect(Number.parseFloat(expanded[0])).toBeLessThan(300);
        expect(table.className).toContain('lg:table-fixed');

        fireEvent.mouseLeave(table.parentElement!);
        expect(colWidths()).toEqual(['', '', '', '', '', '']);
        expect(table.className).not.toContain('lg:table-fixed');
    });

    it('decides the hovered column from the resting layout, so columns resizing under the cursor do not flip back and forth', () => {
        render(<IndicatorsTable data={data} />);
        layout();
        fireEvent.mouseMove(screen.getAllByRole('cell')[1], { clientX: xOf(1) });
        const expanded = colWidths();
        // Still inside the resting span of Fuente (400..550), even if the expanded borders moved.
        fireEvent.mouseMove(screen.getAllByRole('cell')[0], { clientX: 545 });
        expect(colWidths()).toEqual(expanded);
        fireEvent.mouseMove(screen.getAllByRole('cell')[2], { clientX: xOf(2) });
        expect(colWidths()).toEqual(['', '', '', '', '', '']);
    });

    it('does not change the layout below the desktop breakpoint, where the table scrolls instead of truncating', () => {
        vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
        render(<IndicatorsTable data={data} />);
        layout();
        fireEvent.mouseMove(screen.getAllByRole('cell')[1], { clientX: xOf(1) });
        expect(colWidths()).toEqual(['', '', '', '', '', '']);
    });
});
