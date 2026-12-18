/**
 * A chart's legend and tooltip are where a reader learns WHICH series a mark belongs to, and
 * `Chart` resolved that identity from the payload's `dataKey` alone. A Pie, Donut, Radial or
 * Funnel gives every payload row the SAME `dataKey` — the value key — so every legend row
 * resolved to one `config` entry and the legend labelled every slice identically ("Visitors",
 * "Visitors", "Visitors" for Chrome / Safari / Firefox). `ChartLegendContent` and
 * `ChartTooltipContent` both DECLARED a `nameKey` prop for exactly this, and `ChartLegendContent`
 * a `hideIcon` prop, and neither was ever destructured: three typed props were inert. These
 * assertions hold the resolution to the contract the types already promise.
 *
 * They also hold two things that are easy to lose:
 *   - a real 0 keeps its row and prints "0". Recharts omits a row whose observation is
 *     null/undefined, so a dropped row means MISSING, and conflating the two would make a zero
 *     reading and an absent reading look the same.
 *   - the legend swatch and the tooltip indicator carry their series colour through
 *     forced-colors. They are the only places the series colour is set in CSS rather than as an
 *     SVG `fill`, which forced-colors does not touch — so without this the plot kept its colours
 *     while every swatch and indicator collapsed to one, and the legend-to-mark mapping with it.
 *     Same reason, same remedy as packages/iot/src/react/device-color-control.tsx.
 *
 * And the placeholder contract: a chart showing `state="loading" | "empty" | "error"` has no data
 * on screen, so it must not keep `role="img"` named by the data it is not showing, nor bury its
 * live `status` / `alert` region inside an image whose children the spec makes presentational.
 *
 * ENVIRONMENT: jsdom, via `pnpm --filter @kinetixui/ui test`. jsdom performs no layout, and
 * Recharts v3 measures in effects, so the suite installs a ResizeObserver that reports one fixed
 * 600x300 box and forces the tooltip open with `active defaultIndex` rather than hovering. That
 * makes these COMPONENT-CONTRACT assertions about label resolution, row presence and attributes —
 * NOT evidence about browser geometry, pointer behaviour or how forced-colors actually repaints.
 * The rendered counterpart was measured separately in headless Chromium; see
 * /mnt/project-files/m5.48-ch01/. This earns `headless`, not `runtime`.
 */
import * as React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect, beforeAll } from "vitest";
import { Bar, BarChart, Cell, Pie, PieChart, XAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "./components/chart";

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

// A Pie's series identity lives in `browser`; its dataKey is `visitors` for every slice.
const browsers = [
  { browser: "chrome", visitors: 275 },
  { browser: "safari", visitors: 200 },
  { browser: "firefox", visitors: 187 },
];
const pieConfig = {
  visitors: { label: "Visitors" },
  chrome: { label: "Chrome", color: "#2563eb" },
  safari: { label: "Safari", color: "#dc2626" },
  firefox: { label: "Firefox", color: "#16a34a" },
};

function PieCase({ nameKey }: { nameKey?: string }) {
  return (
    <ChartContainer config={pieConfig} label="Visitors by browser">
      <PieChart>
        <ChartLegend content={<ChartLegendContent nameKey={nameKey} />} />
        <Pie data={browsers} dataKey="visitors" nameKey="browser" isAnimationActive={false}>
          {browsers.map((b) => (
            <Cell key={b.browser} fill="#2563eb" />
          ))}
        </Pie>
      </PieChart>
    </ChartContainer>
  );
}

const legendLabels = () =>
  Array.from(document.querySelectorAll(".recharts-legend-wrapper > div > div")).map((n) =>
    (n.textContent ?? "").trim(),
  );

describe("Chart legend series identity", () => {
  it("names each slice from nameKey, not from the shared dataKey", async () => {
    render(<PieCase nameKey="browser" />);
    await settle();
    const labels = legendLabels();
    expect(labels).toHaveLength(3);
    expect(new Set(labels).size).toBe(3);
    expect(labels).toEqual(expect.arrayContaining(["Chrome", "Safari", "Firefox"]));
    expect(labels).not.toContain("Visitors");
  });

  it("still resolves each slice when no nameKey is passed, because config has those keys", async () => {
    render(<PieCase />);
    await settle();
    const labels = legendLabels();
    expect(new Set(labels).size).toBe(3);
    expect(labels).not.toContain("Visitors");
  });

  it("leaves a cartesian legend on its dataKey", async () => {
    render(
      <ChartContainer
        config={{ desktop: { label: "Desktop sessions", color: "#2563eb" }, mobile: { label: "Mobile sessions", color: "#dc2626" } }}
        label="Sessions by month"
      >
        <BarChart data={[{ m: "Jan", desktop: 186, mobile: 80 }]}>
          <XAxis dataKey="m" />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="desktop" fill="#2563eb" isAnimationActive={false} />
          <Bar dataKey="mobile" fill="#dc2626" isAnimationActive={false} />
        </BarChart>
      </ChartContainer>,
    );
    await settle();
    expect(legendLabels()).toEqual(["Desktop sessions", "Mobile sessions"]);
  });

  it("keeps the swatch colour through forced-colors, and drops the swatch for hideIcon", async () => {
    const { unmount } = render(<PieCase nameKey="browser" />);
    await settle();
    const swatches = Array.from(
      document.querySelectorAll<HTMLElement>(".recharts-legend-wrapper > div > div > div"),
    );
    expect(swatches).toHaveLength(3);
    for (const s of swatches) expect(s.className).toContain("forced-color-adjust-none");
    unmount();

    render(
      <ChartContainer config={pieConfig} label="Visitors by browser">
        <PieChart>
          <ChartLegend content={<ChartLegendContent nameKey="browser" hideIcon />} />
          <Pie data={browsers} dataKey="visitors" nameKey="browser" isAnimationActive={false} />
        </PieChart>
      </ChartContainer>,
    );
    await settle();
    expect(document.querySelectorAll(".recharts-legend-wrapper > div > div > div")).toHaveLength(0);
    expect(new Set(legendLabels()).size).toBe(3);
  });
});

describe("Chart tooltip", () => {
  it("prints a real 0 rather than dropping its row, and holds the indicator colour", async () => {
    render(
      <ChartContainer config={{ reading: { label: "Soil moisture", color: "#2563eb" } }} label="Soil moisture by day">
        <BarChart data={[{ day: "Tue", reading: 0 }]}>
          <XAxis dataKey="day" />
          <ChartTooltip active defaultIndex={0} content={<ChartTooltipContent />} />
          <Bar dataKey="reading" fill="#2563eb" isAnimationActive={false} />
        </BarChart>
      </ChartContainer>,
    );
    await settle();
    const tip = document.querySelector(".recharts-tooltip-wrapper");
    expect(tip?.textContent).toContain("Soil moisture");
    expect(tip?.textContent).toContain("0");
    const indicator = tip?.querySelector<HTMLElement>("div[style]");
    expect(indicator?.style.forcedColorAdjust).toBe("none");
  });

  it("names the row from nameKey when the payload carries the series name", async () => {
    render(
      <ChartContainer config={pieConfig} label="Visitors by browser">
        <PieChart>
          <ChartTooltip active defaultIndex={0} content={<ChartTooltipContent nameKey="browser" />} />
          <Pie data={browsers} dataKey="visitors" nameKey="browser" isAnimationActive={false} />
        </PieChart>
      </ChartContainer>,
    );
    await settle();
    const tip = document.querySelector(".recharts-tooltip-wrapper");
    expect(tip?.textContent).toContain("Chrome");
    expect(tip?.textContent).not.toContain("Visitors");
  });
});

describe("Chart placeholder states", () => {
  it("does not claim the data as its accessible name while a placeholder is showing", async () => {
    for (const state of ["loading", "empty", "error"] as const) {
      const { unmount } = render(
        <ChartContainer
          config={{ reading: { label: "Soil moisture", color: "#2563eb" } }}
          label="Soil moisture by day: steady, dipping Thursday"
          state={state}
        >
          <BarChart data={[]}>
            <Bar dataKey="reading" />
          </BarChart>
        </ChartContainer>,
      );
      const container = document.querySelector("[data-chart]")!;
      expect(container.getAttribute("role")).toBeNull();
      expect(container.getAttribute("aria-label")).toBeNull();
      expect(container.querySelector(`[role="${state === "error" ? "alert" : "status"}"]`)).not.toBeNull();
      unmount();
    }
  });

  it("keeps role=img, the label and the data table once the chart itself is showing", async () => {
    render(
      <ChartContainer
        config={{ desktop: { label: "Desktop sessions", color: "#2563eb" } }}
        label="Sessions by month: rising"
        srTable={{ columns: ["Month", "Desktop"], rows: [["Jan", "186"]] }}
      >
        <BarChart data={[{ m: "Jan", desktop: 186 }]}>
          <XAxis dataKey="m" />
          <Bar dataKey="desktop" fill="#2563eb" isAnimationActive={false} />
        </BarChart>
      </ChartContainer>,
    );
    await settle();
    expect(screen.getByRole("img", { name: "Sessions by month: rising" })).toBeInTheDocument();
    const table = document.querySelector("table.sr-only")!;
    expect(table.querySelectorAll("th")).toHaveLength(2);
    expect(table.querySelectorAll("td")).toHaveLength(2);
  });

  it("holds the loading shimmer to reduced motion", () => {
    render(
      <ChartContainer config={{}} label="Soil moisture by day" state="loading">
        <BarChart data={[]}>
          <Bar dataKey="reading" />
        </BarChart>
      </ChartContainer>,
    );
    const bars = document.querySelectorAll('[role="status"] [aria-hidden="true"] span');
    expect(bars.length).toBeGreaterThan(0);
    for (const b of bars) {
      expect(b.className).toContain("animate-pulse");
      expect(b.className).toContain("motion-reduce:animate-none");
    }
  });
});
