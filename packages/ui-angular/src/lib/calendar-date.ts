/** Gregorian civil dates, not instants. Runtime boundaries reject malformed/impossible values. */
export type KxCivilDate = string;
export type KxCalendarMonth = string;
export interface CivilParts {
    year: number;
    month: number;
    day: number;
}
export const isLeapYear = (year: number): boolean => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
export function monthLength(year: number, month: number): number {
    return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!;
}
export function civil(value: string): CivilParts {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        throw new RangeError('Calendar requires YYYY-MM-DD');
    const [year, month, day] = value.split('-').map(Number) as [
        number,
        number,
        number
    ];
    if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > monthLength(year, month))
        throw new RangeError('Invalid Gregorian civil date');
    return { year, month, day };
}
export function calendarMonth(value: string): KxCalendarMonth {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value))
        throw new RangeError('Calendar requires YYYY-MM');
    civil(value + '-01');
    return value;
}
export function civilString(year: number, month: number, day: number): KxCivilDate {
    const value = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    civil(value);
    return value;
}
function beforeYear(year: number): number { const y = year - 1; return 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400); }
export function ordinal(value: KxCivilDate): number {
    const p = civil(value);
    let days = beforeYear(p.year) + p.day - 1;
    for (let m = 1; m < p.month; m++)
        days += monthLength(p.year, m);
    return days;
}
export function weekday(value: KxCivilDate): number { return (ordinal(value) + 1) % 7; }
export function addDays(value: KxCivilDate, amount: number): KxCivilDate | null {
    const target = ordinal(value) + amount;
    if (!Number.isInteger(amount) || target < 0 || target > ordinal('9999-12-31'))
        return null;
    let low = 1, high = 9999;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (beforeYear(mid) <= target)
            low = mid;
        else
            high = mid - 1;
    }
    let day = target - beforeYear(low), month = 1;
    while (day >= monthLength(low, month)) {
        day -= monthLength(low, month);
        month++;
    }
    return civilString(low, month, day + 1);
}
export function shiftMonth(value: KxCalendarMonth, delta: number): KxCalendarMonth | null {
    calendarMonth(value);
    const [y, m] = value.split('-').map(Number) as [
        number,
        number
    ];
    const target = (y - 1) * 12 + m - 1 + delta;
    if (!Number.isInteger(delta) || target < 0 || target >= 9999 * 12)
        return null;
    return `${String(Math.floor(target / 12) + 1).padStart(4, '0')}-${String(target % 12 + 1).padStart(2, '0')}`;
}
export function moveMonth(value: KxCivilDate, delta: number): KxCivilDate | null {
    const p = civil(value), month = shiftMonth(value.slice(0, 7), delta);
    if (!month)
        return null;
    const [y, m] = month.split('-').map(Number) as [
        number,
        number
    ];
    return civilString(y, m, Math.min(p.day, monthLength(y, m)));
}
/** Date is used only for Intl presentation, always at explicit UTC and with no Date-only parsing. */
export function presentationDate(value: KxCivilDate): Date {
    const p = civil(value), date = new Date(0);
    date.setUTCFullYear(p.year, p.month - 1, p.day);
    date.setUTCHours(12, 0, 0, 0);
    return date;
}
