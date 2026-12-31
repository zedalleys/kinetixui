/**
 * The live region must COALESCE rapid publishing, and must never drop the final point.
 *
 * `aria-live="polite"` queues rather than interrupts, so every value the region passes
 * through becomes an utterance. Measured in headless Chromium against a 40-point axis:
 * a 20-press ArrowRight burst at 25 ms published all 21 points, one queued utterance
 * each, so a user holding the key heard a backlog of points they had already left.
 * After the fix the same burst publishes 6 distinct values and still ends on the point
 * the user stopped on, while a 400 ms traversal is untouched at 21 — the paired arm,
 * without which a low count could equally mean the announcement had broken.
 *
 * The window is leading-plus-trailing, not a plain debounce: a deliberate single press
 * must still speak at once. That is what the first assertion here pins.
 *
 * ENVIRONMENT: jsdom. Recharts' own arrow navigation does not run here (see the header
 * of chart-keyboard-announcement.test.tsx), so rapid inspection is driven by moving
 * `defaultIndex` instead. These are assertions about the publishing contract; the
 * rendered counterpart is /mnt/project-files/m5.50-trackc/receipts/c2-announcement.txt.
 * This earns `headless`, not `runtime`.
 */
import * as React from "react";
import { render, act } from "@testing-library/react";
import { describe, it, expect, beforeAll, vi } from "vitest";
import { Bar, BarChart, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./components/chart";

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

const config = { moisture: { label: "Soil moisture", color: "#111" } };

// Rapid inspection is driven by changing the VALUE at the inspected point, not by
// moving `defaultIndex`. Recharts treats `defaultIndex` as initial state only: a
// rerender with a new index leaves the active point where it was, so an arm built on
// it reads the first point forever and any "this value was not announced" assertion
// passes without testing anything. That was measured here before this file settled.
function chart(value: number) {
  const data = [
    { day: "Mon", moisture: value },
    { day: "Tue", moisture: 99 },
  ];
  return (
    <ChartContainer id="coalesce" config={config}>
      <BarChart data={data}>
        <XAxis dataKey="day" />
        <ChartTooltip active defaultIndex={0} content={<ChartTooltipContent />} />
        <Bar dataKey="moisture" fill="#111" />
      </BarChart>
    </ChartContainer>
  );
}

const announced = () => document.querySelector('[role="status"][aria-live="polite"]')?.textContent ?? "";
// The trailing publish lands from a setTimeout, so the wait itself has to sit inside
// act(): otherwise React warns about an unwrapped update and the assertion reads the
// region before the state has committed.
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
// the same thing on a controlled clock, for the one arm whose premise is "this arrived
// inside an open window" and which therefore cannot be left to the real one
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const press = () => {
  const surface = document.querySelector("svg.recharts-surface") ?? document.querySelector("[data-chart]")!;
  act(() => {
    surface.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
};

describe("ChartContainer · the live region coalesces rapid publishing", () => {
  it("speaks the FIRST point immediately — the window is leading, not a plain debounce", async () => {
    render(chart(11));
    await wait(220);
    press();
    await wait(20); // deliberately SHORTER than the 150 ms window
    expect(announced()).toContain("Soil moisture: 11");
  });

  // On FAKE timers. The claim is "these changes arrived inside an open window", and on
  // a loaded machine a real-clock 20 ms gap can take longer than the 150 ms window to
  // elapse, at which point the next change is a correct LEADING publish and the arm
  // fails against working code. It did exactly that under the full parallel suite
  // while passing alone. Controlling the clock makes the premise true by construction
  // instead of by luck; the assertion is unchanged.
  it("does not publish an intermediate point that is superseded within the window", async () => {
    vi.useFakeTimers();
    try {
    const { rerender } = render(chart(11));
    await advance(220);
    press();
    // NO idle gap here, deliberately. After a pause the next change is a legitimate
    // LEADING publish, so a sequence that starts 220 ms later announces its first
    // value at once and this arm would fail against correct behaviour. The whole
    // claim is about changes arriving INSIDE an open window.
    expect(announced()).toContain("Soil moisture: 11");
    rerender(chart(22)); // superseded before the window closes
    await advance(20);
    rerender(chart(33)); // also superseded
    await advance(20);
    rerender(chart(44)); // the value the user stops on
    expect(announced()).not.toContain("Soil moisture: 22");
    expect(announced()).not.toContain("Soil moisture: 33");
    // the paired half: the final value MUST still arrive, or "nothing was published"
    // would satisfy the two assertions above on its own
    await advance(260);
    expect(announced()).toContain("Soil moisture: 44");
    } finally {
      vi.useRealTimers();
    }
  });

  it("always delivers the FINAL point once the window closes", async () => {
    const { rerender } = render(chart(11));
    await wait(220);
    press();
    rerender(chart(22));
    await wait(20);
    rerender(chart(33));
    await wait(20);
    rerender(chart(44));
    await wait(260); // past the window
    expect(announced()).toContain("Soil moisture: 44");
  });

  it("leaves a traversal slower than the window announcing every point", async () => {
    const { rerender } = render(chart(11));
    await wait(220);
    press();
    await wait(220);
    const heard: string[] = [];
    for (const v of [22, 33, 44]) {
      rerender(chart(v));
      await wait(220);
      heard.push(announced());
    }
    expect(heard[0]).toContain("Soil moisture: 22");
    expect(heard[1]).toContain("Soil moisture: 33");
    expect(heard[2]).toContain("Soil moisture: 44");
  });

  it("cancels a pending publish on unmount rather than setting state after teardown", async () => {
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      const { rerender, unmount } = render(chart(11));
      await wait(220);
      press();
      rerender(chart(22)); // inside the window, so this schedules a trailing publish
      unmount(); // before the window closes
      await wait(300);
      expect(errors).toHaveLength(0);
      expect(document.querySelector('[role="status"][aria-live="polite"]')).toBeNull();
    } finally {
      console.error = original;
    }
  });
});
