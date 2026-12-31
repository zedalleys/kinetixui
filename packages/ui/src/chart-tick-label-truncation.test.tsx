/**
 * `truncateTickLabel` — the answer to a category axis that goes blank at 200% text.
 *
 * MEASURED DEFECT (Chromium 158, 30-character labels, receipts in
 * /mnt/project-files/m5.51-overnight/charts/receipts/c3-tick-labels.txt):
 *
 *   width   text    labels rendered
 *   390px   100%    2
 *   390px   200%    0     <- the whole category axis is unlabelled
 *   320px   200%    0
 *
 * The cause is not a bug. `ChartContainer` sets `text-xs` (`0.75rem`) and the
 * SVG tick text inherits it, so at 200% text the labels really do double in
 * width — which is what the setting is for. Recharts then hides every label
 * that would collide, and none fit. Measured alternatives that do NOT work:
 * `interval="preserveStartEnd"` still yields 0, so Recharts' first-and-last
 * guarantee does not survive this case; `interval={0}` and a -45 degree
 * rotation render labels that overlap each other and spill outside the chart
 * surface. Shrinking the tick font would fight the user's text size.
 *
 * With this formatter at a cap of 12 the same three cases render 4 / 2 / 2
 * labels, none overlapping, none spilling, all 12 marks untouched. Those counts
 * need layout and are therefore measured in the browser, not here. This file
 * pins the pure function, which is where the correctness lives.
 *
 * ENVIRONMENT: jsdom. No layout is performed and none is needed.
 */
import { describe, it, expect } from "vitest";
import { truncateTickLabel } from "./components/chart";

const LONG = "Northern irrigation zone 1 AM";

describe("truncateTickLabel", () => {
  it("leaves a label that already fits exactly as it is", () => {
    const t = truncateTickLabel(12);
    expect(t("Mon")).toBe("Mon");
    expect(t("123456789012")).toBe("123456789012"); // exactly at the cap
  });

  it("truncates to the cap, counting the ellipsis", () => {
    const out = truncateTickLabel(12)(LONG);
    expect(out).toBe("Northern ir…");
    expect([...out]).toHaveLength(12);
  });

  it("keeps the side the caller asks for, because that is what tells categories apart", () => {
    // Measured: with these labels a cap of 12 keeping the START renders three
    // ticks that all read "Northern ir…" — 1 distinct label out of 3. Keeping
    // the END gives 3 of 3, because the zone number is the distinguishing part.
    expect(truncateTickLabel(12)(LONG)).toBe("Northern ir…");
    expect(truncateTickLabel(12, { keep: "end" })(LONG)).toBe("…n zone 1 AM");
    expect([...truncateTickLabel(12, { keep: "end" })(LONG)]).toHaveLength(12);
  });

  it("never splits a grapheme cluster", () => {
    const family = "👩‍👩‍👧‍👦"; // one cluster, seven code points
    const out = truncateTickLabel(4)(family.repeat(5));
    expect(out).toBe(family.repeat(3) + "…");
    // the naive version of this function would cut mid-cluster and emit
    // lone zero-width joiners
    expect(out).not.toContain("‍…");
  });

  it("truncates Arabic by grapheme too", () => {
    const ar = "منطقة الري الشمالية";
    const out = truncateTickLabel(5)(ar);
    expect([...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(out)]).toHaveLength(5);
    expect(out.endsWith("…")).toBe(true);
    expect(ar.startsWith(out.slice(0, -1))).toBe(true); // a real prefix, not mangled
  });

  it("keeps Arabic combining marks attached to their letter", () => {
    // The previous assertion does NOT prove grapheme safety for Arabic: every
    // letter in that string is a single UTF-16 code unit, so code-unit slicing
    // would pass it. A negative control showed exactly that — breaking the
    // segmenter failed only the emoji arm. Vowelled Arabic is the real case: a
    // letter plus its harakat is several code units and one grapheme, and
    // slicing by code unit strands the mark on the ellipsis.
    const vowelled = "مَنْطِقَةُ"; // 5 letters, each carrying a diacritic
    const out = truncateTickLabel(3)(vowelled);
    const clusters = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(out)];
    expect(clusters).toHaveLength(3);
    // no cluster of the output may be a bare combining mark
    const COMBINING = /^[\u064B-\u065F\u0670]+$/;
    for (const c of clusters) expect(COMBINING.test(c.segment)).toBe(false);
    expect(vowelled.startsWith(out.slice(0, -1))).toBe(true);
  });

  it("puts the ellipsis on the leading side when the end is kept", () => {
    const out = truncateTickLabel(6, { keep: "end" })(LONG);
    expect(out.startsWith("…")).toBe(true);
    expect(LONG.endsWith(out.slice(1))).toBe(true); // a real suffix
  });

  it("trims the whitespace truncation would otherwise leave against the ellipsis", () => {
    // the trim applies where the cut LANDS on whitespace, so the ellipsis does
    // not sit a space away from the text; interior spacing is left alone
    expect(truncateTickLabel(10)("Northern  irrigation")).toBe("Northern…");
    expect(truncateTickLabel(6, { keep: "end" })("irrigation zone")).toBe("…zone");
    expect(truncateTickLabel(10, { keep: "end" })("irrigation  zone")).toBe("…ion  zone");
  });

  it("renders an absent label as empty rather than as \"null\"", () => {
    const t = truncateTickLabel(12);
    expect(t(null)).toBe("");
    expect(t(undefined)).toBe("");
  });

  it("accepts a custom ellipsis", () => {
    expect(truncateTickLabel(6, { ellipsis: ".." })(LONG)).toBe("North..");
  });

  it("rejects a cap that cannot hold anything but the ellipsis", () => {
    expect(() => truncateTickLabel(1)).toThrow(RangeError);
    expect(() => truncateTickLabel(0)).toThrow(RangeError);
    expect(() => truncateTickLabel(-3)).toThrow(RangeError);
    expect(() => truncateTickLabel(2.5)).toThrow(RangeError);
    expect(() => truncateTickLabel(2)).not.toThrow();
  });

  it("changes no number — it is a label formatter and nothing else", () => {
    // guards against anyone making this "helpful" with values later
    expect(truncateTickLabel(12)(0)).toBe("0");
    expect(truncateTickLabel(12)(-4.5)).toBe("-4.5");
    expect(truncateTickLabel(4)(123456789)).toBe("123…");
  });
});
