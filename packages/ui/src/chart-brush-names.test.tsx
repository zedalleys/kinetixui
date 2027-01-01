/**
 * Each Brush handle has its own name, a value from the data and real limits. jsdom proves the attributes; the
 * accessibility tree, dragging and both Recharts lines were checked in Chromium and WebKit.
 */
import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react";
import { describe, it, expect, beforeAll, vi } from "vitest";
import { Brush, Line, LineChart } from "recharts";
import { ChartContainer } from "./components/chart";

const BOX = { width: 600, height: 300, top: 0, left: 0, bottom: 300, right: 600, x: 0, y: 0, toJSON: () => ({}) };
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((month, i) => ({ month, visits: i }));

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

const chart = (brush: React.ReactElement, data: object[] = months) => (
  <ChartContainer config={{ visits: { label: "Visits" } }} label="Visits by month">
    <LineChart data={data}>
      <Line dataKey="visits" isAnimationActive={false} />
      {brush}
    </LineChart>
  </ChartContainer>
);

const handles = () =>
  [...document.querySelectorAll(".recharts-brush-traveller")].map((h) =>
    ["label", "valuetext", "valuenow", "valuemin", "valuemax"].map((a) => h.getAttribute(`aria-${a}`)).join(" "),
  );
const shows = (...expected: string[]) => waitFor(() => expect(handles()).toEqual(expected));

describe("Chart brush handles", () => {
  it("Recharts still names its brush", () => {
    expect((Brush as { displayName?: string }).displayName).toBe("Brush");
  });

  it("have their own names, values and limits", async () => {
    render(chart(<Brush dataKey="month" startIndex={1} endIndex={4} />));
    await shows("Range start Feb 2 1 4", "Range end May 5 3 6");
  });

  it("follow the arrow keys, and stop before the other handle", async () => {
    render(chart(<Brush dataKey="month" startIndex={1} endIndex={4} />));
    await shows("Range start Feb 2 1 4", "Range end May 5 3 6");
    const start = document.querySelector(".recharts-brush-traveller")!;
    for (const [key, ...expected] of [
      ["ArrowRight", "Range start Mar 3 1 4", "Range end May 5 4 6"],
      ["ArrowRight", "Range start Apr 4 1 4", "Range end May 5 5 6"],
      ["ArrowRight", "Range start Apr 4 1 4", "Range end May 5 5 6"],
      ["ArrowLeft", "Range start Mar 3 1 4", "Range end May 5 4 6"],
    ]) {
      fireEvent.keyDown(start, { key });
      await shows(...expected);
    }
  });

  it("keep the app's name, formatter and onChange", async () => {
    const onChange = vi.fn();
    render(chart(<Brush dataKey="visits" ariaLabel="Zoom" tickFormatter={(v) => `Week ${v}`} onChange={onChange} />));
    await shows("Zoom Week 0 1 1 5", "Zoom Week 5 6 2 6");
    fireEvent.keyDown(document.querySelector(".recharts-brush-traveller")!, { key: "ArrowRight" });
    await shows("Zoom Week 1 2 1 5", "Zoom Week 5 6 3 6");
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ startIndex: 1, endIndex: 5 }));
  });

  it("follow new data that leaves the handles where they are", async () => {
    const { rerender } = render(chart(<Brush dataKey="month" />));
    await shows("Range start Jan 1 1 5", "Range end Jun 6 2 6");
    rerender(chart(<Brush dataKey="month" />, months.map((m) => ({ ...m, month: `${m.month} 27` }))));
    await shows("Range start Jan 27 1 1 5", "Range end Jun 27 6 2 6");
  });

  // Recharts then draws both handles at the ends, while the chart shows the rows the props ask for
  it("say the rows the chart shows after new data, when the app sets where the range starts and ends", async () => {
    const brush = () => <Brush dataKey="month" startIndex={1} endIndex={4} />;
    const { rerender } = render(chart(brush()));
    await shows("Range start Feb 2 1 4", "Range end May 5 3 6");
    const next = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb"].map((month, i) => ({ month, visits: i }));
    rerender(chart(brush(), next));
    await shows("Range start Aug 2 1 4", "Range end Nov 5 3 8");
    // and the handles still answer the keyboard from there
    fireEvent.keyDown(document.querySelector(".recharts-brush-traveller")!, { key: "ArrowRight" });
    await shows("Range start Sep 3 1 7", "Range end Feb 8 4 8");
  });

  it("stay inside the data when it becomes shorter than the range the app asks for", async () => {
    const brush = () => <Brush dataKey="month" startIndex={1} endIndex={5} />;
    const { rerender } = render(chart(brush()));
    await shows("Range start Feb 2 1 5", "Range end Jun 6 3 6");
    rerender(chart(brush(), months.slice(0, 3)));
    await shows("Range start Feb 2 1 2", "Range end Mar 3 3 3");
  });
});
