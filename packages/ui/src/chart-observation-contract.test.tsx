/**
 * The chart's OBSERVATION CONTRACT, and the wording that presents it.
 *
 * A dataset arriving from a device, an API or a spreadsheet carries more than
 * numbers. Eight kinds are distinguished (chart.tsx, `classifyObservation`) and
 * two rules hold over them: a missing observation never becomes 0 and a gap is
 * never interpolated; a non-finite or malformed value never appears as valid
 * numeric data. Before this contract, `String(NaN)` was painted and spoken as
 * "NaN" — a JavaScript internal shown to someone reading a soil-moisture chart.
 *
 * The kinds stay separate in the classifier even where two of them print the
 * same words. Collapsing them there is how a contract stops being testable: a
 * sensor gap and a broken feed are different facts about the data, and a reader
 * who cannot tell them apart cannot tell which one to act on.
 *
 * Localization goes through individual optional props, the same convention as
 * `stateMessage` on this component and `emptyMessage` / `unavailableLabel`
 * elsewhere in the package. The package has no translation layer and this file
 * does not grow one.
 *
 * ENVIRONMENT: jsdom, with a ResizeObserver reporting one fixed 600x300 box and
 * the tooltip forced open with `active defaultIndex`, because jsdom performs no
 * layout and Recharts v3 measures in effects. These are component-contract
 * assertions; the rendered counterpart is in
 * /mnt/project-files/m5.51-overnight/charts/receipts/. This earns `headless`, not
 * `runtime`.
 */
import * as React from "react";
import { render } from "@testing-library/react";
import { describe, it, expect, beforeAll } from "vitest";
import { Bar, BarChart, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, classifyObservation } from "./components/chart";

const BOX = { width: 600, height: 300, top: 0, left: 0, bottom: 300, right: 600, x: 0, y: 0, toJSON: () => ({}) };
beforeAll(() => {
  class SizedResizeObserver {
    constructor(private readonly cb: ResizeObserverCallback) {}
    observe(target: Element) {
      this.cb([{ target, contentRect: BOX } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
    }
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = SizedResizeObserver as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", { value: () => BOX, configurable: true });
});

describe("classifyObservation · the eight kinds", () => {
  it("separates a real zero from a missing observation", () => {
    expect(classifyObservation(0)).toBe("zero");
    expect(classifyObservation(-0)).toBe("zero"); // -0 is a measurement, not a gap
    expect(classifyObservation(null)).toBe("missing");
    expect(classifyObservation(undefined)).toBe("missing");
  });

  it("separates a negative measurement from an invalid one", () => {
    expect(classifyObservation(-4)).toBe("negative");
    expect(classifyObservation(-0.5)).toBe("negative");
    expect(classifyObservation(12)).toBe("positive");
  });

  it("names each non-finite kind rather than lumping them together", () => {
    expect(classifyObservation(Number.NaN)).toBe("nan");
    expect(classifyObservation(Number.POSITIVE_INFINITY)).toBe("positiveInfinity");
    expect(classifyObservation(Number.NEGATIVE_INFINITY)).toBe("negativeInfinity");
    expect(classifyObservation(1 / 0)).toBe("positiveInfinity");
    expect(classifyObservation(Number.parseInt("abc", 10))).toBe("nan");
  });

  it("treats a numeric string as the number Recharts charts it as", () => {
    expect(classifyObservation("12")).toBe("positive");
    expect(classifyObservation(" -3 ")).toBe("negative");
    expect(classifyObservation("0")).toBe("zero");
  });

  it("calls anything that is not a number malformed", () => {
    expect(classifyObservation("")).toBe("malformed");
    expect(classifyObservation("  ")).toBe("malformed");
    expect(classifyObservation("n/a")).toBe("malformed");
    expect(classifyObservation({})).toBe("malformed");
    expect(classifyObservation([])).toBe("malformed");
    expect(classifyObservation(true)).toBe("malformed");
  });
});

const config = { v: { label: "Soil moisture", color: "#111" } };
function chart(value: unknown, props: Record<string, unknown> = {}) {
  const data = [{ day: "Mon", v: value }, { day: "Tue", v: 7 }];
  return (
    <ChartContainer id="obs" config={config}>
      <BarChart data={data as never[]}>
        <XAxis dataKey="day" />
        <ChartTooltip active defaultIndex={0} content={<ChartTooltipContent {...props} />} />
        <Bar dataKey="v" fill="#111" />
      </BarChart>
    </ChartContainer>
  );
}
const settle = () => new Promise((r) => setTimeout(r, 220));
const painted = () => document.querySelector('[data-slot="tooltip"], .recharts-tooltip-wrapper')?.textContent ?? document.body.textContent ?? "";
const spoken = () => document.querySelector('[role="status"][aria-live="polite"]')?.textContent ?? "";
const kindOf = () => document.querySelector("[data-observation]")?.getAttribute("data-observation");
// The live region speaks only after a keyboard interaction — a region that also
// fired on pointer movement would queue an utterance for every point crossed.
// So an arm that reads the spoken form has to press a key first; without this,
// `spoken()` is correctly empty and the arm fails against working code.
const press = () => {
  const surface = document.querySelector("svg.recharts-surface") ?? document.querySelector("[data-chart]");
  surface?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
};

describe("ChartTooltipContent · the contract reaches both the painted and the spoken value", () => {
  it("states a missing observation, and never as 0", async () => {
    render(chart(null));
    await settle();
    expect(painted()).toContain("No data");
    expect(kindOf()).toBe("missing");
    expect(painted()).not.toMatch(/Soil moisture\s*0\b/);
  });

  it("prints a real zero as 0, not as missing", async () => {
    render(chart(0));
    await settle();
    expect(painted()).toContain("0");
    expect(painted()).not.toContain("No data");
    expect(kindOf()).toBe("zero");
  });

  it("names NaN as invalid and never prints the raw token", async () => {
    render(chart(Number.NaN));
    await settle();
    expect(painted()).toContain("Invalid value");
    expect(painted()).not.toContain("NaN");
    expect(kindOf()).toBe("nan");
  });

  it("names each infinity as invalid and never prints it", async () => {
    for (const [v, kind] of [
      [Number.POSITIVE_INFINITY, "positiveInfinity"],
      [Number.NEGATIVE_INFINITY, "negativeInfinity"],
    ] as const) {
      document.body.innerHTML = "";
      render(chart(v));
      await settle();
      expect(painted()).toContain("Invalid value");
      expect(painted()).not.toContain("Infinity");
      expect(painted()).not.toContain("∞");
      expect(kindOf()).toBe(kind);
    }
  });

  it("names a malformed value as invalid", async () => {
    render(chart("n/a"));
    await settle();
    expect(painted()).toContain("Invalid value");
    expect(kindOf()).toBe("malformed");
  });

  it("keeps the spoken value identical in substance to the painted one", async () => {
    for (const [v, expected] of [
      [null, "No data"],
      [0, "0"],
      [Number.NaN, "Invalid value"],
      [Number.POSITIVE_INFINITY, "Invalid value"],
    ] as const) {
      document.body.innerHTML = "";
      render(chart(v));
      await settle();
      press();
      await settle();
      expect(spoken(), `spoken form of ${String(v)}`).toContain(expected);
      expect(painted(), `painted form of ${String(v)}`).toContain(expected);
    }
  });

  it("does not call a consumer formatter for a value that is not one", async () => {
    const seen: unknown[] = [];
    const formatter = ((value: unknown) => {
      seen.push(value);
      return "FORMATTED";
    }) as never;
    render(chart(Number.NaN, { formatter }));
    await settle();
    expect(painted()).toContain("Invalid value");
    expect(painted()).not.toContain("FORMATTED");
    expect(seen).toHaveLength(0);
  });

  it("DOES call the formatter for a real value — the paired arm", async () => {
    const seen: unknown[] = [];
    const formatter = ((value: unknown) => {
      seen.push(value);
      return "FORMATTED";
    }) as never;
    render(chart(42, { formatter }));
    await settle();
    expect(painted()).toContain("FORMATTED");
    // EXACTLY once per visible series, which is what makes the spoken form free.
    // An earlier draft of the #692 correction called the formatter a second time
    // to build the announcement; the painted and the spoken forms are now derived
    // from ONE result, so this count is back where it was before the live region
    // existed. The paired negative arm above still requires exactly zero calls
    // for a value that is not one.
    expect(seen).toEqual([42]);
  });

  it("paints and speaks the SAME result even from a formatter that is not pure", async () => {
    // The arm that proves the single-derivation claim rather than asserting it.
    // With two calls, a counting formatter painted `call#2` while the region said
    // `call#1` — measured, not hypothesised — which is the divergence the spoken
    // form exists to prevent. A consumer formatter therefore carries no purity
    // requirement from this component.
    let n = 0;
    render(chart(42, { formatter: () => `call#${++n}` }));
    await settle();
    press();
    await settle();
    // The invariant is AGREEMENT, not a total: a render pass legitimately runs
    // the formatter again, so counting across passes measures React's rendering
    // rather than this component's contract. What must hold is that the number
    // the tooltip shows is the number the region speaks. The exactly-once count
    // per pass is pinned by the arm above, which renders once.
    const shown = /call#(\d+)/.exec(painted());
    const said = /call#(\d+)/.exec(spoken());
    expect(shown?.[1]).toBeDefined();
    expect(said?.[1]).toBe(shown?.[1]);
  });
});

describe("ChartTooltipContent · Arabic fixture", () => {
  const ar = { missingLabel: "لا توجد بيانات", invalidLabel: "قيمة غير صالحة" };

  it("uses the supplied Arabic wording for a missing observation, painted and spoken", async () => {
    render(chart(null, ar));
    await settle();
    press();
    await settle();
    expect(painted()).toContain("لا توجد بيانات");
    expect(painted()).not.toContain("No data");
    expect(spoken()).toContain("لا توجد بيانات");
  });

  it("uses the supplied Arabic wording for an invalid one, painted and spoken", async () => {
    render(chart(Number.NaN, ar));
    await settle();
    press();
    await settle();
    expect(painted()).toContain("قيمة غير صالحة");
    expect(painted()).not.toContain("Invalid value");
    expect(spoken()).toContain("قيمة غير صالحة");
  });

  it("leaves a real number alone — Arabic wording must not swallow a value", async () => {
    render(chart(0, ar));
    await settle();
    expect(painted()).toContain("0");
    expect(painted()).not.toContain("لا توجد بيانات");
    expect(painted()).not.toContain("قيمة غير صالحة");
  });
});

/**
 * RANGE-VALUED SERIES, added after a Codex review of #692 (review comment
 * 4895162904) found that this contract had taken them for malformed data.
 *
 * Recharts charts a two-element numeric array as a span, and the charts page
 * ships four such series — candlestick `wick` / `body` and box-plot `whisker` /
 * `iqr`. `classifyObservation` answers for ONE observation, so it calls any
 * array malformed; routing the pair through that answer replaced a real
 * measurement with "Invalid value" and skipped the consumer's `formatter`
 * entirely. The pair is now resolved before the single-value path.
 *
 * The negative arms are the point of this block: a BROKEN pair must still be
 * named rather than printed, or the repair would have bought range support by
 * giving up the contract it sits inside. And `classifyObservation` keeps its
 * exported meaning — asserted here, because widening that union would break a
 * consumer's exhaustive switch and is not what this fix did.
 */
describe("ChartTooltipContent · a two-ended numeric range is a measurement, not malformed data", () => {
  it("paints both ends as a span instead of the invalid wording", async () => {
    render(chart([12, 18]));
    await settle();
    expect(painted()).toContain("12–18");
    expect(painted()).not.toContain("Invalid value");
    expect(kindOf()).toBe("range");
  });

  it("hands the range to a consumer formatter, which used to be bypassed", async () => {
    render(chart([12, 18], { formatter: (v: unknown) => `${(v as number[])[0]}–${(v as number[])[1]} mm` }));
    await settle();
    expect(painted()).toContain("12–18 mm");
    expect(painted()).not.toContain("Invalid value");
  });

  it("speaks the span as well as painting it", async () => {
    render(chart([12, 18]));
    await settle();
    press();
    await settle();
    expect(spoken()).toContain("12–18");
    expect(spoken()).not.toContain("Invalid value");
  });

  it("reads numeric-string ends as the numbers Recharts charts them as", async () => {
    render(chart(["12", "18"]));
    await settle();
    expect(painted()).toContain("12–18");
    expect(kindOf()).toBe("range");
  });

  it("accepts a zero or a negative end, which are measurements", async () => {
    render(chart([-4, 0]));
    await settle();
    expect(painted()).toContain("-4–0");
    expect(kindOf()).toBe("range");
  });

  // NEGATIVE CONTROLS. Each of these is a pair that carries no usable span, and
  // each must come out named, not printed.
  it("still names a pair with a missing end as invalid", async () => {
    render(chart([12, null]));
    await settle();
    expect(painted()).toContain("Invalid value");
    expect(painted()).not.toContain("12");
    expect(kindOf()).toBe("malformed");
  });

  it("still names a pair with a non-finite end as invalid", async () => {
    for (const end of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const { unmount } = render(chart([12, end]));
      await settle();
      expect(painted()).toContain("Invalid value");
      expect(painted()).not.toContain("NaN");
      expect(painted()).not.toContain("Infinity");
      unmount();
    }
  });

  it("still names an array that is not a pair as invalid", async () => {
    for (const value of [[12], [12, 18, 24], []]) {
      const { unmount } = render(chart(value));
      await settle();
      expect(painted()).toContain("Invalid value");
      unmount();
    }
  });

  it("leaves the exported classification exactly as it was", () => {
    // A range is two observations, not a ninth kind of one. The tooltip resolves
    // it; the single-value classifier does not pretend to.
    expect(classifyObservation([12, 18])).toBe("malformed");
    expect(classifyObservation([])).toBe("malformed");
  });
});
