'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { Indicator } from '@/types';
import { argentinaToday, fechaToTimestamp } from '@/lib/normalize/dates';
import LoadingModal from '@/components/LoadingModal';

type ReferenceTooltip = { text: string; x: number; y: number } | null;

const TOOLTIP_WIDTH = 150;
const TOOLTIP_OFFSET = 6;
const MINIMUM_FONT_SIZE = 6;

export function fitTextToWidth(element: HTMLElement, minimumFontSize = MINIMUM_FONT_SIZE): void {
    element.style.fontSize = '';
    let fontSize = Number.parseFloat(window.getComputedStyle(element).fontSize);
    if (!Number.isFinite(fontSize)) fontSize = 16;

    while (element.scrollWidth > element.clientWidth && fontSize > minimumFontSize) {
        fontSize = Math.max(minimumFontSize, fontSize - 1);
        element.style.fontSize = `${fontSize}px`;
    }
}

export function compactText(value: string): string {
    return value
        .replace('Poder adquisitivo (ajustado por IPC nucleo)', 'Poder adquisitivo')
        .replace('EMAE (Estimador Mensual de Actividad Económica)', 'EMAE')
        .replace('MECON y prensa especializada', 'MECON y prensa')
        .replace('INDEC, Equilibra e IPC Online', 'INDEC y consultoras')
        .replace(/^(USD [\d.]+ M) aprobados$/, '$1')
        .replace('Mismo semestre año anterior', 'Mismo semestre año ant.')
        .replace('Mismo mes año anterior', 'Mismo mes año ant.')
        .replace('Mes anterior desest.', 'Mes anterior desestac.');
}

type SortKey = 'indicador' | 'fuente' | 'fecha' | 'proximaFecha' | 'referencia' | 'dato';
type SortDirection = 'ascending' | 'descending';
type Sort = { key: SortKey; direction: SortDirection };

const COLUMNS: { key: SortKey; label: string; fit?: boolean }[] = [
    { key: 'indicador', label: 'Indicador' },
    { key: 'fuente', label: 'Fuente' },
    { key: 'fecha', label: 'Última fecha' },
    { key: 'proximaFecha', label: 'Próxima', fit: true },
    { key: 'referencia', label: 'Referencia' },
    { key: 'dato', label: 'Último dato', fit: true },
];

/** Comparable value of a cell: dates as timestamps, values by their first number, the rest as text; null sorts last. */
function sortValue(row: Indicator, key: SortKey): number | string | null {
    const text = row[key] ?? '';
    if (key === 'proximaFecha' && row.daily) return null; // shown as «-»
    if (key === 'fecha' || key === 'proximaFecha') return fechaToTimestamp(text) || null;
    if (key === 'dato') {
        const number = text.match(/-?\d[\d.]*(?:,\d+)?/)?.[0];
        return number ? Number(number.replace(/\./g, '').replace(',', '.')) : null;
    }
    return text || null;
}

export function sortIndicators(data: Indicator[], { key, direction }: Sort): Indicator[] {
    const sign = direction === 'ascending' ? 1 : -1;
    return [...data].sort((first, second) => {
        // «Diaria» rows have no single date: they top the date sorts in both directions.
        if ((key === 'fecha' || key === 'proximaFecha') && !!first.daily !== !!second.daily) return first.daily ? -1 : 1;
        const a = sortValue(first, key);
        const b = sortValue(second, key);
        if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
        return sign * (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'es'));
    });
}

/** Default order of the table: «Diaria» rows, then by next date, soonest first, rows without one last (today's or the soonest releases pinned right after the daily rows until a header is clicked). */
const DEFAULT_SORT: Sort = { key: 'proximaFecha', direction: 'ascending' };

/** Ids of the non-daily indicators published today (Buenos Aires) or, failing that, with the soonest next release from today on. */
function nextReleaseIds(data: Indicator[]): Set<string> {
    const todayIso = argentinaToday();
    const nonDaily = data.filter(row => !row.daily);
    const publishedToday = nonDaily.filter(row => row.publishedAt === todayIso);
    if (publishedToday.length > 0) return new Set(publishedToday.map(({ id }) => id));

    const today = Date.parse(todayIso);
    const upcoming = nonDaily
        .map(row => ({ id: row.id, date: fechaToTimestamp(row.proximaFecha ?? '') }))
        .filter(({ date }) => date >= today);
    const soonest = Math.min(...upcoming.map(({ date }) => date));
    return new Set(upcoming.filter(({ date }) => date === soonest).map(({ id }) => id));
}

function isModifiedNavigation(event: React.MouseEvent): boolean {
    return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

/** Small source label under a date cell, replacing the hover tag. */
function DateSource({ text }: { text: string }) {
    return <span className="block w-0 min-w-full whitespace-normal text-[10px] sm:text-xs font-normal normal-case leading-tight text-imperial-cyan">{text}</span>;
}

function FitText({ children, className }: { children: string; className?: string }) {
    const textRef = useRef<HTMLSpanElement>(null);

    useLayoutEffect(() => {
        const element = textRef.current;
        if (!element) return;

        const desktop = window.matchMedia('(min-width: 1024px)');
        const fit = () => {
            element.style.fontSize = '';
            if (desktop.matches) fitTextToWidth(element);
        };
        fit();
        desktop.addEventListener('change', fit);
        if (typeof ResizeObserver === 'undefined') return () => desktop.removeEventListener('change', fit);

        const observer = new ResizeObserver(fit);
        observer.observe(element);
        if (element.parentElement) observer.observe(element.parentElement);
        return () => {
            observer.disconnect();
            desktop.removeEventListener('change', fit);
        };
    }, [children]);

    return <span ref={textRef} className={`block w-max whitespace-nowrap lg:w-full lg:overflow-hidden ${className ?? 'min-w-full'} lg:min-w-0`}>{children}</span>;
}

type ColumnLayout = { left: number; widths: number[]; needed: number[] };

/** Column under a horizontal offset from the table's left edge, using the resting widths; null outside the table. */
export function columnIndexAt(offsetX: number, widths: readonly number[]): number | null {
    const total = widths.reduce((sum, width) => sum + width, 0);
    if (offsetX < 0 || offsetX > total) return null;
    let edge = 0;
    for (let index = 0; index < widths.length - 1; index++) {
        edge += widths[index];
        if (offsetX < edge) return index;
    }
    return widths.length - 1;
}

/** Widths with `column` grown to fit its content (never beyond the table); the other columns share what is left in proportion to their resting widths. */
export function expandedColumnWidths(resting: readonly number[], needed: readonly number[], column: number): number[] {
    const total = resting.reduce((sum, width) => sum + width, 0);
    const others = total - resting[column];
    const spare = others * 0.1; // keep a sliver of every other column visible
    const target = Math.min(total - spare, Math.max(resting[column], needed[column]));
    const extra = target - resting[column];
    if (extra <= 0 || others <= 0) return [...resting];
    return resting.map((width, index) => index === column ? target : width - extra * width / others);
}

/** Natural column widths shrunk in proportion so the table fits its container instead of scrolling horizontally. */
export function fitColumnWidths(widths: readonly number[], available: number): number[] {
    const total = widths.reduce((sum, width) => sum + width, 0);
    if (!(available > 0) || total <= available) return [...widths];
    return widths.map(width => width * available / total);
}

/** Resting widths of the header cells and, per column, the width its widest cell needs to show its text unshrunk and unwrapped. */
function measureColumns(table: HTMLTableElement): ColumnLayout {
    const rows = [...table.rows];
    const widths = [...rows[0].cells].map(cell => cell.getBoundingClientRect().width);
    const needed = widths.map((width, index) => {
        const cells = rows.map(row => row.cells[index]).filter(Boolean);
        const spans = cells.flatMap(cell => [...cell.querySelectorAll<HTMLElement>('span')]);
        const saved = spans.map(span => [span.style.fontSize, span.style.whiteSpace]);
        // Undo FitText's shrink and the date sources' wrapping while measuring.
        spans.forEach(span => { span.style.fontSize = ''; span.style.whiteSpace = 'nowrap'; });
        const widest = Math.max(width, ...cells.map(cell => cell.scrollWidth + cell.offsetWidth - cell.clientWidth));
        spans.forEach((span, i) => { [span.style.fontSize, span.style.whiteSpace] = saved[i]; });
        return widest;
    });
    return { left: table.getBoundingClientRect().left, widths, needed };
}

export default function IndicatorsTable({ data }: { data: Indicator[] }) {
    const [tooltip, setTooltip] = useState<ReferenceTooltip>(null);
    const [isNavigating, setIsNavigating] = useState(false);
    const [sort, setSort] = useState<Sort | null>(null);
    const tbodyRef = useRef<HTMLTableSectionElement>(null);
    const tableRef = useRef<HTMLTableElement>(null);
    // Resting layout, measured while no column is expanded; hover is resolved against it so resizing columns never flip the hovered one.
    const restingRef = useRef<ColumnLayout | null>(null);
    const [expandedWidths, setExpandedWidths] = useState<number[] | null>(null);
    // Desktop: natural layout, and its widths fitted into the container when the table would otherwise scroll horizontally.
    const naturalRef = useRef<ColumnLayout | null>(null);
    const [fittedWidths, setFittedWidths] = useState<number[] | null>(null);

    useLayoutEffect(() => {
        const table = tableRef.current;
        const wrapper = table?.parentElement;
        if (!table || !wrapper) return;
        const desktop = window.matchMedia('(min-width: 1024px)');
        const fit = () => {
            restingRef.current = null;
            setExpandedWidths(null);
            if (!desktop.matches) {
                naturalRef.current = null;
                setFittedWidths(null);
                return;
            }
            // Measure the natural layout with the fitted widths lifted, synchronously so nothing paints in between.
            const cols = [...table.querySelectorAll('col')];
            const saved = cols.map(col => col.style.width);
            const fixed = table.classList.contains('lg:table-fixed');
            cols.forEach(col => { col.style.width = ''; });
            table.classList.remove('lg:table-fixed');
            naturalRef.current = measureColumns(table);
            cols.forEach((col, index) => { col.style.width = saved[index]; });
            if (fixed) table.classList.add('lg:table-fixed');
            const natural = naturalRef.current.widths;
            const fitted = fitColumnWidths(natural, wrapper.clientWidth);
            setFittedWidths(fitted.some((width, index) => width !== natural[index]) ? fitted : null);
        };
        fit();
        window.addEventListener('resize', fit);
        desktop.addEventListener('change', fit);
        return () => {
            window.removeEventListener('resize', fit);
            desktop.removeEventListener('change', fit);
        };
    }, [sort, data]);

    // Moving a row in the DOM restarts its cells' CSS animation; pin every pulse to the page clock so sorting keeps them in phase.
    useLayoutEffect(() => {
        tbodyRef.current?.querySelectorAll('.next-release-pulse td').forEach(date => date.getAnimations?.().forEach(animation => { animation.startTime = 0; }));
    }, [sort, data]);

    if (!data || data.length === 0) {
        return <div className="text-center p-8 border border-imperial-gold/60 text-imperial-gold font-bold">Sin datos.</div>;
    }

    const nextRelease = nextReleaseIds(data);
    const byDate = sortIndicators(data, DEFAULT_SORT);
    const rows = sort
        ? sortIndicators(data, sort)
        : [...byDate.filter(row => row.daily), ...byDate.filter(row => nextRelease.has(row.id)), ...byDate.filter(row => !row.daily && !nextRelease.has(row.id))];
    const toggleSort = (key: SortKey) => setSort(current => {
        const shown = current ?? DEFAULT_SORT;
        return { key, direction: shown.key === key && shown.direction === 'ascending' ? 'descending' : 'ascending' };
    });
    const showReferenceTooltip = (text: string, element: HTMLElement) => {
        const rect = element.getBoundingClientRect();
        const maxX = window.innerWidth - TOOLTIP_WIDTH - TOOLTIP_OFFSET;
        setTooltip({ text, x: Math.max(TOOLTIP_OFFSET, Math.min(rect.left, maxX)), y: rect.bottom + TOOLTIP_OFFSET });
    };

    const tooltipTrigger = (text?: string | null) => ({
        tabIndex: text ? 0 : undefined,
        onBlur: () => setTooltip(null),
        onFocus: (event: React.FocusEvent<HTMLElement>) => text && showReferenceTooltip(text, event.currentTarget),
        onMouseEnter: (event: React.MouseEvent<HTMLElement>) => text && showReferenceTooltip(text, event.currentTarget),
        onMouseLeave: () => setTooltip(null),
    });

    const hoverColumnAt = (event: React.MouseEvent<HTMLDivElement>) => {
        const table = tableRef.current;
        if (!table || !window.matchMedia('(min-width: 1024px)').matches) return;
        if (!restingRef.current) {
            // Unfitted, the current layout is the resting one; measure it now rather than trusting an earlier cache.
            const natural = fittedWidths && naturalRef.current ? naturalRef.current : measureColumns(table);
            restingRef.current = { ...natural, left: table.getBoundingClientRect().left, widths: fittedWidths ?? natural.widths };
        }
        const resting = restingRef.current;
        const column = columnIndexAt(event.clientX - resting.left, resting.widths);
        const widths = column === null ? null : expandedColumnWidths(resting.widths, resting.needed, column);
        const next = widths?.some((width, index) => width !== resting.widths[index]) ? widths : null;
        setExpandedWidths(current => current === next || (current && next && current.every((width, index) => width === next[index])) ? current : next);
    };
    const resetColumns = () => {
        restingRef.current = null;
        setExpandedWidths(null);
    };

    const handleMetricClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
        if (isNavigating) {
            event.preventDefault();
            return;
        }
        if (isModifiedNavigation(event)) return;
        setTooltip(null);
        setIsNavigating(true);
    };

    return (
        <>
            <div
                className="overflow-x-auto imperial-frame w-full"
                inert={isNavigating ? true : undefined}
                aria-busy={isNavigating}
                onMouseMove={hoverColumnAt}
                onMouseLeave={resetColumns}
            >
                <table ref={tableRef} className={`w-max min-w-full table-auto border-collapse text-left lg:w-full lg:min-w-[900px]${expandedWidths ?? fittedWidths ? ' lg:table-fixed' : ''}`}>
                    <colgroup>
                        {COLUMNS.map(({ key }, index) => <col key={key} style={(expandedWidths ?? fittedWidths) ? { width: (expandedWidths ?? fittedWidths)![index] } : undefined} />)}
                    </colgroup>
                    <thead>
                        <tr className="h-12 bg-imperial-night text-imperial-gold border-b border-imperial-gold/60 text-xs sm:text-base uppercase tracking-wider imperial-title">
                            {COLUMNS.map(({ key, label, fit }, index) => {
                                const shown = sort ?? DEFAULT_SORT;
                                const active = shown.key === key ? shown.direction : undefined;
                                return (
                                    <th key={key} scope="col" aria-sort={active} className={`p-0 font-bold whitespace-nowrap lg:overflow-hidden ${index < COLUMNS.length - 1 ? 'border-r border-imperial-gold/20' : ''}`}>
                                        <button
                                            type="button"
                                            onClick={() => toggleSort(key)}
                                            className="flex w-full items-center gap-1 p-3 text-left uppercase tracking-wider hover:text-imperial-gold-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-imperial-gold lg:overflow-hidden"
                                        >
                                            {fit ? <FitText>{label}</FitText> : label}
                                            {active ? <span data-sort-indicator aria-hidden="true" className="shrink-0 text-[0.7em] text-imperial-gold-light">{active === 'ascending' ? '▲' : '▼'}</span> : null}
                                        </button>
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody ref={tbodyRef}>
                        {rows.map((row, i) => {
                            const source = compactText(row.fuente);
                            const indicator = compactText(row.indicador);
                            const reference = compactText(row.referencia);
                            const value = compactText(row.dato);
                            return (
                                <tr
                                    key={row.id}
                                    className={`h-14 ${i % 2 === 0 ? 'bg-imperial-blue' : 'bg-imperial-night'} border-t border-imperial-gold/15 hover:bg-imperial-gold/5 transition-colors ${row.hasDetails ? 'hover:border-imperial-gold hover:shadow-inner' : ''}${nextRelease.has(row.id) ? ' next-release-pulse' : ''}`}
                                >
                                    <td title={row.indicador} className="p-2 sm:p-3 text-xs sm:text-sm lg:text-base font-bold whitespace-nowrap align-middle border-r border-imperial-gold/20 text-imperial-ivory lg:overflow-hidden">
                                        {nextRelease.has(row.id) ? <span className="sr-only">Próximo dato a publicarse</span> : null}
                                        {row.hasDetails ? (
                                            <Link
                                                href={`/indicador/${row.id}`}
                                                onClick={handleMetricClick}
                                                tabIndex={isNavigating ? -1 : undefined}
                                                aria-disabled={isNavigating}
                                                className="inline-flex w-max items-center gap-1.5 whitespace-nowrap text-imperial-ivory hover:text-imperial-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-imperial-gold lg:flex lg:w-full lg:min-w-0 lg:max-w-full lg:overflow-hidden"
                                            >
                                                <FitText className="lg:min-w-0 lg:flex-1">{indicator}</FitText>
                                                <span aria-hidden="true" className="shrink-0 text-imperial-gold text-[10px] sm:text-xs border border-imperial-gold px-1 rounded">▼</span>
                                            </Link>
                                        ) : <FitText>{indicator}</FitText>}
                                    </td>
                                    <td title={row.fuente} className="p-2 sm:p-3 text-xs sm:text-sm lg:text-base font-semibold whitespace-nowrap align-middle border-r border-imperial-gold/20 text-imperial-ivory lg:overflow-hidden">
                                        <FitText>{source}</FitText>
                                    </td>
                                    <td className="p-2 sm:p-3 text-xs sm:text-sm lg:text-base text-imperial-gold font-bold whitespace-nowrap align-middle border-r border-imperial-gold/20 lg:overflow-hidden">
                                        <FitText>{row.daily ? 'Diaria' : row.fecha}</FitText>
                                        {row.fechaDescription && !row.daily ? <DateSource text={row.fechaDescription} /> : null}
                                    </td>
                                    <td className="p-2 sm:p-3 text-xs sm:text-sm lg:text-base text-imperial-cyan font-semibold whitespace-nowrap align-middle border-r border-imperial-gold/20 lg:overflow-hidden">
                                        <FitText>{row.proximaFecha && !row.daily ? `${row.proximaFecha}${row.proximaEstimada ? '*' : ''}` : '-'}</FitText>
                                        {row.proximaFechaDescription && row.proximaFecha && !row.daily ? <DateSource text={row.proximaFechaDescription} /> : null}
                                    </td>
                                    <td title={row.referencia} className="p-2 sm:p-3 text-xs sm:text-sm lg:text-base text-imperial-cyan font-semibold whitespace-nowrap align-middle border-r border-imperial-gold/20 lg:overflow-hidden">
                                        <span
                                            {...tooltipTrigger(row.referenceDescription)}
                                            className="block w-max min-w-full whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-imperial-gold lg:w-full lg:min-w-0 lg:overflow-hidden"
                                        >
                                            <FitText>{reference}</FitText>
                                        </span>
                                    </td>
                                    <td title={row.dato} className={`p-2 sm:p-3 text-xs sm:text-sm lg:text-base font-bold whitespace-nowrap align-middle lg:overflow-hidden ${row.trend === 'down' ? 'text-negative' : 'text-imperial-gold'}`}>
                                        <FitText>{value}</FitText>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {data.some(row => row.proximaFecha && row.proximaEstimada && !row.daily) ? (
                <p className="mt-2 px-2 text-xs text-imperial-cyan/80">* Fecha estimada: la fuente no publica calendario propio.</p>
            ) : null}
            {tooltip && !isNavigating ? (
                <div
                    className="pointer-events-none fixed z-[9999] line-clamp-2 whitespace-normal border border-imperial-blue/30 bg-imperial-gold text-imperial-blue shadow-md shadow-imperial-blue/50"
                    style={{ left: tooltip.x, top: tooltip.y, width: 150, padding: '3px 5px', fontSize: '10px', lineHeight: '1.15', fontWeight: 700, letterSpacing: 0, textTransform: 'none', transform: 'scale(0.75)', transformOrigin: 'top left' }}
                >
                    {tooltip.text}
                </div>
            ) : null}
            {isNavigating ? <LoadingModal message="Cargando métrica..." /> : null}
        </>
    );
}
