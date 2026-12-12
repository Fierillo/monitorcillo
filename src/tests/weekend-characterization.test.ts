import { describe, expect, it } from 'vitest';
import { getNextWorkingDate } from '../app/admin/admin-utils';
import { CATALOG_INDICATOR_SPECS } from '../lib/catalog/specs';
import { nextBusinessDay } from '../lib/normalize/dates';

describe('getNextWorkingDate (admin, local civil date + own holidays)', () => {
    it('skips Saturday and Sunday', () => {
        expect(getNextWorkingDate('19 NOV 26')).toBe('20 NOV 26'); // Thursday -> Friday
        expect(getNextWorkingDate('20 NOV 26')).toBe('23 NOV 26'); // Friday -> Monday
        expect(getNextWorkingDate('21 NOV 26')).toBe('23 NOV 26'); // Saturday -> Monday
        expect(getNextWorkingDate('22 NOV 26')).toBe('23 NOV 26'); // Sunday -> Monday
    });

    it('skips the admin Carnival holidays only in 2026', () => {
        expect(getNextWorkingDate('13 FEB 26')).toBe('18 FEB 26'); // Friday, then weekend + 16-17 Feb
        expect(getNextWorkingDate('15 FEB 26')).toBe('18 FEB 26');
        expect(getNextWorkingDate('16 FEB 26')).toBe('18 FEB 26');
        expect(getNextWorkingDate('17 FEB 26')).toBe('18 FEB 26');
        expect(getNextWorkingDate('18 FEB 26')).toBe('19 FEB 26');
        expect(getNextWorkingDate('13 FEB 25')).toBe('14 FEB 25'); // Thursday; 16-17 Feb are not holidays in 2025
        expect(getNextWorkingDate('13 FEB 27')).toBe('15 FEB 27'); // Saturday; 16-17 Feb are not holidays in 2027
    });

    it('parses the admin fecha format, including year defaults and SEP', () => {
        expect(getNextWorkingDate('20 NOV')).toBe('23 NOV 26');
        expect(getNextWorkingDate('20 NOV 2026')).toBe('23 NOV 26');
        expect(getNextWorkingDate('11 SEP 26')).toBe('14 SEPT 26');
        expect(getNextWorkingDate('')).toBe('');
        expect(getNextWorkingDate('foo')).toBe('');
    });
});

describe('nextBusinessDay (UTC civil date, no holidays)', () => {
    it('skips Saturday and Sunday and does not skip Carnival', () => {
        expect(nextBusinessDay('2026-11-19')).toBe('2026-11-20');
        expect(nextBusinessDay('2026-11-20')).toBe('2026-11-23');
        expect(nextBusinessDay('2026-11-21')).toBe('2026-11-23');
        expect(nextBusinessDay('2026-11-22')).toBe('2026-11-23');
        expect(nextBusinessDay('2026-02-13')).toBe('2026-02-16'); // Monday 16 Feb 2026 is a Carnival holiday for admin only
        expect(nextBusinessDay('2026-12-31')).toBe('2027-01-01');
    });

    it('is the next expected date of bma and emision', () => {
        expect(CATALOG_INDICATOR_SPECS.emision.getNextExpectedDate).toBe(nextBusinessDay);
        expect(CATALOG_INDICATOR_SPECS.bma.getNextExpectedDate).toBe(nextBusinessDay);
        expect(CATALOG_INDICATOR_SPECS.bma.getNextExpectedDate('2026-11-20')).toBe('2026-11-23');
    });
});
