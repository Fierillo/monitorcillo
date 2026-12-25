import type { ChartSeriesClickEvent } from '@/types/chart';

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
