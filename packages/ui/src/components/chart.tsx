"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "../lib/utils";

const THEMES = { light: "", dark: ".dark" } as const;

export type ChartConfig = {
  [k in string]: {
    label?: React.ReactNode;
    icon?: React.ComponentType;
  } & ({ color?: string; theme?: never } | { color?: never; theme: Record<keyof typeof THEMES, string> });
};

type ChartContextProps = {
  config: ChartConfig;
  /**
   * Publishes the currently inspected point for assistive technology. Supplied
   * by `ChartContainer`, which owns the live region and decides whether to
   * speak — see the note on its `announce` below. Optional so that any other
   * consumer of this context keeps working unchanged.
   */
  announce?: (text: string) => void;
};
const ChartContext = React.createContext<ChartContextProps | null>(null);

/**
 * The keys Recharts' own keyboard middleware acts on — ArrowLeft / ArrowRight
 * move the active point and Enter toggles it (`keyboardEventsMiddleware.js`).
 * Pressing one of these is what marks an inspection as keyboard-driven.
 */
const ARROW_OR_ENTER = new Set(["ArrowLeft", "ArrowRight", "Enter"]);
// The coalescing window for live-region publishing. 150 ms is below the ~200 ms
// floor of deliberate repeated keypresses, so ordinary stepping is untouched,
// while key-repeat (25-50 ms) collapses to its leading and final points.
const ANNOUNCE_COALESCE_MS = 150;

/**
 * The chart's OBSERVATION CONTRACT.
 *
 * A dataset arriving from a device, an API or a spreadsheet carries more than
 * numbers, and the distinctions below are the ones that change what a reader is
 * told. They are kept separate even where two of them print the same words,
 * because collapsing them in the classifier is how a contract stops being
 * testable:
 *
 *   zero             a real measurement of 0. NOT missing. Prints "0".
 *   negative         a real measurement below 0. Prints with its sign.
 *   positive         any other finite number.
 *   missing          null or undefined — the observation was never taken.
 *   nan              NaN, usually a failed parse upstream.
 *   positiveInfinity Infinity, usually a division by zero upstream.
 *   negativeInfinity -Infinity, likewise.
 *   malformed        a value that is not a number at all: an object, a boolean,
 *                    a string that does not parse. Recharts' types allow these.
 *
 * Two rules follow, and both are asserted in the tests:
 *   - A missing observation NEVER becomes 0, and a 0 is never reported as
 *     missing. Nor is a gap interpolated: the chart draws no mark and the
 *     tooltip says so.
 *   - A non-finite or malformed value NEVER appears as valid numeric data. It
 *     is named as invalid rather than printed, because `String(NaN)` leaks a
 *     JavaScript internal to someone reading a soil-moisture chart.
 *
 * A numeric STRING is treated as the number it parses to, because Recharts
 * accepts one and charts it; rejecting it here would disagree with the mark the
 * chart actually drew.
 */
export type ObservationKind =
  | "zero"
  | "negative"
  | "positive"
  | "missing"
  | "nan"
  | "positiveInfinity"
  | "negativeInfinity"
  | "malformed";

export function classifyObservation(value: unknown): ObservationKind {
  if (value === null || value === undefined) return "missing";
  let n: number;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) n = Number(value);
  else return "malformed";
  if (Number.isNaN(n)) return "nan";
  if (n === Number.POSITIVE_INFINITY) return "positiveInfinity";
  if (n === Number.NEGATIVE_INFINITY) return "negativeInfinity";
  if (n === 0) return "zero"; // covers -0, which is a real zero
  return n < 0 ? "negative" : "positive";
}

/** The kinds that carry no usable number, so must never be printed as one. */
const NOT_A_VALUE = new Set<ObservationKind>([
  "missing",
  "nan",
  "positiveInfinity",
  "negativeInfinity",
  "malformed",
]);

/**
 * English defaults. The project has no translation layer and deliberately does
 * not grow one here: user-visible strings are overridden through individual
 * optional props, the same convention as `stateMessage` on this component and
 * `emptyMessage` / `unavailableLabel` elsewhere in the package. An Arabic app
 * passes `missingLabel="لا توجد بيانات"` and `invalidLabel="قيمة غير صالحة"`.
 */
const MISSING_LABEL = "No data";
const INVALID_LABEL = "Invalid value";

/**
 * A `tickFormatter` for a category axis whose labels are too long to fit.
 *
 * THE DEFECT THIS ANSWERS, measured in Chromium 158 with 30-character labels:
 *
 *   width   text    labels rendered
 *   390px   100%    2
 *   390px   200%    0      <- the whole category axis goes blank
 *   320px   200%    0
 *
 * The cause is not a bug to repair. `ChartContainer` sets `text-xs`, which is
 * `0.75rem`, and the SVG tick text inherits it — so at 200% text the labels
 * genuinely double in width, which is exactly what someone who set 200% text
 * asked for. Recharts then hides every label that would collide, and at that
 * size none of them fit. The chart still draws all 12 marks; it simply has an
 * unlabelled axis, and nothing on screen says so.
 *
 * WHAT WAS TRIED AND DID NOT WORK. `interval="preserveStartEnd"` still yields
 * 0 labels, so Recharts' first-and-last guarantee does not survive the case.
 * `interval={0}` and a -45 degree rotation do render labels, but they overlap
 * each other AND spill outside the chart surface, which trades a blank axis for
 * an illegible one. Shrinking the tick font would fight the user's text size,
 * which is the opposite of the fix.
 *
 * What remains is to make each label narrower. With this formatter at a cap of
 * 12 the same cases render 4 / 2 / 2 labels, none overlapping and none
 * spilling, and all 12 marks are untouched — no value, scale, axis direction or
 * geometry changes. The full text stays available on inspection: the tooltip
 * reads the label from the data and not from this formatter, and the
 * `srTable` prop carries every row for a screen reader.
 *
 * It is deliberately opt-in. Applying it by default would shorten labels on
 * every chart in the system at every width, which is a visual decision for the
 * design system's owner rather than a defect repair.
 *
 *   <XAxis dataKey="day" tickFormatter={truncateTickLabel(12)} />
 *
 * CHOOSE THE SIDE THAT TELLS THE CATEGORIES APART. Measured on the labels
 * above, a cap of 12 keeping the start renders three ticks that all read
 * "Northern ir…" — legible, distinct positions, and indistinguishable from each
 * other, because what separates these categories is the zone number at the END.
 * That is a worse failure than it looks, so `keep: "end"` is available and
 * yields "…zone 1 AM". Neither side is right in general; the one that carries
 * the distinguishing part is.
 *
 *   <XAxis dataKey="day" tickFormatter={truncateTickLabel(12, { keep: "end" })} />
 *
 * Truncation is by GRAPHEME, not by code unit, so an Arabic label with
 * combining marks or an emoji is never cut in half. Under `dir="rtl"` the kept
 * portion is still the start of the string, which the tick text's
 * `unicode-bidi: plaintext` paints at the right-hand end — so the ellipsis
 * lands on the side the text runs out, in either direction.
 */
export function truncateTickLabel(
  max = 12,
  { keep = "start", ellipsis = "\u2026" }: { keep?: "start" | "end"; ellipsis?: string } = {},
): (value: unknown) => string {
  if (!Number.isInteger(max) || max < 2) {
    throw new RangeError(`truncateTickLabel: max must be an integer of at least 2, got ${max}`);
  }
  return (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    const units = graphemes(text);
    if (units.length <= max) return text;
    if (keep === "end") {
      return ellipsis + units.slice(units.length - (max - 1)).join("").trimStart();
    }
    return units.slice(0, max - 1).join("").trimEnd() + ellipsis;
  };
}

/**
 * Grapheme clusters, so truncation never splits a character a reader would
 * think of as one. `Intl.Segmenter` is in every browser this package supports;
 * the fallback keeps the function total in an environment without it rather
 * than throwing inside a render.
 */
function graphemes(text: string): string[] {
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (!Segmenter) return [...text]; // code points, which at least never split a surrogate pair
  try {
    return Array.from(new Segmenter(undefined, { granularity: "grapheme" }).segment(text), (s) => s.segment);
  } catch {
    return [...text];
  }
}

/**
 * An estimated rendered width for a tick label, in CSS pixels.
 *
 * MEASURED, not assumed. 70 rendered tick labels in Chromium 158 were divided
 * by their own grapheme count and computed font size; the ratio is invariant
 * under text scaling (identical min/max at 12px and 24px), which is what makes
 * one multiplier legitimate:
 *
 *   script    min     max     mean
 *   Latin     0.4716  0.6137  0.5415
 *   Arabic    0.4318  0.4727  0.4419
 *
 * `CHAR_RATIO` is the Latin MAXIMUM, deliberately, so the estimate overstates
 * width. Overstating drops or shortens a label slightly sooner than strictly
 * necessary; understating lets two labels collide, and a collision is the
 * failure this whole mechanism exists to prevent. A font substantially wider
 * than the package's `system-ui` stack can still defeat it — that is a known
 * limit of estimating rather than measuring, and measuring is not available in
 * SSR or in a test environment without canvas.
 */
const CHAR_RATIO = 0.62;
/** Breathing room between two neighbouring labels, in CSS pixels. */
const TICK_GUTTER_PX = 6;
/** A truncated label shorter than this says nothing useful. */
const MIN_TRUNCATED_GRAPHEMES = 4;

export type CategoryAxisPlan = {
  /**
   * Which rung of the owner's priority ladder this plan sits on.
   * 1 every label verbatim · 2 fewer labels · 3 wrapped to two lines ·
   * 4 truncated. The ladder is strictly ordered: a lower rung is never chosen
   * when a higher one fits.
   */
  rung: 1 | 2 | 3 | 4;
  /** Label every `step`-th tick. 1 labels them all. */
  step: number;
  /** Cap in graphemes, or `null` for the untouched label. Never set for a numeric axis. */
  maxGraphemes: number | null;
  /** 1, or 2 when the label is wrapped. */
  lines: 1 | 2;
  /** How many labels this plan paints, the first and the last among them. */
  shown: number;
};

/**
 * Which tick indices a plan labels: every `step`-th, and always the last one.
 *
 * Appending the last index naively is what broke the first version. With 12
 * categories and a step of 4 it produced 0, 4, 8, 11 — and the 8-to-11 gap is
 * THREE ticks, not four, so two labels sized for a four-tick gap overlapped.
 * With 10 categories and the same step the final gap was ONE tick. The
 * crowded neighbour is therefore dropped, which keeps every gap at or above
 * `step` while still labelling both ends.
 *
 * THIS FUNCTION IS WHERE THE TWO-LABEL FLOOR LIVES. Index 0 and index n-1 are
 * always returned, so no step any rung can choose produces fewer than two
 * labels for two or more categories — and that floor is the single rule
 * separating this mechanism from the defect it answers. At 320px and 200% text
 * Recharts removes the x axis ENTIRELY: 0 labels and 0 tick groups, measured,
 * while all 12 bars and the y axis stay, leaving a bare axis line with nothing
 * on screen to say which bar is which.
 */
export function plannedTickIndices(count: number, step: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const out: number[] = [];
  for (let i = 0; i < count; i += step) out.push(i);
  const last = count - 1;
  if ((out[out.length - 1] ?? -1) !== last) {
    if (out.length > 1 && last - (out[out.length - 1] ?? 0) < step) out.pop();
    out.push(last);
  }
  return out;
}

/** The tightest spacing a set of labelled indices actually has, in ticks. */
function minimumGap(indices: readonly number[]): number {
  if (indices.length < 2) return Number.POSITIVE_INFINITY;
  let min = Number.POSITIVE_INFINITY;
  for (let i = 1; i < indices.length; i += 1) min = Math.min(min, (indices[i] ?? 0) - (indices[i - 1] ?? 0));
  return min;
}

/**
 * How much room two neighbouring labels need between their ticks, as a multiple
 * of one label's width.
 *
 * MEASURED, because the first version of this assumed 1 and five labels
 * collided. `AdaptiveTick` anchors the first label to the start of its tick and
 * the last to the end, so an edge label lies entirely on one side of its tick
 * while an interior label straddles its own. The worst adjacency therefore
 * depends on how many labels there are:
 *
 *   two labels      both are edges, each a full width inward   -> 2
 *   three or more   an edge beside an interior label           -> 1.5
 *
 * Measured failure that produced these numbers, at a 234px plot: two truncated
 * labels 208px wide, 214px apart, predicted to fit at a factor of 1 and
 * overlapping by 103px in fact.
 */
function adjacencyFactor(shown: number): number {
  return shown <= 2 ? 2 : 1.5;
}

/**
 * Decide how a category axis should present its labels at a known width.
 *
 * Pure: no DOM, no clock, no state. `measure` is injected, so the same ladder
 * runs against real text metrics in a browser and against a deterministic
 * estimate on the server and in tests.
 *
 * The ladder, in the order the design system's owner set:
 *
 *   1. keep every label complete when the space allows it;
 *   2. otherwise label fewer ticks;
 *   3. otherwise wrap onto two lines;
 *   4. otherwise truncate — and ONLY a label that is not a number.
 *
 * A quantitative axis never reaches rung 3 or 4. `1,234,567` shortened to
 * `1,234…` is not a smaller label, it is a different and smaller NUMBER, and a
 * reader has no way to tell the two apart. Such an axis keeps climbing rung 2
 * instead: fewer numbers, every one of them whole.
 */
export function planCategoryAxis({
  width,
  labels,
  fontSize,
  numeric,
  measure,
}: {
  /** Usable PLOT width for the axis, in CSS pixels — not the container's width. */
  width: number;
  labels: readonly unknown[];
  /** Computed font size of the tick text, in CSS pixels. */
  fontSize: number;
  /** True when every label is a number, which must never be shortened. */
  numeric: boolean;
  /**
   * Rendered width of a string, in CSS pixels. Defaults to the grapheme
   * estimate, which is what runs wherever text cannot be measured.
   */
  measure?: (text: string) => number;
}): CategoryAxisPlan {
  const n = labels.length;
  const verbatim: CategoryAxisPlan = { rung: 1, step: 1, maxGraphemes: null, lines: 1, shown: n };
  if (n === 0 || !(width > 0) || !(fontSize > 0)) return verbatim;

  const widthOf = measure ?? ((text: string) => graphemes(text).length * fontSize * CHAR_RATIO);
  const text = (i: number) => (labels[i] === null || labels[i] === undefined ? "" : String(labels[i]));
  const pitch = width / n;

  // The coarsest step worth trying. The two-label FLOOR is not enforced here:
  // `plannedTickIndices` always returns index 0 and index n-1, so no step can
  // produce fewer than two labels for two or more categories. An earlier
  // version carried a loop here to clamp the step toward that floor; a negative
  // control deleted the loop and the suite stayed green, which showed the loop
  // was enforcing nothing. The guard lives where it actually works.
  const coarsest = Math.max(1, n - 1);

  /**
   * Does `step` leave room for the labels it would paint, as written?
   *
   * The budget comes from the TIGHTEST gap the plan actually has, not from
   * `step`: `plannedTickIndices` can place the final label closer than a full
   * step, and sizing labels to the nominal step let them overlap there.
   */
  const spaceAt = (shownIdx: readonly number[]) =>
    pitch * Math.min(minimumGap(shownIdx), n) - TICK_GUTTER_PX;
  const fitsAt = (step: number) => {
    const shownIdx = plannedTickIndices(n, step);
    const widest = Math.max(...shownIdx.map((i) => widthOf(text(i))));
    return widest * adjacencyFactor(shownIdx.length) <= spaceAt(shownIdx);
  };

  // Rung 1. Everything fits as written.
  if (fitsAt(1)) return verbatim;

  // Rung 2. Label fewer ticks. Climb until it fits or the floor stops it; the
  // search is linear because `n` is a tick count, not a data volume.
  let step = 2;
  while (step < coarsest && !fitsAt(step)) step += 1;
  const shownIdx = plannedTickIndices(n, step);
  const shown = shownIdx.length;
  if (fitsAt(step)) return { rung: 2, step, maxGraphemes: null, lines: 1, shown };

  // A number is never wrapped or cut. Thin the axis as far as the floor allows
  // and stop: fewer whole numbers beat more fictional ones.
  if (numeric) return { rung: 2, step: coarsest, maxGraphemes: null, lines: 1, shown: plannedTickIndices(n, coarsest).length };

  const budget = spaceAt(shownIdx) / adjacencyFactor(shown);

  // Rung 3. Wrap, but only where wrapping can actually happen: a label with no
  // break opportunity cannot become two lines, and claiming otherwise would
  // skip rung 4 and leave the label overflowing.
  const shownLabels = shownIdx.map((i) => text(i));
  if (shownLabels.every((l) => wrapLabel(l).length === 2)) {
    const widestWrapped = Math.max(...shownLabels.map((l) => Math.max(...wrapLabel(l).map(widthOf))));
    if (widestWrapped <= budget) return { rung: 3, step, maxGraphemes: null, lines: 2, shown };
  }

  // Rung 4. Truncate, by grapheme, to the largest cap every painted label fits
  // inside. The cap is found by shortening rather than by dividing, so it holds
  // for real text metrics and not only for the estimate.
  let cap = Math.max(...shownLabels.map((l) => graphemes(l).length));
  const trunc = (l: string, c: number) => truncateTickLabel(Math.max(MIN_TRUNCATED_GRAPHEMES, c))(l);
  while (cap > MIN_TRUNCATED_GRAPHEMES && shownLabels.some((l) => widthOf(trunc(l, cap)) > budget)) cap -= 1;
  return { rung: 4, step, maxGraphemes: Math.max(MIN_TRUNCATED_GRAPHEMES, cap), lines: 1, shown };
}

/**
 * Measure text in the font the ticks are painted in, through one reused canvas.
 *
 * Returns `undefined` where there is no canvas — a server render, or a test
 * environment — and the planner then falls back to its grapheme estimate. That
 * fallback is the reason `planCategoryAxis` takes the measurer as an argument
 * instead of reaching for one itself: the ladder stays a pure function, and the
 * same plan is reached on the server as in a browser for any label the estimate
 * gets right.
 */
let measureCanvas: { ctx: CanvasRenderingContext2D; cache: Map<string, number> } | null | undefined;
function textMeasurer(font: string): ((text: string) => number) | undefined {
  if (measureCanvas === undefined) {
    const ctx =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    measureCanvas = ctx ? { ctx, cache: new Map() } : null;
  }
  if (!measureCanvas) return undefined;
  const { ctx, cache } = measureCanvas;
  return (text: string) => {
    const key = `${font}\u0000${text}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    ctx.font = font;
    const w = ctx.measureText(text).width;
    // An unbounded cache on a long-lived page is a leak; the axis label set is
    // small and repeats, so a modest bound keeps the hit rate without growing.
    if (cache.size > 512) cache.clear();
    cache.set(key, w);
    return w;
  };
}

/**
 * Split a label for rung 3 at the break nearest its middle, so the two lines
 * come out as even as the words allow. Returns one line when there is no break.
 */
function wrapLabel(text: string): string[] {
  const mid = text.length / 2;
  let at = -1;
  for (const m of text.matchAll(/\s+/g)) {
    if (at < 0 || Math.abs(m.index! - mid) < Math.abs(at - mid)) at = m.index!;
  }
  if (at < 0) return [text];
  return [text.slice(0, at).trimEnd(), text.slice(at).trimStart()];
}

/**
 * The formatter a plan installs. It returns `""` for a tick it does not label.
 *
 * Blanking rather than thinning is the whole mechanism. Recharts' own collision
 * handling removes the entire tick GROUP, mark and all, and at 320px / 200%
 * text it removed every one of them. `interval={0}` keeps all the groups and
 * hands the choice of which ones carry text to this function, so the count can
 * be held at or above the floor and the first and last are always among them.
 */
function adaptiveTickFormatter(plan: CategoryAxisPlan, count: number): (value: unknown, index: number) => string {
  const labelled = new Set(plannedTickIndices(count, plan.step));
  return (value, index) => {
    if (!labelled.has(index)) return "";
    const text = value === null || value === undefined ? "" : String(value);
    if (plan.maxGraphemes === null) return text;
    return truncateTickLabel(plan.maxGraphemes)(text);
  };
}

/**
 * The ladder's tick renderer, used for every rung but the first.
 *
 * It exists for two reasons a `tickFormatter` cannot serve.
 *
 * EDGE CLAMPING. Recharts centres every label on its tick, so the label on the
 * first tick reaches half its own width to the LEFT of where the axis starts.
 * Measured at 1008px with 30-character labels, that put the first label's left
 * edge 50px outside the container.
 *
 * The first and last labels are therefore nudged inward by exactly the amount
 * they would otherwise overhang, and stay centred on the nudged point. The
 * obvious fix — `text-anchor: start` on the first label and `end` on the last —
 * was implemented first and is WRONG: SVG resolves start and end against the
 * text's own base direction, so under `dir="rtl"` it anchored both labels to
 * the opposite side and every RTL cell in the matrix spilled. A measured shift
 * is geometry and does not care which way the script runs.
 *
 * TWO LINES. Recharts has no multi-line tick, so rung 3 renders the text here.
 *
 * `unicode-bidi: plaintext` is set inline: this element is created outside the
 * container's class list, and without it a signed or Latin label inside an RTL
 * chart loses the direction fix the rest of the ticks get.
 */
function AdaptiveTick(props: {
  x?: number;
  y?: number;
  payload?: { value?: unknown; index?: number };
  index?: number;
  plan: CategoryAxisPlan;
  count: number;
  fontSize: number;
  /** Half the width of one category band, which is an edge tick's room. */
  edgeRoom: number;
  measure: (text: string) => number;
  text: (value: unknown, index: number) => string;
}) {
  const { x = 0, y = 0, payload, plan, count, fontSize, edgeRoom, measure, text } = props;
  const index = payload?.index ?? props.index ?? 0;
  const label = text(payload?.value, index);
  if (!label) return null;
  const lines = plan.lines === 2 ? wrapLabel(label) : [label];
  const half = Math.max(...lines.map(measure)) / 2;
  const overhang = Math.max(0, half - edgeRoom);
  const at = index === 0 ? x + overhang : index === count - 1 ? x - overhang : x;
  return (
    <text
      x={at}
      y={y}
      className="recharts-cartesian-axis-tick-value"
      textAnchor="middle"
      style={{ unicodeBidi: "plaintext" }}
    >
      {lines.map((line, i) => (
        <tspan key={i} x={at} dy={i === 0 ? fontSize : fontSize * 1.15}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

/**
 * Read the labels a category axis will paint out of the element tree, so a plan
 * can be made before anything renders.
 *
 * The consumer owns the `<XAxis>`, not this package, so there is no prop to
 * read: the categories live in the chart element's `data` and the key to them
 * in the axis's `dataKey`. Returns `null` whenever the shape is not the plain
 * one this mechanism understands, and a `null` plan means "change nothing",
 * which is the only safe default for a tree it cannot read.
 */
function readCategoryAxis(children: React.ReactNode): {
  axis: React.ReactElement;
  labels: unknown[];
  numeric: boolean;
} | null {
  const chart = React.Children.toArray(children).find((c) => React.isValidElement(c));
  if (!React.isValidElement(chart)) return null;
  const data = (chart.props as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) return null;

  let axis: React.ReactElement | null = null;
  const walk = (node: React.ReactNode): void => {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement(child)) return;
      if (child.type === RechartsPrimitive.XAxis) axis = axis ?? child;
      walk((child.props as { children?: React.ReactNode }).children);
    });
  };
  walk((chart.props as { children?: React.ReactNode }).children);
  if (!axis) return null;

  const props = (axis as React.ReactElement).props as {
    dataKey?: unknown;
    type?: string;
    tickFormatter?: unknown;
    interval?: unknown;
    tick?: unknown;
    ticks?: unknown;
  };
  // An explicit consumer decision always wins. Overriding a formatter, an
  // interval, a tick renderer or a fixed tick list they wrote would be this
  // package silently discarding their code.
  if (props.tickFormatter || props.interval !== undefined || props.tick !== undefined || props.ticks) return null;
  if (props.type === "number") return null; // a numeric SCALE, whose ticks are not the data
  const key = props.dataKey;
  if (typeof key !== "string" && typeof key !== "number") return null;

  const labels = (data as Record<string, unknown>[]).map((row) => row?.[key as string]);
  const kinds = labels.map((v) => classifyObservation(v));
  const numeric = kinds.every((k) => k === "zero" || k === "negative" || k === "positive");
  return { axis: axis as React.ReactElement, labels, numeric };
}

/** Put the planned props on the one `<XAxis>`, leaving the rest of the tree alone. */
function withPlannedAxis(
  children: React.ReactNode,
  target: React.ReactElement,
  plan: CategoryAxisPlan,
  count: number,
  fontSize: number,
  plotWidth: number,
  measure: (text: string) => number,
): React.ReactNode {
  const text = adaptiveTickFormatter(plan, count);
  const next: Record<string, unknown> = {
    // `interval={0}` keeps every tick GROUP, which is the point: Recharts' own
    // collision handling removes the group, mark and all, and removed all of
    // them at 320px / 200% text. Which groups carry TEXT is then decided by the
    // plan, so the count never falls below the floor.
    interval: 0,
    tick: (
      <AdaptiveTick
        plan={plan}
        count={count}
        fontSize={fontSize}
        edgeRoom={plotWidth / count / 2}
        measure={measure}
        text={text}
      />
    ),
    height: Math.ceil(fontSize * (plan.lines === 2 ? 2.7 : 1.6)),
  };

  const map = (node: React.ReactNode): React.ReactNode =>
    React.Children.map(node, (child) => {
      if (!React.isValidElement(child)) return child;
      if (child === target) return React.cloneElement(child, next);
      const inner = (child.props as { children?: React.ReactNode }).children;
      if (inner === undefined) return child;
      return React.cloneElement(child, {} as never, map(inner));
    });
  return map(children);
}

/**
 * The single place a tooltip value becomes text. Both the painted tooltip and
 * the spoken announcement call it, so the two cannot disagree — a screen reader
 * hearing a value the tooltip does not show would be worse than silence.
 *
 * `formatter` is deliberately NOT called for a kind that carries no number: a
 * consumer's formatter is written for a value and need not survive NaN.
 */
function observationText(
  value: unknown,
  labels: { missing: string; invalid: string },
): { text: string; kind: ObservationKind; isValue: boolean } {
  const kind = classifyObservation(value);
  if (kind === "missing") return { text: labels.missing, kind, isValue: false };
  if (NOT_A_VALUE.has(kind)) return { text: labels.invalid, kind, isValue: false };
  return { text: Number(value).toLocaleString(), kind, isValue: true };
}

function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) throw new Error("useChart must be used within a <ChartContainer />");
  return context;
}

const ChartContainer = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div"> & {
    config: ChartConfig;
    children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
    /**
     * Text alternative for the chart (WCAG 1.1.1). A chart conveys its data by
     * colour + position, which a screen reader can't relay — pass a one-line
     * summary of what it shows and the trend. Falls back to "Chart".
     * Cartesian charts should also get `accessibilityLayer` on the Recharts
     * primitive for keyboard data-point navigation.
     */
    label?: string;
    /**
     * Render a placeholder in place of the chart. `"loading"` shows a shimmer,
     * `"empty"` / `"error"` show a message (override with `stateMessage`).
     */
    state?: "loading" | "empty" | "error";
    stateMessage?: string;
    /**
     * Visually-hidden `<table>` rendered after the chart so a screen reader can
     * read the underlying numbers. Pair with a concise `label`.
     */
    srTable?: { columns: React.ReactNode[]; rows: React.ReactNode[][] };
    /**
     * How a category axis presents labels that do not fit.
     *
     * `"adaptive"` (the default) applies the ladder in `planCategoryAxis`:
     * complete labels while they fit, then fewer of them, then two lines, then
     * truncation — and never fewer than two labels, because Recharts' own
     * collision handling removes the x axis outright at narrow widths and large
     * text (measured: 0 labels and 0 tick groups at 320px / 200%).
     *
     * `"verbatim"` is the compatibility option: it restores the behaviour
     * exactly as it was before the ladder existed, for a consumer whose layout
     * is built around the current label set. An explicit `tickFormatter`,
     * `interval`, `tick` or `ticks` on the axis also wins on its own, with no
     * prop needed here.
     */
    axisLabels?: "adaptive" | "verbatim";
  }
>(({
  id,
  className,
  children,
  config,
  label,
  state,
  stateMessage,
  srTable,
  axisLabels = "adaptive",
  role,
  "aria-label": ariaLabel,
  ...props
}, ref) => {
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`;
  const name = ariaLabel ?? label ?? "Chart";
  // While a placeholder is showing there is no chart to be an image OF, and
  // `label` describes data ("…desktop rising, mobile flat") that is not on
  // screen. Carrying role="img" + that name there states something untrue and
  // buries the live `status` / `alert` region inside an image, whose children
  // the spec makes presentational. Let the state region do the talking.
  const placeholder = Boolean(state);

  // Keyboard point inspection WORKS and is invisible to assistive technology:
  // Recharts' accessibilityLayer moves the active point on ArrowLeft/Right and
  // the tooltip repaints, but the focused <svg role="application"> keeps the
  // same accessible name, carries no aria-activedescendant, and the page has no
  // live region — measured in Chromium 158 (CH-03 §14: three ArrowRights walked
  // Mon 12 → Tue 0 → Wed "No data" → Thu -4 with nothing announced at any step).
  // So the container owns one polite live region and `ChartTooltipContent`
  // publishes into it.
  //
  // It speaks only after a keyboard interaction. A live region that also fired
  // on pointer movement would queue an utterance for every point crossed on the
  // way to the one wanted, which is why the modality is tracked rather than
  // assumed.
  // The modality is gated at RENDER, not at publish. Gating the publish looked
  // equivalent and was not: the tooltip only republishes when the spoken text
  // CHANGES, so a pointer pass that blanked the region left a later keyboard
  // press on the same point unable to say anything. Measured, then fixed here.
  //
  // `setKeyboardDriven(false)` on an already-false state is a React bail-out, so
  // tracking the pointer costs no re-render on the common path.
  //
  // Publishing is COALESCED on a leading-plus-trailing window. A live region is
  // read aloud, and `aria-live="polite"` queues rather than interrupts, so a user
  // holding ArrowRight across a long axis would hear a backlog of points they had
  // already left. Measured on a 40-point axis: a 20-press burst at 25 ms published
  // all 21 points, one utterance each.
  //
  // Leading edge, not a plain debounce: the FIRST press after a pause still speaks
  // immediately, because a deliberate single press must not feel delayed, and the
  // trailing publish guarantees the point the user actually stopped on always
  // arrives. Only superseded intermediate points are dropped. A traversal slower
  // than the window is unaffected and still announces every point.
  const [announcement, setAnnouncement] = React.useState("");
  const [keyboardDriven, setKeyboardDriven] = React.useState(false);
  const lastPublishedAt = React.useRef(0);
  const trailing = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const announce = React.useCallback((text: string) => {
    if (trailing.current !== undefined) clearTimeout(trailing.current);
    const now = Date.now();
    if (now - lastPublishedAt.current >= ANNOUNCE_COALESCE_MS) {
      lastPublishedAt.current = now;
      setAnnouncement(text);
      return;
    }
    trailing.current = setTimeout(() => {
      trailing.current = undefined;
      lastPublishedAt.current = Date.now();
      setAnnouncement(text);
    }, ANNOUNCE_COALESCE_MS);
  }, []);
  // A pending trailing publish must not outlive the chart: the mount/unmount leak
  // arm counts one live region per cycle and a stray timer would set state after
  // teardown.
  React.useEffect(
    () => () => {
      if (trailing.current !== undefined) clearTimeout(trailing.current);
    },
    [],
  );

  const chartContextValue = React.useMemo(() => ({ config, announce }), [config, announce]);

  const innerRef = React.useRef<HTMLDivElement | null>(null);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [ref],
  );

  // The adaptive axis needs the width it actually got and the font size the
  // tick text actually inherited, neither of which is knowable from props: the
  // width comes from the parent's layout and the font size from the root, which
  // is what the browser's text-size setting moves. Both are read from the
  // rendered node and kept in state.
  //
  // `null` means not measured yet — first paint, SSR, or an environment with no
  // ResizeObserver. A null measurement produces no plan and changes nothing, so
  // the unmeasured case renders exactly what `"verbatim"` renders.
  const [metrics, setMetrics] = React.useState<{ width: number; fontSize: number; font: string } | null>(null);
  React.useEffect(() => {
    const el = innerRef.current;
    if (!el || placeholder || axisLabels !== "adaptive") {
      setMetrics(null);
      return;
    }
    const read = () => {
      // The PLOT width, taken from the axis line, not the container's width:
      // the y axis and the chart's margins sit outside the plot, and planning
      // against the container overstated the budget by roughly a quarter and
      // let five labels collide at 1008px.
      //
      // The axis LINE is the right element to measure. The axis GROUP's box
      // grows with its own labels, so measuring that would feed each plan back
      // into the next one; the line spans the plot whatever the labels do, so
      // this settles after one extra pass.
      const line = el.querySelector(".recharts-xAxis .recharts-cartesian-axis-line");
      const width = line ? line.getBoundingClientRect().width : 0;
      const style = getComputedStyle(el);
      const fontSize = parseFloat(style.fontSize);
      if (!(width > 0) || !(fontSize > 0)) return;
      // The font the ticks are actually painted in, so the plan measures the
      // same text the reader sees. A single multiplier cannot do this job: over
      // 90 measured strings the width-per-grapheme ranged from 0.24 to 1.01 of
      // the font size, so one constant is either unsafe for "WWW" or wildly
      // over-cautious for everything else. The constant survives only as the
      // fallback for an environment with no canvas.
      const font = `${style.fontStyle} ${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
      setMetrics((prev) =>
        prev && Math.abs(prev.width - width) < 0.5 && prev.fontSize === fontSize && prev.font === font
          ? prev
          : { width, fontSize, font },
      );
    };
    read();
    // The axis line does not exist until the chart has painted once, so the
    // first read finds nothing and the chart renders verbatim for that frame.
    // A MutationObserver picks it up as soon as Recharts puts it in, and the
    // ResizeObserver handles every later layout change.
    const observers: { disconnect(): void }[] = [];
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(read);
      ro.observe(el);
      observers.push(ro);
    }
    if (typeof MutationObserver !== "undefined") {
      const mo = new MutationObserver(read);
      mo.observe(el, { childList: true, subtree: true });
      observers.push(mo);
    }
    return () => observers.forEach((o) => o.disconnect());
  }, [placeholder, axisLabels]);

  // The axis is read from the element tree rather than from a prop, because the
  // consumer owns the `<XAxis>`. Anything this cannot read yields `null`, and a
  // null read leaves the tree untouched.
  const read = axisLabels === "adaptive" && metrics ? readCategoryAxis(children) : null;
  const plan =
    read && metrics
      ? planCategoryAxis({
          width: metrics.width,
          labels: read.labels,
          fontSize: metrics.fontSize,
          numeric: read.numeric,
          measure: textMeasurer(metrics.font),
        })
      : null;
  const estimate = React.useCallback(
    (text: string) => graphemes(text).length * (metrics?.fontSize ?? 12) * CHAR_RATIO,
    [metrics?.fontSize],
  );
  const planned =
    read && plan && metrics && plan.rung !== 1
      ? withPlannedAxis(
          children,
          read.axis,
          plan,
          read.labels.length,
          metrics.fontSize,
          metrics.width,
          textMeasurer(metrics.font) ?? estimate,
        )
      : children;

  // The container carries the text alternative (role="img" + aria-label).
  // Recharts additionally (a) tags individual sector / dot <path>s with
  // role="img" and no <title> — redundant noise that fails axe's svg-img-alt —
  // and (b) leaves its accessibilityLayer <svg role="application"> unnamed.
  // Fix both on the rendered output; re-run on Recharts re-layout.
  React.useEffect(() => {
    const el = innerRef.current;
    if (!el || placeholder) return;
    const scrub = () => {
      el.querySelector(".recharts-surface")?.setAttribute("aria-label", name);
      el.querySelectorAll('[role="img"]:not([data-chart])').forEach((n) => n.removeAttribute("role"));
    };
    scrub();
    const mo = new MutationObserver(scrub);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [name, placeholder]);

  return (
    <ChartContext.Provider value={chartContextValue}>
      <div
        data-chart={chartId}
        data-axis-rung={plan ? plan.rung : undefined}
        ref={setRef}
        role={role ?? (placeholder ? undefined : "img")}
        aria-label={placeholder && !ariaLabel ? undefined : name}
        // Axis tick text is targeted by `.recharts-cartesian-axis-tick-value`, NOT by
        // `.recharts-cartesian-axis-tick text`. Recharts 3.10.1 puts the tick LINES under
        // `.recharts-cartesian-axis-tick` and the tick LABELS under a sibling
        // `.recharts-cartesian-axis-tick-label`, so the older descendant selector matches
        // nothing and the tick colour was never applied: measured computed `fill` was Recharts'
        // own `#666`, which is the same grey in light and dark. A plain stylesheet rule using the
        // old selector was injected into a rendered chart and did not take effect either, which
        // is what separates a wrong selector from an unbuilt utility class.
        //
        // `unicode-bidi: plaintext` on the same element is the RTL fix. Under `dir="rtl"` a
        // signed tick painted its sign on the wrong side — `-45` rendered as `45-`, measured by
        // the x position of each character rather than read off the string. `plaintext` resolves
        // each label's direction from its own first strong character, so a number is laid out
        // left-to-right while an Arabic label stays right-to-left. Measured: the sign is restored
        // and mixed Arabic/Latin labels are unchanged, each Latin run keeping its internal order.
        // Quantitative scales are NOT mirrored by this and must not be.
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-surface:focus-visible]:[outline:2px_solid_hsl(var(--ring))] [&_.recharts-surface:focus-visible]:rounded-sm [&_.recharts-cartesian-axis-tick-value]:fill-muted-foreground [&_.recharts-cartesian-axis-tick-value]:[unicode-bidi:plaintext] [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-none [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-sector]:outline-none [&_.recharts-surface]:outline-none",
          className,
        )}
        {...props}
        onKeyDown={(event) => {
          if (ARROW_OR_ENTER.has(event.key)) setKeyboardDriven(true);
          props.onKeyDown?.(event);
        }}
        onPointerMove={(event) => {
          setKeyboardDriven(false);
          props.onPointerMove?.(event);
        }}
        onPointerDown={(event) => {
          setKeyboardDriven(false);
          props.onPointerDown?.(event);
        }}
      >
        <ChartStyle id={chartId} config={config} />
        {state ? (
          <ChartState state={state} message={stateMessage} />
        ) : (
          <RechartsPrimitive.ResponsiveContainer>
            {planned as React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"]}
          </RechartsPrimitive.ResponsiveContainer>
        )}
        {srTable && !state ? <ChartSrTable {...srTable} /> : null}
      </div>
      {placeholder ? null : (
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {keyboardDriven ? announcement : ""}
        </div>
      )}
    </ChartContext.Provider>
  );
});
ChartContainer.displayName = "Chart";

const STATE_COPY = {
  loading: "Loading chart…",
  empty: "No data to show",
  error: "Couldn't load this chart",
} as const;

function ChartState({
  state,
  message,
}: {
  state: "loading" | "empty" | "error";
  message?: string;
}) {
  return (
    <div
      role={state === "error" ? "alert" : "status"}
      className={cn(
        "flex h-full w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed p-6 text-center text-xs",
        state === "error" ? "border-destructive/40 text-destructive" : "border-border text-muted-foreground",
      )}
    >
      {state === "loading" ? (
        <div aria-hidden className="flex w-full max-w-[220px] items-end justify-between gap-1.5">
          {[40, 72, 56, 88, 48, 64, 80].map((h, i) => (
            <span
              key={i}
              className="w-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none"
              style={{ height: `${h}px`, animationDelay: `${i * 90}ms` }}
            />
          ))}
        </div>
      ) : (
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.5}>
          {state === "empty" ? (
            <path d="M3 3v18h18M7 15l4-4 3 3 5-6" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d="M12 9v4m0 4h.01M10.3 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.7 3.86a2 2 0 0 0-3.42 0Z" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
      )}
      <span>{message ?? STATE_COPY[state]}</span>
    </div>
  );
}

function ChartSrTable({
  columns,
  rows,
}: {
  columns: React.ReactNode[];
  rows: React.ReactNode[][];
}) {
  return (
    <table className="sr-only">
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={i} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// This is the one spot that writes an inline <style>. `id`, the config keys and
// the colour strings are author-supplied, but harden the interpolation anyway:
// strip everything but `[\w-]` from identifiers, and drop any colour value that
// carries characters able to close the declaration or the rule.
const cssIdent = (s: string) => String(s).replace(/[^\w-]/g, "");
// keep parens (hsl(), var(), color-mix()…); reject only what can end the
// declaration, close the rule, open an at-rule, a comment, or the <style>.
const cssValue = (s: string) => (/[<>{}[\];@]|\/\*|\*\//.test(s) ? "" : s.trim());

const ChartStyle = ({ id, config }: { id: string; config: ChartConfig }) => {
  const colorConfig = Object.entries(config).filter(([, c]) => c.theme || c.color);
  if (!colorConfig.length) return null;

  const chartSelector = cssIdent(id);

  return (
    <style
      dangerouslySetInnerHTML={{
        __html: Object.entries(THEMES)
          .map(
            ([theme, prefix]) => `
${prefix} [data-chart=${chartSelector}] {
${colorConfig
  .map(([key, itemConfig]) => {
    const raw = itemConfig.theme?.[theme as keyof typeof itemConfig.theme] || itemConfig.color;
    const color = raw ? cssValue(raw) : "";
    return color ? `  --color-${cssIdent(key)}: ${color};` : null;
  })
  .join("\n")}
}
`,
          )
          .join("\n"),
      }}
    />
  );
};

// Which `config` entry does one legend / tooltip payload row describe?
//
// `nameKey` names a FIELD ON THE DATUM, not a config key: a Pie, Donut, Radial
// or Funnel gives every payload row the SAME `dataKey` (the value key), so
// resolving on `dataKey` alone collapses every series onto one config entry and
// the legend labels every slice identically. Resolution order:
//   1. `payload[nameKey]` — the datum's own series name (`nameKey="browser"`)
//   2. `item.value`, when `config` actually has an entry under it — this is how
//      a Pie legend resolves with no `nameKey` passed. Gated on presence in
//      `config` so it can never change a cartesian chart, whose legend `value`
//      IS its `dataKey`.
//   3. `dataKey`, then `"value"` — the cartesian case, unchanged.
function configKeyFor(
  item: { dataKey?: unknown; value?: unknown; payload?: unknown },
  config: ChartConfig,
  nameKey?: string,
): string {
  const datum = item.payload as Record<string, unknown> | undefined;
  if (nameKey) {
    const fromDatum = datum?.[nameKey];
    if (typeof fromDatum === "string" && fromDatum) return fromDatum;
    if (config[nameKey]) return nameKey;
  }
  if (typeof item.value === "string" && config[item.value]) return item.value;
  return `${item.dataKey ?? "value"}`;
}

/**
 * Recharts' `Tooltip`, with `filterNull` defaulted to **false**.
 *
 * Recharts drops any payload row whose value is null or undefined
 * (`Tooltip.js`: `payload.filter(e => e.value != null && …)`), and the surviving
 * length becomes `hasPayload`, which is what decides its wrapper's visibility
 * (`TooltipBoundingBox.js`). Two measured consequences, both of which make a
 * MISSING observation unreadable:
 *
 *   - one series: an active category whose only observation is missing has an
 *     empty payload, so the wrapper is HIDDEN and hovering the gap shows
 *     nothing at all. A reader cannot tell a gap in the data from a gap in the
 *     chart, or from having missed the hover target.
 *   - several series: the row simply VANISHES from a tooltip that is otherwise
 *     visible and trusted — "Wed · Air temp 20" with no sign that soil moisture
 *     was ever a series. This is the more dangerous of the two.
 *
 * `filterNull: false` keeps those rows so `ChartTooltipContent` can SAY that a
 * value is missing. It is Recharts' own documented prop, so the wrapper's
 * visibility still follows `active` and no tooltip can go stale.
 *
 * It also switches off Recharts' `hide !== true` filter, which rode on the same
 * flag — so `ChartTooltipContent` applies that part itself, honouring
 * `includeHidden`. It does NOT cost deduplication: `getUniqPayload` is a no-op
 * unless `payloadUniqBy` is passed, and Recharts does not default it. A
 * consumer who passes `payloadUniqBy` and needs it can pass `filterNull` back
 * as `true`.
 */
function ChartTooltip({
  filterNull = false,
  ...props
}: React.ComponentProps<typeof RechartsPrimitive.Tooltip>) {
  return <RechartsPrimitive.Tooltip filterNull={filterNull} {...props} />;
}
ChartTooltip.displayName = "ChartTooltip";

const ChartTooltipContent = React.forwardRef<
  HTMLDivElement,
  // Recharts v3 moved active/payload/label/coordinate to context-only props
  // (`PropertiesReadFromContext`, omitted from `TooltipProps`) — the custom
  // `content` render prop receives them back via `TooltipContentProps`.
  // Partial because `<ChartTooltip content={<ChartTooltipContent />} />`
  // constructs the element with no props — Recharts clones it with the real
  // values at render time.
  Partial<RechartsPrimitive.TooltipContentProps> &
    Omit<React.ComponentProps<"div">, "content"> & {
      hideLabel?: boolean;
      hideIndicator?: boolean;
      indicator?: "line" | "dot" | "dashed";
      nameKey?: string;
      labelKey?: string;
      /**
       * Wording for an observation that was never taken (null / undefined).
       * Defaults to "No data". The package has no translation layer, so this
       * follows the same convention as `stateMessage` here and `emptyMessage`
       * elsewhere: an Arabic app passes "لا توجد بيانات".
       */
      missingLabel?: string;
      /**
       * Wording for a value that carries no usable number — NaN, positive or
       * negative Infinity, or something that is not a number at all. Defaults
       * to "Invalid value"; in Arabic, "قيمة غير صالحة". It is deliberately a
       * SEPARATE string from `missingLabel`: "we never measured this" and "the
       * number that arrived is not one" are different facts about the data, and
       * a reader who cannot tell them apart cannot tell a sensor gap from a
       * broken feed.
       */
      invalidLabel?: string;
    }
>(
  (
    {
      active,
      payload,
      className,
      indicator = "dot",
      hideLabel = false,
      hideIndicator = false,
      label,
      labelFormatter,
      formatter,
      nameKey,
      labelKey,
      includeHidden = false,
      missingLabel: missingText = MISSING_LABEL,
      invalidLabel: invalidText = INVALID_LABEL,
    },
    ref,
  ) => {
    const { config, announce } = useChart();

    // `ChartTooltip` turns Recharts' `filterNull` off so that a missing
    // observation can be STATED rather than dropped — see the comment there.
    // That flag also carried Recharts' hidden-series filter, so apply that part
    // here: a series the chart is not drawing must not appear in a tooltip.
    const rows = (payload ?? []).filter((item) => includeHidden || item.hide !== true);
    const labelValue =
      labelKey && rows.length
        ? (((rows[0]?.payload as Record<string, unknown> | undefined)?.[labelKey] as React.ReactNode) ?? label)
        : label;
    // The spoken form of the point currently under inspection. It is derived
    // from the same `rows` the tooltip paints — including the "No data" wording
    // for a missing observation — so the two can never disagree; a screen
    // reader hearing a value the tooltip does not show would be worse than
    // silence. Publishing happens in an effect, and both run before the
    // `active` check so that going inactive CLEARS the region rather than
    // leaving the last point to be read as current.
    const announcement = React.useMemo(() => {
      const visible = (payload ?? []).filter((item) => includeHidden || item.hide !== true);
      if (!active || !visible.length) return "";
      const spoken = visible.map((item) => {
        const key = configKeyFor(
          { dataKey: item.name || item.dataKey, value: item.name, payload: item.payload },
          config,
          nameKey,
        );
        const itemName = config[key]?.label ?? item.name ?? key;
        const { text } = observationText(item.value, { missing: missingText, invalid: invalidText });
        return `${String(itemName)}: ${text}`;
      });
      const head = labelValue == null || labelValue === "" ? "" : String(labelValue);
      return head ? `${head}. ${spoken.join(". ")}` : spoken.join(". ");
    }, [active, payload, includeHidden, labelValue, config, nameKey, missingText, invalidText]);

    React.useEffect(() => {
      announce?.(announcement);
    }, [announce, announcement]);

    if (!active) return null;

    const hasLabel = !hideLabel && labelValue != null && labelValue !== "";
    const heading = hasLabel ? (labelFormatter ? labelFormatter(labelValue, rows) : labelValue) : null;

    // An ACTIVE category whose observations are ALL missing arrives here with an
    // empty `rows`, and Recharts hides its own wrapper for it
    // (TooltipBoundingBox.js: `active && hasPayload ? "visible" : "hidden"`), so
    // nothing this component renders can be seen. Returning null keeps that
    // honest rather than painting content into a hidden box. Stating "no data"
    // for such a category needs the wrapper's visibility, which is a separate
    // change with its own stale-tooltip risk — see the CH-01 report.
    if (!rows.length) return null;

    return (
      <div
        ref={ref}
        className={cn(
          "grid min-w-[8rem] items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl",
          className,
        )}
      >
        {hasLabel && <div className="font-medium">{heading}</div>}
        <div className="grid gap-1.5">
          {rows.map((item, i) => {
            const key = configKeyFor(
              { dataKey: item.name || item.dataKey, value: item.name, payload: item.payload },
              config,
              nameKey,
            );
            const itemConfig = config[key];
            const indicatorColor = (item.payload as Record<string, string>)?.fill || item.color;
            return (
              <div key={key + i} className="flex w-full items-center gap-2">
                {!hideIndicator && (
                  <div
                    className={cn("shrink-0 rounded-[2px]", {
                      "size-2.5": indicator === "dot",
                      "w-1": indicator === "line",
                      "w-0 border-[1.5px] border-dashed bg-transparent": indicator === "dashed",
                    })}
                    // The mark carries the series identity, so forced-colors
                    // must not repaint it: it would collapse every indicator
                    // to one colour while the SVG marks keep theirs. Same
                    // reason as packages/iot/src/react/device-color-control.tsx.
                    style={{ backgroundColor: indicatorColor, borderColor: indicatorColor, forcedColorAdjust: "none" }}
                  />
                )}
                <div className="flex flex-1 justify-between leading-none">
                  <span className="text-muted-foreground">{itemConfig?.label || item.name}</span>
                  {(() => {
                    // One resolver for the painted value and the spoken one, so
                    // the tooltip and the live region cannot diverge. A kind
                    // carrying no number is NAMED, never blank and never 0.
                    const obs = observationText(item.value, { missing: missingText, invalid: invalidText });
                    if (!obs.isValue) {
                      return (
                        <span className="text-muted-foreground" data-observation={obs.kind}>
                          {obs.text}
                        </span>
                      );
                    }
                    return (
                      <span
                        className="font-mono font-medium tabular-nums text-foreground"
                        data-observation={obs.kind}
                      >
                        {formatter ? formatter(item.value, item.name!, item, i, rows) : obs.text}
                      </span>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  },
);
ChartTooltipContent.displayName = "ChartTooltipContent";

const ChartLegend = RechartsPrimitive.Legend;

const ChartLegendContent = React.forwardRef<
  HTMLDivElement,
  // Recharts v3 dropped `payload` from the exported `LegendProps` (also
  // context-only now, like Tooltip's) — type it from `LegendPayload` directly.
  React.ComponentProps<"div"> & {
    payload?: ReadonlyArray<RechartsPrimitive.LegendPayload>;
    verticalAlign?: RechartsPrimitive.LegendProps["verticalAlign"];
    hideIcon?: boolean;
    nameKey?: string;
  }
>(({ className, payload, verticalAlign = "bottom", hideIcon = false, nameKey }, ref) => {
  const { config } = useChart();
  if (!payload?.length) return null;

  return (
    <div
      ref={ref}
      className={cn("flex items-center justify-center gap-4", verticalAlign === "top" ? "pb-3" : "pt-3", className)}
    >
      {payload.map((item, i) => {
        const key = configKeyFor(item, config, nameKey);
        const itemConfig = config[key];
        return (
          <div key={`${item.value ?? key}-${i}`} className="flex items-center gap-1.5">
            {!hideIcon && (
              <div
                className="size-2 shrink-0 rounded-[2px] forced-color-adjust-none"
                style={{ backgroundColor: item.color }}
              />
            )}
            {itemConfig?.label || item.value}
          </div>
        );
      })}
    </div>
  );
});
ChartLegendContent.displayName = "ChartLegendContent";

export { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, ChartStyle };
