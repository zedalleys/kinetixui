/**
 * calendar-date.test.mjs — the predicate that decides whether a recorded release date names a day.
 *
 * WHY THIS FILE EXISTS
 *
 * The calendar check was added to check-activated-dates.mjs to close a fail-open: a WELL-FORMED but
 * impossible date used to count as compared evidence, because the predicate was the shape regex
 * `/^\d{4}-\d{2}-\d{2}$/` and two equal impossible strings compare equal. The fifteen tests that
 * shipped alongside that fix pass with the predicate reverted to the shape regex — measured. So the
 * suite could not fail on the defect the fix exists to catch, and nothing in the repository
 * referenced the predicate except the gate itself.
 *
 * The two normalising traps are the reason the round trip is written the way it is, and each has a
 * case here. `new Date("2026-02-30")` is 2 March and `Date.UTC(2026, 12, 26)` is January 2027: a
 * predicate that constructed a date and merely checked it was valid would accept both, having
 * silently corrected them. A gate that accepts a corrected value has not detected anything.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { DATE_SHAPE, isCalendarDate } from "../calendar-date.mjs";

/** Each row is [input, expected, why it is in the list]. */
const CASES = [
  ["2026-12-26", true, "an ordinary day"],
  ["2024-02-29", true, "29 February in a leap year"],
  ["2000-02-29", true, "a century divisible by 400 IS a leap year"],
  ["2026-01-01", true, "the first day of a year"],
  ["2026-12-31", true, "the last day of a year"],

  ["2026-02-30", false, "30 February: new Date(...) silently becomes 2 March"],
  ["2026-13-26", false, "month 13: Date.UTC(y, 12, d) silently becomes January of the next year"],
  ["2025-02-29", false, "29 February in a NON-leap year"],
  ["1900-02-29", false, "a century NOT divisible by 400 is not a leap year"],
  ["2026-04-31", false, "31 April: the month has thirty days"],
  ["2026-06-31", false, "31 June: the month has thirty days"],
  ["2026-09-31", false, "31 September: the month has thirty days"],
  ["2026-11-31", false, "31 November: the month has thirty days"],
  ["2026-00-10", false, "month 0"],
  ["2026-12-00", false, "day 0"],
  ["2026-12-32", false, "day 32, past every month"],

  ["26-12-26", false, "a two-digit year is not the written shape"],
  ["2026-1-26", false, "an unpadded month is not the written shape"],
  ["2026-12-26 ", false, "a trailing space is not the written shape"],
  ["2026-12-26T00:00:00Z", false, "a timestamp is not a date"],
  ["", false, "the empty string"],
];

test("a date is accepted only when it names a day that exists", () => {
  for (const [input, expected, why] of CASES) {
    assert.equal(isCalendarDate(input), expected, `${JSON.stringify(input)} — ${why}`);
  }
});

test("the impossible dates that defeat a shape-only predicate are rejected", () => {
  // These are the rows that a shape regex would ACCEPT. If the predicate is ever reverted to the
  // shape it replaced, this is the assertion that fails, and its message says which value and why.
  const shapedButImpossible = CASES.filter(([v, ok]) => !ok && DATE_SHAPE.test(v));
  assert.ok(
    shapedButImpossible.length >= 8,
    `the list must keep enough well-formed impossible dates to be a real control; it has ${shapedButImpossible.length}`,
  );
  for (const [input, , why] of shapedButImpossible) {
    assert.equal(isCalendarDate(input), false, `a shape-only predicate would accept ${JSON.stringify(input)} — ${why}`);
  }
});

test("a non-string is not a date", () => {
  for (const value of [null, undefined, 20261226, new Date(), {}, [], ["2026-12-26"]]) {
    assert.equal(isCalendarDate(value), false, `${String(value)} is not a date string`);
  }
});

test("rejection is not correction: an impossible date is never normalised into a valid one", () => {
  // The failure this guards against is a predicate that constructs the date, finds it valid after
  // the engine has corrected it, and returns true. Here the correction is shown to happen, so the
  // round trip is doing the work rather than Date validity.
  assert.equal(new Date("2026-02-30").getUTCMonth(), 2, "2026-02-30 really does normalise to March");
  assert.equal(new Date(Date.UTC(2026, 12, 26)).getUTCFullYear(), 2027, "month 12 really does roll into 2027");
  assert.equal(isCalendarDate("2026-02-30"), false);
  assert.equal(isCalendarDate("2026-13-26"), false);
});
