import { describe, expect, it } from 'vitest';
import { addDays, calendarMonth, civil, isLeapYear, monthLength, moveMonth, ordinal, presentationDate, shiftMonth, weekday } from './calendar-date';
describe('Gregorian civil-date integrity', () => {
    it('rejects malformed, impossible and unsupported dates without normalization', () => {
        for (const date of ['', '2026-2-03', '2026-02-30', '1900-02-29', '2100-02-29', '0000-01-01', '10000-01-01', '2026-13-01', '2026-01-00', '2026-01-01T00:00Z', ' 2026-01-01'])
            expect(() => civil(date), date).toThrow(RangeError);
        for (const month of ['2026-1', '2026-00', '0000-01'])
            expect(() => calendarMonth(month)).toThrow(RangeError);
        expect(civil('0001-01-01')).toEqual({ year: 1, month: 1, day: 1 });
        expect(civil('9999-12-31').year).toBe(9999);
    });
    it('implements century leap rules and deterministic month/year boundaries', () => {
        expect(isLeapYear(2000)).toBe(true);
        expect(isLeapYear(1900)).toBe(false);
        expect(isLeapYear(2100)).toBe(false);
        expect(monthLength(2024, 2)).toBe(29);
        expect(monthLength(2026, 2)).toBe(28);
        expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
        expect(addDays('2024-02-29', 1)).toBe('2024-03-01');
        expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
        expect(addDays('0001-01-01', -1)).toBeNull();
        expect(addDays('9999-12-31', 1)).toBeNull();
    });
    it('clamps month focus movement deliberately and never changes a selected value', () => {
        expect(moveMonth('2026-01-31', 1)).toBe('2026-02-28');
        expect(moveMonth('2024-03-31', -1)).toBe('2024-02-29');
        expect(shiftMonth('2026-12', 1)).toBe('2027-01');
        expect(shiftMonth('2026-01', -1)).toBe('2025-12');
        expect(shiftMonth('9999-12', 1)).toBeNull();
        expect(weekday('2026-11-29')).toBe(0);
        expect(weekday('0001-01-01')).toBe(1);
    });
    it('round-trips representative boundaries throughout the supported range', () => {
        for (const year of [1, 4, 99, 100, 400, 1600, 1900, 2000, 2024, 2026, 2100, 9998])
            for (let month = 1; month <= 12; month++) {
                const first = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`, last = addDays(first, monthLength(year, month) - 1)!;
                expect(addDays(last, -(monthLength(year, month) - 1))).toBe(first);
                expect(ordinal(last) - ordinal(first)).toBe(monthLength(year, month) - 1);
            }
    });
    it('uses UTC only for localized presentation, including years below 100', () => {
        expect(presentationDate('0001-01-01').getUTCFullYear()).toBe(1);
        expect(new Intl.DateTimeFormat('en-CA', { calendar: 'gregory', timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(presentationDate('2026-03-08'))).toBe('2026-03-08');
    });
});
