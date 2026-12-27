import { useMemo } from 'react';
import type { AreaConfig, ChartAxisDomain, ChartDataRow, ChartReferenceLine } from '@/types/chart';
import { resolveLeftAxisDomain, withCumulativeLines } from './utils';
import { UI_COLORS } from '@/lib/theme/colors';

const REBASE_REFERENCE_LINE: ChartReferenceLine = { value: 100, color: UI_COLORS.imperialGold, dash: [6, 4], foreground: true, outlineColor: UI_COLORS.black };

export function clampChartRange(range: [number, number] | undefined, maxIndex: number): [number, number] {
    if (!range) return [0, maxIndex];
    const start = Math.min(Math.max(0, range[0]), maxIndex);
    const end = Math.min(Math.max(range[1], start), maxIndex);
    if (maxIndex < 1 || end > start) return [start, end];
    return end < maxIndex ? [start, start + 1] : [end - 1, end];
}

function chartRowSortKey(row: ChartDataRow): string {
    if (typeof row?.iso_fecha === 'string' && row.iso_fecha) return row.iso_fecha;
    if (typeof row?.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.fecha)) return row.fecha;
    return '';
}

type CompositeChartDataInput = {
    sourceData: ChartDataRow[];
    activeAreas: AreaConfig[];
    rebaseable: boolean;
    baseDate: string | undefined;
    defaultBaseDate: string | undefined;
    highlightedKeys: Set<string> | undefined;
    storedRange: [number, number] | undefined;
    leftYAxisDomain: ChartAxisDomain | undefined;
    configuredReferenceLines: ChartReferenceLine[];
};

/**
 * Chart rows, legend selection, visible range, left axis domain and reference lines, each derived once per
 * real input change (the axis ones from the memoized rows, selection and rebase state). React Compiler skips
 * IndicatorCompositeView (try/finally in the download handler), so without this every render
 * handed Recharts new arrays, maps and sets.
 */
export function useCompositeChartData({ sourceData, activeAreas, rebaseable, baseDate, defaultBaseDate, highlightedKeys, storedRange, leftYAxisDomain, configuredReferenceLines }: CompositeChartDataInput) {
    const validBaseRows = useMemo(() => rebaseable
        ? sourceData.filter(row => typeof row.iso_fecha === 'string' && activeAreas.every(area => {
            const value = row[area.key];
            return typeof value === 'number' && Number.isFinite(value) && value !== 0;
        }))
        : [], [rebaseable, sourceData, activeAreas]);
    const effectiveBaseRow = validBaseRows.find(row => row.iso_fecha === baseDate)
        ?? validBaseRows.find(row => row.iso_fecha === defaultBaseDate)
        ?? validBaseRows[0];
    const effectiveBaseDate = typeof effectiveBaseRow?.iso_fecha === 'string' ? effectiveBaseRow.iso_fecha : null;
    const activeData = useMemo(() => rebaseable && effectiveBaseRow
        ? sourceData.map(row => ({
            ...row,
            ...Object.fromEntries(activeAreas.map(area => {
                const value = row[area.key];
                const baseValue = effectiveBaseRow[area.key];
                return [area.key, typeof value === 'number' && typeof baseValue === 'number' && baseValue !== 0 ? value / baseValue * 100 : null];
            })),
        }))
        : sourceData, [rebaseable, effectiveBaseRow, sourceData, activeAreas]);
    const validAreaKeys = useMemo(() => new Set(activeAreas.map(area => area.legendKey || area.key)), [activeAreas]);
    // The caller rebuilds the stored selection as a new Set on every render; key it by its contents.
    const highlightedKey = [...(highlightedKeys ?? [])].filter(key => validAreaKeys.has(key)).sort().join('\n');
    const highlightedAreas = useMemo(() => new Set(highlightedKey ? highlightedKey.split('\n') : []), [highlightedKey]);
    const sortedData = useMemo(
        () => withCumulativeLines([...activeData].sort((a, b) => chartRowSortKey(a).localeCompare(chartRowSortKey(b))), activeAreas, highlightedAreas),
        [activeData, activeAreas, highlightedAreas],
    );
    const xAxisKey: 'iso_fecha' | 'fecha' = sortedData.every((row) => typeof row?.iso_fecha === 'string' && row.iso_fecha) ? 'iso_fecha' : 'fecha';
    const labelByXAxisValue = useMemo(() => new Map(sortedData
        .filter(row => row?.[xAxisKey] != null && row?.fecha != null)
        .map(row => [String(row[xAxisKey]), String(row.fecha)])), [sortedData, xAxisKey]);

    const isRebased = Boolean(rebaseable && effectiveBaseDate);
    const referenceLines = useMemo(() => isRebased ? [...configuredReferenceLines, REBASE_REFERENCE_LINE] : configuredReferenceLines, [isRebased, configuredReferenceLines]);
    const maxIndex = Math.max(0, sortedData.length - 1);
    const [rangeStart, rangeEnd] = clampChartRange(storedRange, maxIndex);
    const visibleData = useMemo(() => sortedData.slice(rangeStart, rangeEnd + 1), [sortedData, rangeStart, rangeEnd]);
    const leftAxisDomain = useMemo(
        () => resolveLeftAxisDomain(leftYAxisDomain, visibleData, activeAreas, highlightedAreas, referenceLines),
        [leftYAxisDomain, visibleData, activeAreas, highlightedAreas, referenceLines],
    );

    return { validBaseRows, effectiveBaseDate, validAreaKeys, highlightedAreas, sortedData, xAxisKey, labelByXAxisValue, referenceLines, rangeStart, rangeEnd, visibleData, leftAxisDomain };
}
