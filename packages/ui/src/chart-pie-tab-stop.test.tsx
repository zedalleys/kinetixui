/**
 * A pie is ONE tab stop: the chart surface, which has a name and handles the arrow keys. Recharts also makes the
 * pie's own `<g>` focusable, with no name and no key handler. jsdom proves the attribute contract only; the tab
 * order and the accessible names were read from Chromium's accessibility tree.
 */
import * as React from "react";
import { render, waitFor } from "@testing-library/react";
import { describe, it, expect, beforeAll } from "vitest";
import { Bar, BarChart, Cell, Pie, PieChart } from "recharts";
import { ChartContainer } from "./components/chart";

const BOX = { width: 600, height: 300, top: 0, left: 0, bottom: 300, right: 600, x: 0, y: 0, toJSON: () => ({}) };
const data = [
  { browser: "chrome", visitors: 275 },
  { browser: "safari", visitors: 200 },
];
const config = { visitors: { label: "Visitors" } };

beforeAll(() => {
  window.ResizeObserver = class {
    constructor(private readonly cb: ResizeObserverCallback) {}
    observe(target: Element) {
      this.cb([{ target, contentRect: BOX } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", { configurable: true, value: () => BOX });
});

async function tabStops(chart: React.ReactElement) {
  const { container } = render(
    <ChartContainer config={config} label="Visitors by browser">
      {chart}
    </ChartContainer>,
  );
  await waitFor(() => expect(container.querySelector(".recharts-surface")).toHaveAttribute("aria-label"));
  return [...container.querySelectorAll('[tabindex="0"]')];
}

describe("Chart tab stops", () => {
  // `ChartContainer` recognises a pie by this name, so that a chart without one does not load the pie code
  it("Recharts still names its pie", () => {
    expect((Pie as { displayName?: string }).displayName).toBe("Pie");
  });

  it("gives a pie one tab stop, the named chart surface", async () => {
    const stops = await tabStops(
      <PieChart>
        <Pie data={data} dataKey="visitors" nameKey="browser" isAnimationActive={false}>
          {data.map((d) => (
            <Cell key={d.browser} />
          ))}
        </Pie>
      </PieChart>,
    );
    expect(stops).toHaveLength(1);
    expect(stops[0]).toHaveAccessibleName("Visitors by browser");
  });

  it("finds a pie inside a fragment, and leaves an explicit rootTabIndex alone", async () => {
    const stops = await tabStops(
      <PieChart>
        <>
          <Pie data={data} dataKey="visitors" outerRadius={40} isAnimationActive={false} />
          <Pie data={data} dataKey="visitors" innerRadius={50} rootTabIndex={0} isAnimationActive={false} />
        </>
      </PieChart>,
    );
    expect(stops.filter((s) => s.classList.contains("recharts-pie"))).toHaveLength(1);
  });

  it("does not touch a chart without a pie", async () => {
    const stops = await tabStops(
      <BarChart data={data}>
        <Bar dataKey="visitors" isAnimationActive={false} />
      </BarChart>,
    );
    expect(stops).toHaveLength(1);
  });
});
