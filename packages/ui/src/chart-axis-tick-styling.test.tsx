/**
 * The chart's axis tick styling must target the element Recharts actually renders.
 *
 * `ChartContainer` styled tick text through `[&_.recharts-cartesian-axis-tick_text]`, i.e.
 * `.recharts-cartesian-axis-tick text`. Recharts 3.10.1 does not produce that shape: the tick
 * LINES sit under `.recharts-cartesian-axis-tick` and the tick LABELS under a sibling
 * `.recharts-cartesian-axis-tick-label`, with the text element itself carrying
 * `.recharts-cartesian-axis-tick-value`. So the utility matched nothing and the tick colour was
 * never applied — measured computed `fill` was Recharts' own `#666` in a rendered chart, which is
 * the same grey against a light and a dark background.
 *
 * Two things were measured before this file was written, because each rules out a different
 * explanation:
 *   - Tailwind DID emit the old utility. Compiling the previous component produced
 *     `.…tick_text]:fill-muted-foreground .recharts-cartesian-axis-tick text { fill: … }`, so the
 *     class was built and simply had no matching element. The defect is the selector.
 *   - A plain stylesheet rule using the old selector, injected into a rendered chart, also failed
 *     to take effect, while the same rule on `.recharts-cartesian-axis-tick-value` did. That
 *     separates a wrong selector from an unbuilt utility class.
 *
 * The same element carries `unicode-bidi: plaintext`, which is the RTL correction: under
 * `dir="rtl"` a signed tick painted its sign on the wrong side — `-45` rendered as `45-`,
 * measured from the x position of each character rather than read off the string. `plaintext`
 * resolves each label's direction from its own first strong character, so numbers lay out
 * left-to-right and Arabic labels stay right-to-left. Measured after the change: the sign is
 * restored, the LTR rendering is unchanged, mixed Arabic/Latin labels are unchanged, and the
 * quantitative scale is identical in both directions — it is NOT mirrored, and must not be.
 *
 * ENVIRONMENT: jsdom. These are DEPENDENCY-CONTRACT and class-contract assertions: that the
 * element the selector names is the one Recharts renders, that the element the old selector named
 * does not exist, and that both declarations travel together. jsdom applies no stylesheet, so the
 * VISUAL effect is not evidence from here — it was measured in headless Chromium against the
 * component's own compiled utilities plus the repository token stylesheet; see
 * /mnt/project-files/m5.50-trackc/. This earns `headless`, not `runtime`.
 */
import * as React from "react";
import { render } from "@testing-library/react";
import { describe, it, expect, beforeAll } from "vitest";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import { ChartContainer } from "./components/chart";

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
  Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", { configurable: true, value: () => BOX });
});

const settle = () => new Promise((r) => setTimeout(r, 80));
const readings = [
  { day: "Mon", moisture: 12 },
  { day: "Tue", moisture: -4 },
  { day: "Wed", moisture: 34 },
];

type AxisInk = { tick?: { fill: string }; stroke?: string };
function chart(dir: "ltr" | "rtl" = "ltr", x: AxisInk = {}, y: AxisInk = {}) {
  return (
    <div dir={dir}>
      <ChartContainer config={{ moisture: { label: "Soil moisture", color: "#2563eb" } }} label="Soil moisture by day">
        <BarChart data={readings}>
          <XAxis dataKey="day" {...x} />
          <YAxis {...y} />
          <Bar dataKey="moisture" fill="var(--color-moisture)" />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

const container = () => {
  const el = document.querySelector("[data-chart]");
  if (!el) throw new Error("no chart container rendered — every assertion below would be vacuous");
  return el;
};

/** The selectors that paint tick ink, read back out of the class list, so the test matches what the browser matches. */
const inkSelectors = () =>
  [...container().className.matchAll(/\[&_(\S+)\]:(!?)fill-muted-foreground/g)].map((m) => ({
    selector: m[1].replaceAll("_", " "),
    important: m[2] === "!",
  }));
const themed = (el: Element) => inkSelectors().some((s) => el.matches(s.selector));

describe("ChartContainer · axis tick styling targets the rendered element", () => {
  it("renders tick text as .recharts-cartesian-axis-tick-value", async () => {
    render(chart());
    await settle();
    const values = document.querySelectorAll(".recharts-cartesian-axis-tick-value");
    expect(values.length).toBeGreaterThan(0);
    // and it is the element carrying the LABEL, not the tick line
    expect([...values].some((v) => (v.textContent ?? "").trim().length > 0)).toBe(true);
  });

  it("renders NOTHING matching the old `.recharts-cartesian-axis-tick text` selector", async () => {
    render(chart());
    await settle();
    // This is the whole defect. If this ever returns an element again, the old utility would work
    // and this file's premise would need re-measuring rather than trusting.
    expect(document.querySelectorAll(".recharts-cartesian-axis-tick text").length).toBe(0);
    // the tick group itself does exist — so the zero above is a shape mismatch, not an empty chart
    expect(document.querySelectorAll(".recharts-cartesian-axis-tick").length).toBeGreaterThan(0);
  });

  // One assertion per declaration, deliberately. These began as a single test holding both
  // `toContain` calls, and the negative controls showed that three different mutations — the
  // colour on a wrong element, the bidi rule on a wrong element, and the bidi rule removed —
  // all reddened that one test and were therefore indistinguishable from a red run. Split, each
  // mutation names the declaration it broke.
  it("carries the tick COLOUR declaration on the element that exists", async () => {
    render(chart());
    await settle();
    const labels = [...document.querySelectorAll(".recharts-cartesian-axis-tick-value")];
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(themed(label)).toBe(true);
  });

  it("leaves a colour the app set on the axis alone", async () => {
    render(chart("ltr", { tick: { fill: "#c00" } }, { stroke: "#070" }));
    await settle();
    const labels = [...document.querySelectorAll(".recharts-cartesian-axis-tick-value")];
    expect(new Set(labels.map((l) => l.getAttribute("fill")))).toEqual(new Set(["#c00", "#070"]));
    for (const label of labels) expect(themed(label)).toBe(false);
  });

  it("also matches the inline default Recharts 3.11 writes, and no other inline colour", () => {
    render(chart());
    const text = (fill: string) => {
      const el = document.createElementNS("http://www.w3.org/2000/svg", "text");
      el.setAttribute("class", "recharts-cartesian-axis-tick-value");
      el.style.setProperty("fill", fill);
      return el;
    };
    const [inline, ...rest] = inkSelectors().filter((s) => s.important && s.selector.includes("cartesian"));
    expect(rest).toEqual([]);
    expect(text("rgb(102, 102, 102)").matches(inline.selector)).toBe(true);
    expect(text("rgb(200, 0, 0)").matches(inline.selector)).toBe(false);
  });

  it("carries the tick BIDI declaration on the element that exists", async () => {
    render(chart());
    await settle();
    expect(container().className).toContain("[&_.recharts-cartesian-axis-tick-value]:[unicode-bidi:plaintext]");
  });

  it("no longer carries the dead selector", async () => {
    render(chart());
    await settle();
    expect(container().className).not.toContain("recharts-cartesian-axis-tick_text");
  });

  it("keeps the colour and the bidi declaration on the SAME selector", async () => {
    render(chart());
    await settle();
    // A future retarget that moved one and not the other would restore the defect on one axis
    // only, which is harder to see than either defect alone.
    const targets = [...container().className.matchAll(/\[&_\.(recharts-cartesian-axis-tick[\w-]*)/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThanOrEqual(3);
    expect(new Set(targets).size).toBe(1);
  });

  it("renders the same tick elements under dir=rtl", async () => {
    render(chart("rtl"));
    await settle();
    // the correction is a text-layout rule, so it must have something to apply to in RTL too
    expect(document.querySelectorAll(".recharts-cartesian-axis-tick-value").length).toBeGreaterThan(0);
    expect(document.querySelectorAll(".recharts-cartesian-axis-tick text").length).toBe(0);
  });
});
