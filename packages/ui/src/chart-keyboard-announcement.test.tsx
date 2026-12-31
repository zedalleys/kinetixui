/**
 * Keyboard point inspection must be ANNOUNCED, not only drawn.
 *
 * Recharts' `accessibilityLayer` (on by default) makes the chart surface a focusable
 * `role="application"` and moves the active point on ArrowLeft / ArrowRight, with Enter toggling
 * it (`keyboardEventsMiddleware.js`). Measured in headless Chromium against the shipped
 * component, that inspection was invisible to assistive technology: three ArrowRights walked the
 * tooltip from "Mon 12" to "Tue 0" to "Wed No data" to "Thu -4" while the focused element kept
 * the same accessible name, carried no `aria-activedescendant`, and the page held no live region
 * at all. A sighted keyboard user could read every value; a screen reader user was told nothing.
 *
 * `ChartContainer` now owns one polite live region and `ChartTooltipContent` publishes the active
 * point into it, deriving the wording from the same rows the tooltip paints — so the two cannot
 * disagree. Hearing a value the tooltip does not show would be worse than silence.
 *
 * Two decisions here are load-bearing and are asserted because they are what would be lost first:
 *
 *   - The region is OUTSIDE the `role="img"` container, not inside it. `role="img"` makes its
 *     subtree presentational, which is the same reason this file's component keeps its state
 *     region out of that element (see the comment on `placeholder` in chart.tsx).
 *   - It speaks only after a keyboard interaction. A region that also fired on pointer movement
 *     would queue an utterance for every point crossed on the way to the wanted one. Measured in
 *     Chromium: four hover positions produced four tooltips and zero announcements.
 *
 * The modality gate is applied at RENDER rather than at publish. Gating the publish looked
 * equivalent and was not: the tooltip republishes only when the spoken text CHANGES, so a pointer
 * pass that blanked the region left a later keyboard press on the same point unable to say
 * anything. That was measured as a real failure and fixed before this file was written.
 *
 * ENVIRONMENT: jsdom, via `pnpm --filter @kinetixui/ui test`. jsdom performs no layout and
 * Recharts v3 measures in effects, so this installs a ResizeObserver reporting one fixed 600x300
 * box and forces the tooltip open with `active defaultIndex` rather than hovering. Arrow keys
 * therefore do NOT move the active point here — Recharts' own navigation is not under test. These
 * are COMPONENT-CONTRACT assertions about what the live region contains, when it is allowed to
 * contain it, and where it sits. The rendered counterpart, including real arrow navigation and
 * real pointer movement, was measured separately in headless Chromium; see
 * /mnt/project-files/m5.50-ch03/. This earns `headless`, not `runtime`.
 */
import * as React from "react";
import { render, fireEvent } from "@testing-library/react";
import { describe, it, expect, beforeAll } from "vitest";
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

// 60 ms was enough while publishing was synchronous. The live region now coalesces
// on a 150 ms leading-plus-trailing window (chart.tsx, ANNOUNCE_COALESCE_MS), because
// a 20-press burst at 25 ms was measured publishing all 21 points, one queued
// utterance each. 220 ms clears that window with margin. Every assertion below is
// unchanged: what moved is how long the instrument waits, not what it claims.
const settle = () => new Promise((r) => setTimeout(r, 220));

// Tue is a real 0 and Wed a missing reading: the two readings the announcement must not conflate.
const readings = [
  { day: "Mon", moisture: 12, temp: 18 },
  { day: "Tue", moisture: 0, temp: 19 },
  { day: "Wed", moisture: null as number | null, temp: 20 },
];

const config = {
  moisture: { label: "Soil moisture", color: "#2563eb" },
  temp: { label: "Air temp", color: "#dc2626" },
};

function chart(index: number, hideTemp = false) {
  return (
    <ChartContainer config={config} label="Soil moisture and air temperature by day">
      <BarChart data={readings}>
        <XAxis dataKey="day" />
        <ChartTooltip active defaultIndex={index} content={<ChartTooltipContent />} />
        <Bar dataKey="moisture" fill="var(--color-moisture)" />
        <Bar dataKey="temp" fill="var(--color-temp)" hide={hideTemp} />
      </BarChart>
    </ChartContainer>
  );
}

/** The live region element, found the way assistive technology would find it. */
function region() {
  const el = document.querySelector('[role="status"][aria-live="polite"]');
  if (!el) throw new Error("no polite live region rendered — every assertion below would be vacuous");
  return el;
}

const announced = () => (region().textContent ?? "").trim();

/** Open the modality gate the way a keyboard user does. */
function pressArrow(key = "ArrowRight") {
  fireEvent.keyDown(document.querySelector("[data-chart]")!, { key });
}

describe("ChartContainer · keyboard point inspection is announced", () => {
  it("renders the live region OUTSIDE the role=img container", async () => {
    render(chart(0));
    await settle();
    // If this ever starts failing, the region has been moved inside the image and the
    // announcement has silently stopped reaching assistive technology.
    expect(region().closest('[role="img"]')).toBeNull();
    expect(document.querySelector("[data-chart]")!.contains(region())).toBe(false);
  });

  it("says nothing until a keyboard interaction, even with the tooltip open", async () => {
    render(chart(0));
    await settle();
    // The tooltip IS showing Mon — this is the arm that proves silence is not just an empty chart.
    expect(document.querySelector(".recharts-tooltip-wrapper")?.textContent).toContain("Soil moisture");
    expect(announced()).toBe("");
  });

  it("announces the inspected category and every series it paints", async () => {
    render(chart(0));
    await settle();
    pressArrow();
    await settle();
    const text = announced();
    expect(text).toContain("Mon");
    expect(text).toContain("Soil moisture: 12");
    expect(text).toContain("Air temp: 18");
  });

  it("announces a missing reading as missing, in the tooltip's own words", async () => {
    render(chart(2)); // Wed: moisture missing, temp 20
    await settle();
    pressArrow();
    await settle();
    const text = announced();
    expect(text).toContain("Soil moisture: No data");
    expect(text).toContain("Air temp: 20");
    // It must not be dropped, and it must not be spoken as a zero.
    expect(text).not.toContain("Soil moisture: 0");
  });

  it("announces a real zero as zero", async () => {
    render(chart(1)); // Tue: moisture is a true 0
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("Soil moisture: 0");
    expect(announced()).not.toContain("No data");
  });

  it("does not announce a series the chart is not drawing", async () => {
    render(chart(0, true)); // temp hidden
    await settle();
    pressArrow();
    await settle();
    const text = announced();
    expect(text).toContain("Soil moisture: 12");
    expect(text).not.toContain("Air temp");
  });

  it("is not opened by a key Recharts does not navigate with", async () => {
    render(chart(0));
    await settle();
    pressArrow("a");
    await settle();
    expect(announced()).toBe("");
  });

  it("falls silent again once the pointer takes over", async () => {
    render(chart(0));
    await settle();
    pressArrow();
    await settle();
    expect(announced()).not.toBe("");
    fireEvent.pointerMove(document.querySelector("[data-chart]")!);
    await settle();
    expect(announced()).toBe("");
  });

  // M5.53 E5: the accessible full-value path, which is what makes truncating a
  // tick label acceptable at all. The ladder shortens what is PAINTED; the
  // announcement is derived from the data and the config, so it must still name
  // the category in full. An announcement built from the tick text instead would
  // leave a screen reader user with "Northern irrigation z…" and no way to the
  // real name — the inaccessible-full-label failure this asserts against.
  //
  // SCOPE, because this environment cannot show the two happening together:
  // jsdom performs no layout, so the ladder does not truncate here (measured —
  // one tick renders and it is verbatim). What this asserts is the CONTRACT that
  // makes truncation safe: the announcement is derived from the data, so no tick
  // formatter can reach it. The co-occurrence — a truncated tick and a full
  // announcement in the same painted chart — is measured in Chromium; see
  // /mnt/project-files/m5.53-fullday/charts/evidence/a11y-full-labels.json.
  it("announces the category in full, whatever the axis paints", async () => {
    const long = [
      { day: "Northern irrigation zone one", moisture: 12, temp: 18 },
      { day: "Northern irrigation zone two", moisture: 7, temp: 19 },
    ];
    render(
      <ChartContainer
        config={config}
        label="Soil moisture and air temperature by zone"
        axisLabels="adaptive"
      >
        <BarChart data={long}>
          <XAxis dataKey="day" />
          <ChartTooltip active defaultIndex={0} content={<ChartTooltipContent />} />
          <Bar dataKey="moisture" fill="var(--color-moisture)" />
        </BarChart>
      </ChartContainer>,
    );
    pressArrow();
    await settle();
    expect(announced()).toContain("Northern irrigation zone one");
    expect(announced()).not.toContain("\u2026");
  });

  it("holds no stale point once inspection ends", async () => {
    const { rerender } = render(chart(0));
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("Mon");
    rerender(
      <ChartContainer config={config} label="Soil moisture and air temperature by day">
        <BarChart data={readings}>
          <XAxis dataKey="day" />
          <ChartTooltip active={false} content={<ChartTooltipContent />} />
          <Bar dataKey="moisture" fill="var(--color-moisture)" />
          <Bar dataKey="temp" fill="var(--color-temp)" />
        </BarChart>
      </ChartContainer>,
    );
    await settle();
    expect(announced()).toBe("");
  });
});

/**
 * THE ANNOUNCEMENT MUST SAY WHAT THE TOOLTIP SHOWS, added after a Codex review of
 * #692 (review comment 4895162914).
 *
 * The region was built from the raw observation while the painted row went
 * through the consumer's `formatter`, so the "Number formatting" showcase showed
 * `$1,200.00` and said `1200`; a formatter converting units would have made the
 * spoken and the visible measurement disagree outright. The spoken form is now
 * derived from the formatted content.
 *
 * A formatter may legitimately return JSX. There is no reliable text form for an
 * element here — `String(<span/>)` is `[object Object]`, which is worse than the
 * number — so that case falls back to the observation's own wording, which is
 * what the tooltip would have painted without the formatter. That fallback is
 * asserted, because it is the arm that would be lost first.
 */
describe("ChartContainer · the announcement is derived from what the tooltip paints", () => {
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

  function formatted(props: Record<string, unknown>) {
    return (
      <ChartContainer config={config} label="Soil moisture and air temperature by day">
        <BarChart data={readings}>
          <XAxis dataKey="day" />
          <ChartTooltip active defaultIndex={0} content={<ChartTooltipContent {...props} />} />
          <Bar dataKey="moisture" fill="var(--color-moisture)" />
        </BarChart>
      </ChartContainer>
    );
  }

  it("announces the formatted value, not the raw number", async () => {
    render(formatted({ formatter: (v: unknown) => usd.format(Number(v)) }));
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("$12.00");
    expect(announced()).not.toMatch(/Soil moisture: 12$/);
  });

  it("announces a unit conversion as the reader sees it", async () => {
    // The arm that shows this is about agreement rather than decoration: a
    // formatter that changes the NUMBER must change the spoken number too.
    render(formatted({ formatter: (v: unknown) => `${Number(v) * 10} g/kg` }));
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("120 g/kg");
    expect(announced()).not.toContain("Soil moisture: 12 ");
  });

  it("falls back to the observation's own wording when a formatter returns JSX", async () => {
    render(formatted({ formatter: () => <span>12 mm</span> }));
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("Soil moisture: 12");
    expect(announced()).not.toContain("[object Object]");
  });

  it("announces the formatted category when a labelFormatter is supplied", async () => {
    render(formatted({ labelFormatter: (l: unknown) => `Day ${String(l)}` }));
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("Day Mon");
  });

  it("keeps the raw category when a labelFormatter returns JSX", async () => {
    render(formatted({ labelFormatter: (l: unknown) => <strong>{String(l)}</strong> }));
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("Mon");
    expect(announced()).not.toContain("[object Object]");
  });

  it("consults a labelFormatter once for the heading and the announcement together", async () => {
    const seen: unknown[] = [];
    render(
      formatted({
        labelFormatter: (l: unknown) => {
          seen.push(l);
          return `Day ${String(l)}`;
        },
      }),
    );
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("Day Mon");
    // One call for the category, not one per form. Recharts itself invokes the
    // tooltip content with an index before the category arrives, which is why the
    // assertion is on the DISTINCT categories seen rather than on the raw length.
    expect(seen.filter((l) => l === "Mon")).toHaveLength(1);
  });

  it("does not hand a missing observation to a formatter", async () => {
    // The painted row names a missing observation and never calls the formatter.
    // The spoken row has to agree, or a formatter would be asked to print a gap.
    const seen: unknown[] = [];
    render(
      <ChartContainer config={config} label="Soil moisture and air temperature by day">
        <BarChart data={readings}>
          <XAxis dataKey="day" />
          <ChartTooltip
            active
            defaultIndex={2}
            content={
              <ChartTooltipContent
                formatter={((v: unknown) => {
                  seen.push(v);
                  return `formatted ${String(v)}`;
                }) as never}
              />
            }
          />
          <Bar dataKey="moisture" fill="var(--color-moisture)" />
        </BarChart>
      </ChartContainer>,
    );
    await settle();
    pressArrow();
    await settle();
    expect(announced()).toContain("Soil moisture: No data");
    expect(announced()).not.toContain("formatted");
    expect(seen).not.toContain(null);
  });
});
