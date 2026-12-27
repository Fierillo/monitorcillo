import type { AreaConfig, ChartSeriesClickEvent } from '@/types/chart';

/** Series the legend leaves drawn: all of them when nothing is highlighted. */
export function activeAreas(areas: AreaConfig[], highlightedAreas: Set<string>): AreaConfig[] {
    if (highlightedAreas.size === 0) return areas;
    return areas.filter(area => highlightedAreas.has(area.legendKey || area.key));
}

export function handleSeriesCtrlClick(event: ChartSeriesClickEvent | undefined, onCtrlClick: () => void): boolean {
    if (!event?.ctrlKey) return false;
    event.stopPropagation?.();
    onCtrlClick();
    return true;
}

export function hideSeries(highlighted: Set<string>, key: string, allKeys: string[]): Set<string> {
    const visible = highlighted.size === 0 ? new Set(allKeys) : highlighted;
    if (!visible.has(key) || visible.size === 1) return highlighted;
    const next = new Set(visible);
    next.delete(key);
    return next;
}
