import { describe, expect, it } from 'vitest';
import { isWeekend } from '../lib/normalize/dates';

describe('isWeekend', () => {
    it('treats Saturday and Sunday as weekend, other days as weekdays', () => {
        expect(isWeekend('2026-11-20')).toBe(false); // Friday
        expect(isWeekend('2026-11-21')).toBe(true);  // Saturday
        expect(isWeekend('2026-11-22')).toBe(true);  // Sunday
        expect(isWeekend('2026-11-23')).toBe(false); // Monday
    });

    it('uses the UTC civil date at noon so America/Buenos_Aires midnight UTC does not shift the weekday', () => {
        // Midnight UTC of Saturday 21 Nov is still Friday evening in America/Buenos_Aires;
        // noon UTC stays on Saturday everywhere.
        const weekdayAtUtcMidnightInArgentina = new Date('2026-11-21T00:00:00Z').toLocaleString('en-US', {
            weekday: 'short',
            timeZone: 'America/Buenos_Aires',
        });
        expect(weekdayAtUtcMidnightInArgentina).toBe('Fri');
        expect(new Date('2026-11-21T12:00:00Z').getUTCDay()).toBe(6);
        expect(isWeekend('2026-11-21')).toBe(true);
    });

    it('returns false for invalid input', () => {
        expect(isWeekend('')).toBe(false);
        expect(isWeekend('21 NOV 26')).toBe(false);
        expect(isWeekend('2026-13-40')).toBe(false);
    });
});
