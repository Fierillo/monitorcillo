'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { AreaConfig, ChartDataRow } from '@/types/chart';
import { UI_COLORS, withAlpha } from '@/lib/theme/colors';
import { chartIndexForX } from './utils';
import {
    brushKeyTarget,
    brushSeriesValues,
    createBrushCommitScheduler,
    brushRangeChangedExternally,
    sameBrushRange,
    brushSparklinePoints,
    moveBrushEnd,
    moveBrushStart,
    moveNearestBrushEdge,
    panBrushRange,
} from './range-brush';
import type { BrushHandle, BrushRange, SparklinePoint } from './range-brush';

type Props = {
    data: ChartDataRow[];
    xAxisKey: 'iso_fecha' | 'fecha';
    labelByXAxisValue: Map<string, string>;
    areas: AreaConfig[];
    highlightedAreas: Set<string>;
    range: BrushRange;
    viewKey: string;
    maxIndex: number;
    onRangeChange: (range: BrushRange) => void;
    onReset: () => void;
};

type Drag = { pointerId: number; kind: BrushHandle | 'window'; fromIndex: number; origin: BrushRange };

function labelFor(data: ChartDataRow[], xAxisKey: string, index: number, labels: Map<string, string>): string {
    const row = data[index];
    if (!row) return '';
    const key = String(row[xAxisKey] ?? '');
    return labels.get(key) || String(row.fecha ?? key);
}

function sparklineSegments(points: Array<SparklinePoint | null>): SparklinePoint[][] {
    const segments: SparklinePoint[][] = [];
    let current: SparklinePoint[] = [];
    for (const point of points) {
        if (point) current.push(point);
        else if (current.length > 0) {
            segments.push(current);
            current = [];
        }
    }
    if (current.length > 0) segments.push(current);
    return segments;
}

const toPath = (points: SparklinePoint[]) => points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');

export default function ChartRangeBrush({ data, xAxisKey, labelByXAxisValue, areas, highlightedAreas, range, viewKey, maxIndex, onRangeChange, onReset }: Props) {
    const dragRef = useRef<Drag | null>(null);
    const [draftRange, setDraftRange] = useState<BrushRange | null>(null);
    const draftRef = useRef<BrushRange | null>(null);
    // Range the chart shows or is about to show: the prop lags behind a commit while the parent stores it.
    const committedRef = useRef<{ viewKey: string; range: BrushRange }>({ viewKey, range });
    const onRangeChangeRef = useRef(onRangeChange);
    useEffect(() => {
        onRangeChangeRef.current = onRangeChange;
    }, [onRangeChange]);
    const schedulerRef = useRef<ReturnType<typeof createBrushCommitScheduler> | null>(null);
    useEffect(() => {
        const scheduler = createBrushCommitScheduler(next => {
            if (sameBrushRange(next, committedRef.current.range)) return;
            committedRef.current = { ...committedRef.current, range: next };
            onRangeChangeRef.current(next);
        });
        schedulerRef.current = scheduler;
        return () => {
            schedulerRef.current?.cancel();
            schedulerRef.current = null;
        };
    }, []);
    const propStart = range[0];
    const propEnd = range[1];
    useEffect(() => {
        const incoming: BrushRange = [propStart, propEnd];
        if (!brushRangeChangedExternally(committedRef.current, { viewKey, range: incoming })) {
            if (!dragRef.current && draftRef.current && sameBrushRange(draftRef.current, incoming)) {
                draftRef.current = null;
                setDraftRange(null);
            }
            return;
        }
        // External change (view switch, reset): drop any pending draft and commit.
        schedulerRef.current?.cancel();
        dragRef.current = null;
        committedRef.current = { viewKey, range: incoming };
        draftRef.current = null;
        setDraftRange(null);
    }, [propStart, propEnd, viewKey]);

    const updateDraft = (next: BrushRange) => {
        const current = draftRef.current ?? committedRef.current.range;
        if (sameBrushRange(next, current)) return;
        draftRef.current = next;
        setDraftRange(next);
        schedulerRef.current?.schedule(next);
    };

    const discardDraft = () => {
        schedulerRef.current?.cancel();
        // Fall back to the last committed range, which the prop may not reflect yet.
        const committed = committedRef.current.range;
        const fallback = sameBrushRange(committed, range) ? null : committed;
        draftRef.current = fallback;
        setDraftRange(fallback);
    };
    const segments = useMemo(
        () => sparklineSegments(brushSparklinePoints(brushSeriesValues(data, areas, highlightedAreas))),
        [data, areas, highlightedAreas],
    );
    const [start, end] = draftRange ?? range;
    const startPct = (start / maxIndex) * 100;
    const endPct = (end / maxIndex) * 100;
    const isCropped = start > 0 || end < maxIndex;
    const startLabel = labelFor(data, xAxisKey, start, labelByXAxisValue);
    const endLabel = labelFor(data, xAxisKey, end, labelByXAxisValue);

    const indexAt = (track: HTMLElement, clientX: number) => {
        const bounds = track.getBoundingClientRect();
        return chartIndexForX({ x: clientX - bounds.left, count: maxIndex + 1, left: 0, right: 0, width: bounds.width });
    };

    const commitNow = (next: BrushRange) => {
        schedulerRef.current?.cancel();
        if (sameBrushRange(next, committedRef.current.range)) {
            draftRef.current = null;
            setDraftRange(null);
            return;
        }
        draftRef.current = next;
        setDraftRange(next);
        schedulerRef.current?.flush(next);
    };

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        const track = event.currentTarget;
        const index = indexAt(track, event.clientX);
        const part = (event.target as Element).closest('[data-brush-part]')?.getAttribute('data-brush-part');
        const base: BrushRange = [start, end];
        let kind: Drag['kind'];
        if (part === 'start' || part === 'end') kind = part;
        else if (index >= start && index <= end) kind = 'window';
        else {
            kind = index < start ? 'start' : 'end';
            updateDraft(moveNearestBrushEdge(base, index, maxIndex));
        }
        dragRef.current = { pointerId: event.pointerId, kind, fromIndex: index, origin: base };
        track.setPointerCapture?.(event.pointerId);
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const index = indexAt(event.currentTarget, event.clientX);
        const current = draftRef.current ?? committedRef.current.range;
        if (drag.kind === 'window') updateDraft(panBrushRange(drag.origin, index - drag.fromIndex, maxIndex));
        else if (drag.kind === 'start') updateDraft(moveBrushStart(current, index, maxIndex));
        else updateDraft(moveBrushEnd(current, index, maxIndex));
    };

    const endDrag = (event: PointerEvent<HTMLDivElement>) => {
        if (dragRef.current?.pointerId !== event.pointerId) return;
        dragRef.current = null;
        if (event.type === 'pointercancel') discardDraft();
        else if (draftRef.current) schedulerRef.current?.flush(draftRef.current);
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    };

    const handleReset = () => {
        discardDraft();
        committedRef.current = { ...committedRef.current, range: [0, maxIndex] };
        onReset();
    };

    const handleKeyDown = (handle: BrushHandle) => (event: KeyboardEvent<HTMLDivElement>) => {
        const target = brushKeyTarget([start, end], handle, event.key, maxIndex);
        if (target === null) return;
        event.preventDefault();
        const current: BrushRange = [start, end];
        commitNow(handle === 'start' ? moveBrushStart(current, target, maxIndex) : moveBrushEnd(current, target, maxIndex));
    };

    const handle = (which: BrushHandle, pct: number, index: number) => (
        <div
            data-brush-part={which}
            role="slider"
            tabIndex={0}
            aria-label={which === 'start' ? 'Inicio del rango' : 'Fin del rango'}
            aria-orientation="horizontal"
            aria-valuemin={which === 'start' ? 0 : start + 1}
            aria-valuemax={which === 'start' ? end - 1 : maxIndex}
            aria-valuenow={index}
            aria-valuetext={labelFor(data, xAxisKey, index, labelByXAxisValue)}
            onKeyDown={handleKeyDown(which)}
            className="absolute inset-y-0 z-10 flex w-7 -translate-x-1/2 cursor-ew-resize items-center justify-center outline-none focus-visible:ring-1 focus-visible:ring-imperial-gold-light"
            style={{ left: `${pct}%` }}
        >
            <div className="pointer-events-none flex h-full w-2 items-center justify-center border border-imperial-gold bg-imperial-blue">
                <div className="h-3 w-px bg-imperial-gold" />
            </div>
        </div>
    );

    return (
        <div data-testid="chart-range-brush" className="no-capture mt-2 flex shrink-0 flex-col gap-1 px-1 sm:px-2">
            <div className="flex h-5 items-center justify-between text-[10px] font-bold uppercase tracking-widest text-imperial-cyan">
                <span data-testid="chart-range-brush-label">{startLabel} — {endLabel}</span>
                {isCropped ? (
                    <button type="button" onClick={handleReset} className="cursor-pointer text-imperial-gold underline-offset-2 hover:underline">
                        Restablecer
                    </button>
                ) : null}
            </div>
            <div
                data-testid="chart-range-brush-track"
                className="relative h-10 w-full cursor-pointer touch-none select-none border border-imperial-gold/30 bg-imperial-night/60"
                style={{ touchAction: 'none' }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onDoubleClick={handleReset}
            >
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    {segments.map((segment, index) => (
                        <g key={index}>
                            {segment.length > 1 ? <path d={`${toPath(segment)} L${segment.at(-1)!.x.toFixed(2)},100 L${segment[0].x.toFixed(2)},100 Z`} fill={withAlpha(UI_COLORS.imperialCyan, 0.18)} /> : null}
                            <path d={toPath(segment)} fill="none" stroke={withAlpha(UI_COLORS.imperialCyan, 0.7)} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                        </g>
                    ))}
                </svg>
                <div className="pointer-events-none absolute inset-y-0 left-0 bg-imperial-night/70" style={{ width: `${startPct}%` }} />
                <div className="pointer-events-none absolute inset-y-0 right-0 bg-imperial-night/70" style={{ width: `${100 - endPct}%` }} />
                <div
                    data-brush-part="window"
                    className="absolute inset-y-0 cursor-grab border-y border-imperial-gold/80 active:cursor-grabbing"
                    style={{ left: `${startPct}%`, width: `${endPct - startPct}%` }}
                />
                {handle('start', startPct, start)}
                {handle('end', endPct, end)}
            </div>
        </div>
    );
}
