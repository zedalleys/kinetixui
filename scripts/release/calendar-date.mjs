/** Whether a string names a day that exists on the calendar.
 *
 * `check-activated-dates.mjs` compares a release's recorded date against the baseline's and counts
 * the comparison as evidence that an immutable date was not changed. The shape `YYYY-MM-DD` is
 * necessary but NOT sufficient for that: `2026-13-26` and `2026-02-30` match it and name no day,
 * so two equal impossible strings used to compare equal and earn immutability credit for a date
 * that was never a date.
 *
 * The check constructs the day and requires it to read back as the SAME fields. That rejects
 * without normalising, which is the whole point — `new Date("2026-02-30")` silently becomes
 * 2 March and `Date.UTC(2026, 12, 26)` silently becomes January 2027. A gate that accepts a
 * corrected value has not detected anything.
 *
 * It lives in its own module so it can be tested. In the gate it was a local function, and the
 * fifteen tests that shipped beside it passed with the predicate reverted to the shape regex it
 * replaced — the suite could not fail on the defect the gate exists to catch.
 */

/** The written shape. Exported because an error message distinguishes "not a date at all" from
 *  "well-formed and names no day", and that distinction needs the same regex. */
export const DATE_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDate(value) {
  if (typeof value !== "string") return false;
  const m = DATE_SHAPE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const utc = new Date(Date.UTC(y, mo - 1, d));
  // Round trip: any month-length or leap-year violation lands on a different day than it names.
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === mo - 1 && utc.getUTCDate() === d;
}
