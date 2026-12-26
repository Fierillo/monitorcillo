import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRUSH_COMMIT_DELAY_MS, createBrushCommitScheduler } from '../components/chart/range-brush';

describe('range brush commit scheduler', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('waits until the drag has been still for the delay before committing', () => {
        const commit = vi.fn();
        const scheduler = createBrushCommitScheduler(commit);

        scheduler.schedule([2, 8]);
        vi.advanceTimersByTime(BRUSH_COMMIT_DELAY_MS - 1);
        expect(commit).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(commit).toHaveBeenCalledExactlyOnceWith([2, 8]);
    });

    it('restarts the wait every time the dragged range changes', () => {
        const commit = vi.fn();
        const scheduler = createBrushCommitScheduler(commit);

        scheduler.schedule([2, 8]);
        vi.advanceTimersByTime(150);
        scheduler.schedule([3, 8]);
        vi.advanceTimersByTime(150);
        expect(commit).not.toHaveBeenCalled();

        vi.advanceTimersByTime(50);
        expect(commit).toHaveBeenCalledExactlyOnceWith([3, 8]);
    });

    it('commits at once on release and drops the pending wait', () => {
        const commit = vi.fn();
        const scheduler = createBrushCommitScheduler(commit);

        scheduler.schedule([2, 8]);
        scheduler.flush([4, 9]);
        expect(commit).toHaveBeenCalledExactlyOnceWith([4, 9]);

        vi.advanceTimersByTime(BRUSH_COMMIT_DELAY_MS * 2);
        expect(commit).toHaveBeenCalledTimes(1);
    });

    it('never commits a cancelled range', () => {
        const commit = vi.fn();
        const scheduler = createBrushCommitScheduler(commit);

        scheduler.schedule([2, 8]);
        scheduler.cancel();
        vi.advanceTimersByTime(BRUSH_COMMIT_DELAY_MS * 2);

        expect(commit).not.toHaveBeenCalled();
    });

    it('does nothing when released or cancelled without a pending range', () => {
        const commit = vi.fn();
        const scheduler = createBrushCommitScheduler(commit);

        scheduler.cancel();
        scheduler.flush([1, 2]);

        expect(commit).toHaveBeenCalledExactlyOnceWith([1, 2]);
    });
});
