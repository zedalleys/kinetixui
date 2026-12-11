/**
 * A missing observation must be STATED, not omitted.
 *
 * Recharts drops every tooltip payload row whose value is null or undefined, and the surviving
 * length is what decides its own wrapper's visibility (`Tooltip.js` ->
 * `TooltipBoundingBox.js`). Measured in headless Chromium against the shipped component, that
 * produced two different failures from one cause:
 *
 *   - one series: hovering the gap at a missing reading showed NOTHING — the wrapper was
 *     `visibility: hidden`, so a reader could not tell a gap in the data from a gap in the chart,
 *     or from having missed the hover target.
 *   - several series: the missing row VANISHED from a tooltip that stayed visible and was
 *     therefore trusted — "Wed · Air temp 20", with no sign that soil moisture was ever a series.
 *     This is the more dangerous of the two, and it is why the fix is not "hide it more nicely".
 *
 * `ChartTooltip` now defaults Recharts' own `filterNull` to false so the rows reach
 * `ChartTooltipContent`, which says "No data" for them. The same flag carried Recharts' hidden-
 * series filter, so the content applies that part itself — the first assertion below is what
 * holds that, and it is the regression this change could most easily have introduced.
 *
 * What must NOT change, and is asserted here because the fix sits exactly where it could be lost:
 *   - a real 0 still prints "0". Missing and zero are different readings.
 *   - NaN still prints as itself, distinguishable from both 0 and "No data".
 *   - a missing value never inherits the previous point's value, and is never shown as 0.
 *   - a consumer `formatter` is NOT called for a missing row: it is written for a value and need
 *     not survive null. A formatter that threw on null would have taken the whole chart down.
 *
 * ENVIRONMENT: jsdom, via `pnpm --filter @kinetixui/ui test`. jsdom performs no layout and
 * Recharts v3 measures in effects, so this installs a ResizeObserver reporting one fixed 600x300
 * box and forces the tooltip open with `active defaultIndex` rather than hovering. These are
 * COMPONENT-CONTRACT assertions about which rows exist and what they say — NOT evidence about
 * wrapper geometry or real pointer behaviour. The rendered counterpart, including the wrapper
 * visibility that is the whole point, was measured separately in headless Chromium; see
 * /mnt/project-files/m5.48-ch02/. This earns `headless`, not `runtime`.
 */
import * as React from "react";
import { render } from "@testing-library/react";
import { describe, it, expect, beforeAll, vi } from "vitest";
import { Bar, BarChart, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./components/chart";

const BOX = { width: 600, height: 300, top: 0, left: 0, bottom: 300, right: 600, x: 0, y: 0, toJSON: () => ({}) };

beforeAll(() => {
  class SizedResizeObserver {
    constructor(private readonly cb: ResizeObserverCallback) {}
    observe(target: Element) {
      this.cb(
        [{ target, contentRect: BOX } as unknown as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = SizedResizeObserver as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => BOX,
  });
});

const settle = () => new Promise((r) => setTimeout(r, 60));

// Tue is a real 0, Wed a missing reading, Fri an invalid one, and Sat is missing for `temp` only.
const readings = [
  { day: "Mon", moisture: 12, temp: 18 },
  { day: "Tue", moisture: 0, temp: 19 },
  { day: "Wed", moisture: null as number | null, temp: 20 },
  { day: "Fri", moisture: Number.NaN, temp: 22 },
  { day: "Sat", moisture: 9, temp: null as number | null },
];

const config = {
  moisture: { label: "Soil moisture", color: "#2563eb" },
  temp: { label: "Air temp", color: "#dc2626" },
};

/** `index` selects the active category; `extra` goes on the Tooltip. */
function chart(index: number, extra: Record<string, unknown> = {}, hideTemp = false) {
  return (
    <ChartContainer config={config} label="Soil moisture and air temperature by day">
      <BarChart data={readings}>
        <XAxis dataKey="day" />
        <ChartTooltip active defaultIndex={index} content={<ChartTooltipContent />} {...extra} />
        <Bar dataKey="moisture" fill="var(--color-moisture)" />
        <Bar dataKey="temp" fill="var(--color-temp)" hide={hideTemp} />
      </BarChart>
    </ChartContainer>
  );
}

/**
 * Everything the tooltip says, as one string. It throws on an empty tooltip rather than return
 * "", so an assertion can never pass because the chart failed to render at all.
 */
function tooltipText() {
  const text = document.querySelector(".recharts-tooltip-wrapper")?.textContent ?? "";
  if (!text) throw new Error("the tooltip rendered nothing — the assertion below would be vacuous");
  return text;
}

describe("ChartTooltipContent · missing observations", () => {
  it("states a missing reading instead of omitting its row", async () => {
    render(chart(2)); // Wed: moisture missing, temp 20
    await settle();
    const text = tooltipText();
    expect(text).toContain("Soil moisture");
    expect(text).toContain("No data");
    // The whole defect: the series must not silently vanish from a visible tooltip.
    expect(text).toContain("Air temp");
  });

  it("keeps a real 0 as 0, never as a missing reading", async () => {
    render(chart(1)); // Tue: moisture 0
    await settle();
    const text = tooltipText();
    expect(text).toContain("0");
    expect(text).not.toContain("No data");
  });

  it("does not let a missing reading inherit the previous point's value", async () => {
    render(chart(2)); // Wed follows Tue(0) and Mon(12)
    await settle();
    const text = tooltipText();
    expect(text).toMatch(/Soil moisture\s*No data/);
    // Mon's 12 and Tue's 0 must appear nowhere in Wed's tooltip.
    expect(text).not.toMatch(/\b12\b/);
    expect(text).not.toMatch(/Soil moisture\s*0\b/);
  });

  it("keeps an invalid reading distinguishable from both 0 and a missing one", async () => {
    render(chart(3)); // Fri: moisture NaN
    await settle();
    const text = tooltipText();
    // The CLAIM here is unchanged from CH-02: an invalid reading must be
    // distinguishable from both a real 0 and a missing observation. What changed
    // is the wording. CH-02 printed the raw `String(NaN)`, which leaks a
    // JavaScript internal to someone reading a soil-moisture chart; the
    // observation contract now names it instead, and the raw token must NOT
    // appear at all.
    expect(text).toContain("Invalid value");
    expect(text).not.toContain("NaN");
    expect(text).not.toContain("No data");
    expect(text).not.toMatch(/\b0\b/);
  });

  it("states the missing series when only one of several is missing", async () => {
    render(chart(4)); // Sat: moisture 9, temp missing
    await settle();
    const text = tooltipText();
    expect(text).toMatch(/Soil moisture\s*9/);
    expect(text).toMatch(/Air temp\s*No data/);
  });

  it("does not call a consumer formatter for a missing reading", async () => {
    // A formatter written for a value would throw on null and take the chart down with it.
    const formatter = vi.fn((v: unknown) => `${(v as number).toFixed(1)} %`);
    render(
      <ChartContainer config={config} label="Soil moisture by day">
        <BarChart data={readings}>
          <XAxis dataKey="day" />
          <ChartTooltip active defaultIndex={2} content={<ChartTooltipContent formatter={formatter} />} />
          <Bar dataKey="moisture" fill="var(--color-moisture)" />
        </BarChart>
      </ChartContainer>,
    );
    await settle();
    expect(tooltipText()).toContain("No data");
    expect(formatter).not.toHaveBeenCalledWith(null, expect.anything(), expect.anything(), expect.anything(), expect.anything());
  });

  it("still omits a hidden series, which Recharts' own filterNull used to do", async () => {
    // `filterNull: false` switches off Recharts' `hide !== true` filter as well, so
    // `ChartTooltipContent` applies that part itself. Without it, a series the chart is not
    // drawing would appear in the tooltip for it.
    render(chart(2, {}, true));
    await settle();
    expect(tooltipText()).toContain("Soil moisture");
    expect(tooltipText()).not.toContain("Air temp");
  });

  it("honours includeHidden when the consumer asks for hidden series", async () => {
    render(chart(0, { includeHidden: true }, true));
    await settle();
    expect(tooltipText()).toContain("Air temp");
  });
});
