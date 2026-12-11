/**
 * `planCategoryAxis` — the adaptive category-axis ladder.
 *
 * MEASURED DEFECT this answers (Chromium 158, receipts in
 * /mnt/project-files/m5.52-overnight/charts/evidence/baseline.txt). At 488171ca
 * a 12-category axis with 30-character labels renders:
 *
 *   width   text    x labels   x tick groups
 *   1024px  100%    4          4
 *   320px   100%    1          1
 *   320px   200%    0          0      <- the x axis is GONE
 *   390px   200%    0          0
 *
 * Recharts does not merely hide the colliding label, it removes the whole tick
 * group, so at narrow widths and large text the axis keeps its line and loses
 * every mark. The 12 bars and the y axis are untouched throughout, which is
 * what makes it a labelling defect and not a scaling one.
 *
 * WHAT IS TESTED HERE is the pure planner: which rung of the owner's ladder is
 * chosen, and the invariants that must hold on every rung. The rendered label
 * counts, overlap and spill need real layout and are measured in the browser —
 * `evidence/candidate.txt` carries those, with all 96 matrix cells free of
 * overlap and spill and never fewer than two labels.
 *
 * FOUR MODELLING ERRORS were found by measurement while this was built, and
 * each one has a test below so it cannot come back:
 *   1. the budget used the container's width, not the plot's (five labels
 *      collided at 1008px);
 *   2. two labels sized for a nominal step overlapped because the appended last
 *      index sat closer than a step to its neighbour;
 *   3. an edge label anchored with `text-anchor` moved to the wrong side under
 *      `dir="rtl"` and every RTL cell spilled;
 *   4. one width-per-character constant cannot serve both "WWW" (1.01 of the
 *      font size, measured) and "lili" (0.24), so text is measured where it can
 *      be and the constant is only the fallback.
 *
 * ENVIRONMENT: jsdom, no layout. The planner is pure and takes its measurement
 * as an argument, which is exactly why it is testable here.
 */
import { describe, it, expect } from "vitest";
import { planCategoryAxis, plannedTickIndices, truncateTickLabel, truncateForAxis, DEFAULT_AXIS_LABELS } from "./components/chart";

/** A deterministic stand-in for text metrics: every character is 10px wide. */
const measure = (text: string) => text.length * 10;
const labels = (n: number, len: number) =>
  Array.from({ length: n }, (_, i) => `${String(i).padStart(2, "0")}`.padEnd(len, "x"));

describe("plannedTickIndices", () => {
  it("labels both ends", () => {
    const got = plannedTickIndices(12, 4);
    expect(got[0]).toBe(0);
    expect(got.at(-1)).toBe(11);
  });

  it("never leaves a gap smaller than the step, which is what made two labels overlap", () => {
    // 12 categories, step 4: the naive 0,4,8,11 has an 8->11 gap of THREE.
    // 10 categories, step 4: the naive 0,4,8,9 has an 8->9 gap of ONE.
    for (const count of [5, 7, 9, 10, 11, 12, 13, 24, 36]) {
      for (let step = 1; step <= count - 1; step += 1) {
        const idx = plannedTickIndices(count, step);
        for (let i = 1; i < idx.length; i += 1) {
          expect(
            idx[i]! - idx[i - 1]!,
            `count=${count} step=${step} indices=${idx.join(",")}`,
          ).toBeGreaterThanOrEqual(step);
        }
      }
    }
  });

  it("degenerates safely", () => {
    expect(plannedTickIndices(0, 3)).toEqual([]);
    expect(plannedTickIndices(1, 3)).toEqual([0]);
    expect(plannedTickIndices(2, 1)).toEqual([0, 1]);
  });
});

describe("the ladder picks the highest rung that fits", () => {
  it("rung 1: leaves every label alone when there is room", () => {
    const plan = planCategoryAxis({ width: 1200, labels: labels(6, 3), fontSize: 12, numeric: false, measure });
    expect(plan).toEqual({
      rung: 1,
      step: 1,
      maxGraphemes: null,
      lines: 1,
      shown: 6,
      orientation: "horizontal",
      crossWidth: null,
      keep: "start",
    });
  });

  it("rung 2: labels fewer ticks before it touches a single character", () => {
    const plan = planCategoryAxis({ width: 400, labels: labels(12, 5), fontSize: 12, numeric: false, measure });
    expect(plan.rung).toBe(2);
    expect(plan.maxGraphemes).toBeNull();
    expect(plan.step).toBeGreaterThan(1);
  });

  it("rung 3: wraps a breakable label rather than cutting it", () => {
    // Density alone cannot reach this: even at the coarsest step two 30-wide
    // labels need 600px of the 519px two-label budget. Wrapped in half they
    // need 300px and fit, so the ladder stops at rung 3 instead of truncating.
    // An earlier version of this test used 14-character labels and reached
    // rung 2, which was the ladder working, not failing.
    const plan = planCategoryAxis({
      width: 600,
      labels: Array.from({ length: 8 }, (_, i) => `Northernmost zone ${i} reading`),
      fontSize: 12,
      numeric: false,
      measure,
    });
    expect(plan.rung).toBe(3);
    expect(plan.lines).toBe(2);
    expect(plan.maxGraphemes).toBeNull();
  });

  it("rung 4: truncates only when a label cannot be wrapped either", () => {
    const plan = planCategoryAxis({
      width: 300,
      labels: Array.from({ length: 10 }, (_, i) => `Unbreakablelabel${i}`),
      fontSize: 12,
      numeric: false,
      measure,
    });
    expect(plan.rung).toBe(4);
    expect(plan.maxGraphemes).not.toBeNull();
    expect(plan.maxGraphemes!).toBeGreaterThanOrEqual(4);
  });

  it("will not cut a label below four characters however little room there is", () => {
    // At 80px the honest cap is 3 and the floor lifts it to 4. The fixture
    // above never reached the floor — its natural cap was already above it, so
    // a negative control that deleted the floor left the suite green. This is
    // the width where the floor is the only thing holding.
    for (const width of [40, 60, 80, 100]) {
      const plan = planCategoryAxis({
        width,
        labels: Array.from({ length: 12 }, (_, i) => `Unbreakablelabel${i}`),
        fontSize: 12,
        numeric: false,
        measure,
      });
      expect(plan.maxGraphemes, `at ${width}px`).toBeGreaterThanOrEqual(4);
    }
  });
});

describe("a vertical category axis, which is a horizontal bar chart", () => {
  // MEASURED GAP (M5.53 E2): adaptive was inert in all 60 horizontal-bar cells
  // of the 240-case matrix, because only an XAxis was recognised as a category
  // axis. The labels overlapped by 29px of a 51px box at 1024px / 100% text.
  //
  // The constraint is also a different one. A left axis's labels stack, so what
  // competes along the axis is the label's HEIGHT — identical for every label —
  // while their WIDTH is bounded by the axis gutter. Density and truncation are
  // therefore independent there, and an axis can need both at once.
  const tall = Array.from({ length: 12 }, (_, i) => `Northern irrigation zone ${i + 1}`);

  it("thins by height, not by text width", () => {
    // 12 labels in 100px of height cannot each have a 28.8px line box.
    const plan = planCategoryAxis({
      width: 100,
      labels: tall,
      fontSize: 24,
      numeric: false,
      measure,
      orientation: "vertical",
      crossBudget: 10_000,
    });
    expect(plan.orientation).toBe("vertical");
    expect(plan.step).toBeGreaterThan(1);
    // Nothing was cut: the gutter was wide enough, only the stack was not.
    expect(plan.maxGraphemes).toBeNull();
  });

  it("truncates for the gutter even when the stack fits", () => {
    const plan = planCategoryAxis({
      width: 4000,
      labels: tall,
      fontSize: 12,
      numeric: false,
      measure,
      orientation: "vertical",
      crossBudget: 80,
    });
    expect(plan.step).toBe(1); // every label still painted
    expect(plan.maxGraphemes).not.toBeNull();
    expect(plan.maxGraphemes!).toBeLessThanOrEqual(8);
  });

  it("never wraps, because a second line makes the short dimension shorter", () => {
    for (const width of [80, 200, 600, 2000]) {
      const plan = planCategoryAxis({
        width,
        labels: tall,
        fontSize: 24,
        numeric: false,
        measure,
        orientation: "vertical",
        crossBudget: 60,
      });
      expect(plan.lines, `at ${width}px`).toBe(1);
      expect(plan.rung, `at ${width}px`).not.toBe(3);
    }
  });

  // MEASURED (M5.53 E2): the last 12 failing cells of the 240-case matrix were
  // all here. Recharts' default left gutter is 60px, of which 52px is usable,
  // and at 200% text a seven-digit number needs 98px while four graphemes of an
  // unbreakable word need 67px. A number must not be shortened and four
  // graphemes is the floor, so the only honest moves are a wider gutter or a
  // label lying across the bars. Granting the gutter resolved all 12, with the
  // numbers whole.
  it("asks for a wider gutter rather than cutting into the plot", () => {
    const numbers = Array.from({ length: 6 }, (_, i) => 1234567 + i * 1111111);
    const plan = planCategoryAxis({
      width: 400,
      labels: numbers,
      fontSize: 24,
      numeric: true,
      measure, // 7 digits measure 70px here
      orientation: "vertical",
      crossLimit: 400 * 0.4,
    });
    expect(plan.crossWidth).toBe(79); // 70px of text, a pixel of slack, and the 8px Recharts margin
    expect(plan.maxGraphemes).toBeNull(); // and the number stays whole
  });

  it("asks for nothing when the default gutter is already enough", () => {
    const plan = planCategoryAxis({
      width: 400,
      labels: ["ab", "cd", "ef"],
      fontSize: 12,
      numeric: false,
      measure, // 20px each
      orientation: "vertical",
      crossLimit: 160,
    });
    expect(plan.crossWidth).toBeNull();
    expect(plan.rung).toBe(1);
  });

  // M5.53-E2 A2: the side that survives truncation is chosen by MEASUREMENT.
  // With the library default — keep the start — 114 of 240 matrix cells painted
  // labels that were legible and indistinguishable ("Northern…" three times).
  it("keeps the end when that is what tells the labels apart", () => {
    const plan = planCategoryAxis({
      width: 300,
      labels: tall, // "Northern irrigation zone 1..12": identical for 26 graphemes
      fontSize: 12,
      numeric: false,
      measure,
    });
    expect(plan.rung).toBe(4);
    expect(plan.keep).toBe("end");
    const painted = plannedTickIndices(tall.length, plan.step).map((i) =>
      truncateTickLabel(plan.maxGraphemes!, { keep: plan.keep })(tall[i]!),
    );
    expect(new Set(painted).size).toBe(painted.length);
  });

  // M5.53-E2 A5: "12 صباحا" was painted "…2 صباحا", which reads as category 2.
  // The axis is categorical, so the numeric-axis rule does not apply, and the
  // harm is the same: a number that is not the number.
  it("never paints half of a number", () => {
    // The invariant, stated on the SOURCE rather than on the painted string: a
    // kept suffix may not begin inside a run of digits, and a kept prefix may
    // not end inside one. "...2 AM" for "zone 12 AM" names zone 2, which is a
    // different, existing category, and no geometric test can see it.
    const sets: Record<string, string[]> = {
      latin: Array.from({ length: 12 }, (_, i) => `Northern irrigation zone ${i + 1} AM`),
      arabic: Array.from({ length: 12 }, (_, i) => `\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0631\u064a ${i + 1} \u0635\u0628\u0627\u062d\u0627`),
      unbreakable: Array.from({ length: 12 }, (_, i) => `Unbreakablecategoryname${i + 1}`),
      dense: Array.from({ length: 36 }, (_, i) => `Sensor reading batch ${i + 1}`),
    };
    const digit = (c: string | undefined) => c !== undefined && /\p{Nd}/u.test(c);
    for (const [name, labels] of Object.entries(sets))
      for (const width of [160, 200, 240, 260, 300, 320, 420, 560, 700, 900]) {
        const plan = planCategoryAxis({ width, labels, fontSize: 12, numeric: false, measure });
        if (plan.maxGraphemes === null) continue;
        const paint = truncateForAxis(plan.maxGraphemes, plan.keep);
        for (const i of plannedTickIndices(labels.length, plan.step)) {
          const full = labels[i]!;
          const painted = paint(full);
          if (painted === full) continue;
          const kept = painted.replace(/^\u2026|\u2026$/g, "");
          const at = painted.startsWith("\u2026") ? full.lastIndexOf(kept) : 0;
          expect(
            full.slice(at, at + kept.length),
            `${name}@${width}px: ${JSON.stringify(painted)} is not a window of ${JSON.stringify(full)}`,
          ).toBe(kept);
          const before = at > 0 ? full[at - 1] : undefined;
          const after = at + kept.length < full.length ? full[at + kept.length] : undefined;
          expect(
            digit(before) && digit(kept[0]),
            `${name}@${width}px: ${JSON.stringify(painted)} shows the tail of a number in ${JSON.stringify(full)}`,
          ).toBe(false);
          expect(
            digit(after) && digit(kept[kept.length - 1]),
            `${name}@${width}px: ${JSON.stringify(painted)} shows the head of a number in ${JSON.stringify(full)}`,
          ).toBe(false);
        }
      }
  });

  it("keeps the start where the labels differ at the front", () => {
    const front = Array.from({ length: 12 }, (_, i) => `${i + 1} northern irrigation zone`);
    const plan = planCategoryAxis({ width: 300, labels: front, fontSize: 12, numeric: false, measure });
    expect(plan.rung).toBe(4);
    expect(plan.keep).toBe("start");
  });

  it("never claims more than its share, and leaves the label over its gutter", () => {
    // The documented limitation. The share is smaller than the whole number
    // needs, the number must not be shortened, so it keeps its own width and
    // overflows the gutter the plan was allowed to ask for.
    const numbers = Array.from({ length: 6 }, (_, i) => 1234567 + i * 1111111);
    const plan = planCategoryAxis({
      width: 400,
      labels: numbers,
      fontSize: 24,
      numeric: true,
      measure, // 7 digits measure 70px here
      orientation: "vertical",
      crossLimit: 70, // a 175px container: 62px of usable gutter
    });
    expect(plan.crossWidth).toBe(70); // the share, not the 78px the number wants
    expect(plan.maxGraphemes).toBeNull();
  });

  it("leaves a gutter the consumer has made wider alone", () => {
    const numbers = Array.from({ length: 6 }, (_, i) => 1234567 + i * 1111111);
    const plan = planCategoryAxis({
      width: 400,
      labels: numbers,
      fontSize: 24,
      numeric: true,
      measure,
      orientation: "vertical",
      // What they put on the axis, read from their element. The MEASURED gutter
      // cannot carry this, because after a grant the measurement is this plan's
      // own output.
      consumerCross: 300,
      crossBudget: 300,
      crossLimit: 400,
    });
    expect(plan.crossWidth).toBeNull();
    expect(plan.maxGraphemes).toBeNull();
  });

  it("asks for the same gutter whether or not the last render was granted one", () => {
    // The fixed point, stated directly: the request is a function of the labels
    // and the limit, so measuring the gutter it produced must not change it.
    const labels = Array.from({ length: 6 }, (_, i) => 1234567 + i * 1111111);
    const ask = (crossBudget: number) =>
      planCategoryAxis({
        width: 400,
        labels,
        fontSize: 24,
        numeric: true,
        measure,
        orientation: "vertical",
        crossBudget,
        crossLimit: 400,
      }).crossWidth;
    const ungranted = ask(52); // Recharts' own 60px, less its 8px of margins
    expect(ungranted).not.toBeNull();
    // The gutter the grant produces, measured back, and a pixel either side of
    // it: all three must renew the same request.
    for (const measured of [ungranted! - 8 - 1, ungranted! - 8, ungranted! - 8 + 1])
      expect(ask(measured), `measured ${measured}`).toBe(ungranted);
  });

  it("plans the cap against the room the chart has, not the room it asked for", () => {
    // A consumer-narrowed gutter is respected: nothing is granted below
    // Recharts' own default, so the cap has to be computed against their 20px.
    const plan = planCategoryAxis({
      width: 4000,
      labels: tall,
      fontSize: 12,
      numeric: false,
      measure,
      orientation: "vertical",
      crossBudget: 20,
      crossLimit: 400,
    });
    expect(plan.crossWidth).toBeNull();
    expect(plan.maxGraphemes).toBe(4); // the floor, which is the limitation
  });

  it("leaves a horizontal axis's gutter alone in every case", () => {
    for (const width of [120, 320, 1024]) {
      const plan = planCategoryAxis({
        width,
        labels: tall,
        fontSize: 24,
        numeric: false,
        measure,
        crossLimit: width * 0.4,
      });
      expect(plan.crossWidth, `at ${width}px`).toBeNull();
    }
  });

  it("still never shortens a number", () => {
    const numbers = Array.from({ length: 12 }, (_, i) => 1234567 + i * 1111111);
    for (const crossBudget of [20, 40, 80]) {
      const plan = planCategoryAxis({
        width: 100,
        labels: numbers,
        fontSize: 24,
        numeric: true,
        measure,
        orientation: "vertical",
        crossBudget,
      });
      expect(plan.maxGraphemes, `gutter ${crossBudget}px`).toBeNull();
    }
  });
});

describe("the invariants that hold on every rung", () => {
  const WIDTHS = [120, 200, 320, 390, 500, 768, 1024, 1600];
  const SETS: Array<[string, unknown[], boolean]> = [
    ["short latin", labels(7, 3), false],
    ["long latin", Array.from({ length: 12 }, (_, i) => `Northern irrigation zone ${i} AM`), false],
    ["long arabic", Array.from({ length: 12 }, (_, i) => `منطقة الري الشمالية ${i} صباحا`), false],
    ["unbreakable", Array.from({ length: 12 }, (_, i) => `Unbreakablelabel${i}`), false],
    ["dense", Array.from({ length: 36 }, (_, i) => `Sensor reading batch ${i}`), false],
    ["numeric", [1234567, 2345678, 3456789, 4567890, 5678901, 6789012, 7890123, 8901234], true],
    ["single", ["only one"], false],
  ];

  it("never plans fewer than two labels, which is the defect it exists to prevent", () => {
    for (const w of WIDTHS) {
      for (const [name, set, numeric] of SETS) {
        const plan = planCategoryAxis({ width: w, labels: set, fontSize: 24, numeric, measure });
        const floor = Math.min(2, set.length);
        expect(plan.shown, `${name} at ${w}px`).toBeGreaterThanOrEqual(floor);
        expect(plannedTickIndices(set.length, plan.step).length, `${name} at ${w}px`).toBeGreaterThanOrEqual(floor);
      }
    }
  });

  it("never shortens or wraps a number, at any width", () => {
    const numbers = [1234567, 2345678, 3456789, 4567890, 5678901, 6789012, 7890123, 8901234];
    for (const w of [80, 120, 200, 320, 390, 768, 1600]) {
      const plan = planCategoryAxis({ width: w, labels: numbers, fontSize: 24, numeric: true, measure });
      expect(plan.maxGraphemes, `numeric axis at ${w}px must not be capped`).toBeNull();
      expect(plan.lines, `numeric axis at ${w}px must not wrap`).toBe(1);
      expect(plan.rung, `numeric axis at ${w}px`).toBeLessThanOrEqual(2);
    }
  });

  it("every painted label fits the space its plan leaves it", () => {
    // The guard against the overlap that four separate modelling errors each
    // produced. Reconstructs the budget from the plan alone and checks the
    // widest label it would paint against it.
    const EPSILON = 0.5;
    for (const w of WIDTHS) {
      for (const [name, set, numeric] of SETS) {
        if (numeric) continue; // a numeric axis may legitimately not fit; it is never cut
        const plan = planCategoryAxis({ width: w, labels: set, fontSize: 24, numeric, measure });
        const idx = plannedTickIndices(set.length, plan.step);
        if (idx.length < 2) continue;
        let minGap = Infinity;
        for (let i = 1; i < idx.length; i += 1) minGap = Math.min(minGap, idx[i]! - idx[i - 1]!);
        const pitch = w / set.length;
        const factor = idx.length <= 2 ? 2 : 1.5;
        const budget = (pitch * minGap - 6) / factor;
        const painted = idx.map((i) => {
          const text = String(set[i]);
          const capped = plan.maxGraphemes === null ? text : text.slice(0, plan.maxGraphemes);
          return plan.lines === 2
            ? Math.max(...capped.split(/\s+/).map((p) => measure(p)))
            : measure(capped);
        });
        // At rung 4 the cap floor of 4 graphemes can exceed a very small
        // budget; that is deliberate — a 1-character label says nothing — and
        // is the only case allowed past this check.
        if (plan.rung === 4 && plan.maxGraphemes === 4) continue;
        expect(Math.max(...painted), `${name} at ${w}px rung ${plan.rung}`).toBeLessThanOrEqual(budget + EPSILON);
      }
    }
  });

  it("falls back to leaving the axis alone when it cannot measure anything", () => {
    for (const bad of [0, -5, Number.NaN]) {
      expect(planCategoryAxis({ width: bad, labels: labels(12, 30), fontSize: 24, numeric: false })).toMatchObject({
        rung: 1,
        step: 1,
        maxGraphemes: null,
      });
      expect(planCategoryAxis({ width: 400, labels: labels(12, 30), fontSize: bad, numeric: false })).toMatchObject({
        rung: 1,
      });
    }
    expect(planCategoryAxis({ width: 400, labels: [], fontSize: 24, numeric: false })).toMatchObject({ rung: 1 });
  });

  it("works from the grapheme estimate when no measurer is supplied", () => {
    // The server and test path. It must still climb the ladder, not give up.
    const plan = planCategoryAxis({
      width: 320,
      labels: Array.from({ length: 12 }, (_, i) => `Northern irrigation zone ${i}`),
      fontSize: 24,
      numeric: false,
    });
    expect(plan.rung).toBeGreaterThan(1);
    expect(plan.shown).toBeGreaterThanOrEqual(2);
  });
});

describe("the public default", () => {
  it("leaves the axis verbatim unless the consumer asks for the ladder", () => {
    // The ladder changes what a chart LOOKS like, so turning it on is the
    // consumer's decision this milestone. `ChartContainer` takes its default
    // from this constant, so the contract has one place to fail.
    expect(DEFAULT_AXIS_LABELS).toBe("verbatim");
  });
});
