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
import { planCategoryAxis, plannedTickIndices } from "./components/chart";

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
    expect(plan).toEqual({ rung: 1, step: 1, maxGraphemes: null, lines: 1, shown: 6 });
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
