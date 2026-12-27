import type { AreaConfig, ChartDataRow } from '@/types/chart';
import { activeAreas } from './seriesInteraction';

export type BrushRange = [number, number];
export type BrushHandle = 'start' | 'end';
export type SparklinePoint = { x: number; y: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function moveBrushStart([, end]: BrushRange, index: number, maxIndex: number): BrushRange {
    return [clamp(index, 0, Math.max(0, Math.min(end - 1, maxIndex))), end];
}

export function moveBrushEnd([start]: BrushRange, index: number, maxIndex: number): BrushRange {
    return [start, clamp(index, Math.max(start + 1, 0), maxIndex)];
}

export function panBrushRange([start, end]: BrushRange, delta: number, maxIndex: number): BrushRange {
    const width = end - start;
    const nextStart = clamp(start + delta, 0, maxIndex - width);
    return [nextStart, nextStart + width];
}

export function moveNearestBrushEdge(range: BrushRange, index: number, maxIndex: number): BrushRange {
    const [start, end] = range;
    if (index < start) return moveBrushStart(range, index, maxIndex);
    if (index > end) return moveBrushEnd(range, index, maxIndex);
    return range;
}

export function brushKeyTarget([start, end]: BrushRange, handle: BrushHandle, key: string, maxIndex: number): number | null {
    const current = handle === 'start' ? start : end;
    switch (key) {
        case 'ArrowLeft': return current - 1;
        case 'ArrowRight': return current + 1;
        case 'Home': return handle === 'start' ? 0 : start + 1;
        case 'End': return handle === 'start' ? end - 1 : maxIndex;
        default: return null;
    }
}

function finiteValue(row: ChartDataRow, key: string): number | null {
    const value = row[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Silhouette values: the sum of the drawn bars, or of the drawn lines when the chart has no bars. */
export function brushSeriesValues(rows: ChartDataRow[], areas: AreaConfig[], highlightedAreas: Set<string>): Array<number | null> {
    const drawn = activeAreas(areas, highlightedAreas);
    const bars = drawn.filter(area => area.type === 'bar');
    const keys = (bars.length > 0 ? bars : drawn).map(area => area.key);
    return rows.map(row => {
        const values = keys.map(key => finiteValue(row, key)).filter((value): value is number => value !== null);
        return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0);
    });
}

/** Points in a 0..100 box (y grows downwards); `null` marks rows without a value. */
export function brushSparklinePoints(values: Array<number | null>): Array<SparklinePoint | null> {
    const finite = values.filter((value): value is number => value !== null);
    if (finite.length === 0) return values.map(() => null);
    const min = Math.min(...finite);
    const max = Math.max(...finite);
    const lastIndex = Math.max(1, values.length - 1);
    return values.map((value, index) => {
        if (value === null) return null;
        const ratio = max === min ? 0.5 : (value - min) / (max - min);
        return { x: (index / lastIndex) * 100, y: 100 - ratio * 100 };
    });
}

export const BRUSH_COMMIT_DELAY_MS = 200;

export function sameBrushRange(a: BrushRange, b: BrushRange): boolean {
    return a[0] === b[0] && a[1] === b[1];
}

/** A pending drag is dropped when the view changes, even if the new view stores the same numeric range. */
export function brushRangeChangedExternally(previous: { viewKey: string; range: BrushRange }, next: { viewKey: string; range: BrushRange }): boolean {
    return previous.viewKey !== next.viewKey || !sameBrushRange(previous.range, next.range);
}

/** Holds back chart updates while the brush is dragged: commits after a still pause, at once on release, or never once cancelled. */
export function createBrushCommitScheduler(commit: (range: BrushRange) => void) {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cancel = () => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
    };
    return {
        schedule(range: BrushRange) {
            cancel();
            timer = setTimeout(() => {
                timer = null;
                commit(range);
            }, BRUSH_COMMIT_DELAY_MS);
        },
        flush(range: BrushRange) {
            cancel();
            commit(range);
        },
        cancel,
    };
}
