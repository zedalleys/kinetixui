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
 * A two-element numeric array is a RANGE, and Recharts charts it as one: the
 * candlestick and box-plot examples on the charts page hand `[low, high]` to a
 * `Bar` and the chart draws the span. `classifyObservation` answers for ONE
 * observation, so it calls any array `malformed` — correct for the single-value
 * contract, and wrong for the pair. The pair then took the not-a-value path, so a
 * real measurement was replaced by the invalid wording and the consumer's
 * `formatter` was never consulted (#692 review comment 4895162904).
 *
 * A range is therefore resolved BEFORE the single-value path, and only when both
 * ends are usable numbers. Anything else — a different length, a missing end, a
 * non-finite end — stays malformed, so a BROKEN pair is still named rather than
 * printed. `classifyObservation` and `ObservationKind` keep their exact public
 * meaning: a range is not a ninth kind of one observation, it is two of them, and
 * widening that exported union would break a consumer's exhaustive switch.
 */
const RANGE_DASH = "\u2013"; // en dash: "12–18" reads as a span, not a subtraction

function rangeEnds(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [low, high] = value as [unknown, unknown];
  if (NOT_A_VALUE.has(classifyObservation(low)) || NOT_A_VALUE.has(classifyObservation(high))) return null;
  return [Number(low), Number(high)];
}

/**
 * The SPOKEN form of something the tooltip paints. A consumer's `formatter` is
 * what the reader SEES, so it is what has to be heard: announcing the raw number
 * left the "Number formatting" showcase saying `1200` while showing `$1,200.00`,
 * and a unit-converting formatter would make the spoken and the visible
 * measurement disagree outright (#692 review comment 4895162914).
 *
 * A formatter may legitimately return JSX, which has no reliable text form here —
 * stringifying an element yields `[object Object]`, which is worse than the
 * number. So JSX, and an empty string, fall back to an explicit text alternative:
 * the observation's own wording, which is what the tooltip would have painted
 * without the formatter.
 */
function spokenForm(formatted: React.ReactNode, alternative: string): string {
  if (typeof formatted === "number" && Number.isFinite(formatted)) return formatted.toLocaleString();
  if (typeof formatted === "string" && formatted.trim() !== "") return formatted;
  return alternative;
}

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
/**
 * Room Recharts leaves between a left axis's labels and its line — its own
 * `tickSize` plus `tickMargin`, in CSS pixels.
 */
const CROSS_MARGIN = 8;
/**
 * Recharts' own default left margin on the chart surface, in CSS pixels. This
 * component does not override it, and a left axis's line therefore sits at
 * `axis width + this`, which is how the usable gutter is recovered from the
 * line's x. Reading the line's x as the gutter itself overstated the room by
 * exactly these 13 pixels and let a 67px label be planned into 52px.
 */
const CHART_MARGIN_LEFT = 5;
/** Breathing room between two neighbouring labels, in CSS pixels. */
const TICK_GUTTER_PX = 6;
/** One line of tick text, as a multiple of the font size. */
const LINE_HEIGHT = 1.2;
/** A truncated label shorter than this says nothing useful. */
const MIN_TRUNCATED_GRAPHEMES = 4;
/** Recharts' own default height for a bottom axis, in CSS pixels. */
const RECHARTS_DEFAULT_AXIS_HEIGHT = 30;
/** Recharts' own default width for a left axis, in CSS pixels. */
const RECHARTS_DEFAULT_AXIS_WIDTH = 60;
/**
 * The largest share of the container a left axis's gutter may claim. Past it
 * the label is truncated instead, because an axis wider than its own plot has
 * stopped being an axis.
 */
const MAX_CROSS_SHARE = 0.4;

/**
 * The public default for `axisLabels`, as one value rather than a literal
 * buried in a parameter list. Nothing asserted this default before
 * 2026-12-02, and flipping it to `"adaptive"` left all 93 chart tests green:
 * a public behaviour change with no failing test is exactly what a pinned
 * default prevents.
 */
export const DEFAULT_AXIS_LABELS: "adaptive" | "verbatim" = "verbatim";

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
  /**
   * Which way the category axis runs. `"horizontal"` is a bottom axis, whose
   * labels sit side by side and compete for WIDTH. `"vertical"` is a left axis —
   * a horizontal bar chart — whose labels stack and compete for HEIGHT, while
   * their width is bounded by the axis's own gutter instead. The two are
   * different constraints and conflating them is why the vertical case went
   * unhandled: adaptive was inert in all 60 measured horizontal-bar cells.
   */
  orientation: "horizontal" | "vertical";
  /** How many labels this plan paints, the first and the last among them. */
  shown: number;
  /**
   * Which end of a too-long label survives truncation.
   *
   * MEASURED (M5.53-E2 A2): with `truncateTickLabel`'s default — keep the start —
   * 114 of the 240 matrix cells painted labels that were legible and
   * INDISTINGUISHABLE: three ticks all reading "Northern…", or "Unb…" twice.
   * Every one of the four text label sets was affected, because a category name
   * carries what tells it apart at the END ("… zone 1 AM", "… batch 12").
   *
   * So the side is chosen by measurement, not by default: keep the start, which
   * is the more readable of the two, unless keeping the end yields more distinct
   * painted strings. A set that differs at the front therefore keeps its front.
   */
  keep: "start" | "end";
  /**
   * For a vertical axis: the gutter width to ask Recharts for, in CSS pixels,
   * or `null` to leave its 60px default alone. That gutter is the only room a
   * left axis's labels have across it, and 60px holds barely four graphemes at
   * 200% text, which is where the last 8 of 240 measured cells failed: a
   * seven-digit number needs 98px and must not be shortened, so the only moves
   * are a wider gutter or a number lying across the bars. `null` on every
   * horizontal plan.
   */
  crossWidth: number | null;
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
/**
 * Which end of the painted labels to keep, decided by how many distinct strings
 * each side produces at this cap. Ties and a tie at zero both go to the start,
 * which is what reads better when neither side disambiguates.
 */
function keepSide(labels: readonly string[], cap: number): "start" | "end" {
  const distinct = (keep: "start" | "end") =>
    new Set(labels.map((l) => truncateForAxis(cap, keep)(l))).size;
  return distinct("end") > distinct("start") ? "end" : "start";
}

/**
 * Truncate for an adaptive axis, never cutting a run of digits in half.
 *
 * MEASURED (M5.53-E2 A5, visible in the 320px / 200% Arabic screenshots): the
 * twelfth category was painted "…2 صباحا" — the "1" of "12" fell on the far side
 * of the cut, so the label read as category 2. The axis is categorical, so no
 * numeric-axis rule forbids it, and it is the same harm: a number that is not
 * the number. The cut is therefore moved to the run's own boundary, outward
 * where the room allows and inward where it does not, and the fitting loop sees
 * the real width either way because it measures this function's output.
 */
export function truncateForAxis(max: number, keep: "start" | "end"): (value: unknown) => string {
  const digit = (g: string | undefined) => g !== undefined && /\p{Nd}/u.test(g);
  return (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    const units = graphemes(text);
    if (units.length <= max) return text;
    if (keep === "end") {
      let start = units.length - (max - 1);
      // Walk the cut OUTWARD to the beginning of the run it landed inside.
      while (start > 0 && digit(units[start]) && digit(units[start - 1])) start -= 1;
      return "\u2026" + units.slice(start).join("").trimStart();
    }
    let end = max - 1;
    while (end < units.length && digit(units[end - 1]) && digit(units[end])) end += 1;
    return units.slice(0, end).join("").trimEnd() + "\u2026";
  };
}

/**
 * The shortest cap at which the labels are still told apart, with the better
 * side kept — or their full length when no cap manages it.
 *
 * MEASURED (M5.53-E2 A3): a left axis at 200% text was granted room for the
 * four-grapheme floor and painted "…AM" four times, because the last three
 * graphemes of "Northern irrigation zone 1 AM" are shared by every label. Four
 * identical labels are legible and say nothing, so the gutter is sized to the
 * shortest label that DISTINGUISHES rather than to the bare floor. The share
 * cap still binds: this asks, it does not take.
 */
function distinguishingCap(labels: readonly string[]): number {
  const longest = Math.max(0, ...labels.map((l) => graphemes(l).length));
  const unique = new Set(labels).size;
  for (let c = MIN_TRUNCATED_GRAPHEMES; c < longest; c += 1) {
    const keep = keepSide(labels, c);
    if (new Set(labels.map((l) => truncateForAxis(c, keep)(l))).size === unique) return c;
  }
  return longest;
}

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
  orientation = "horizontal",
  crossBudget,
  consumerCross,
  crossLimit,
}: {
  /**
   * The axis's own LENGTH in CSS pixels: the plot width for a bottom axis, the
   * plot height for a left one. Not the container's width.
   */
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
  /** Which way the axis runs. See `CategoryAxisPlan.orientation`. */
  orientation?: "horizontal" | "vertical";
  /**
   * For a vertical axis only: the horizontal room the labels have, which is the
   * axis gutter's width. Density is decided by height on such an axis and
   * truncation by this, so the two constraints are independent and a left axis
   * can need both at once.
   */
  crossBudget?: number;
  /**
   * The width the CONSUMER put on the axis element, if any. Read from their
   * element rather than inferred from the measured gutter, because after this
   * plan grants a gutter the measurement is this plan's own output: inferring
   * intent from it made the grant depend on its own effect, and the request was
   * renewed or withdrawn depending on a fraction of a pixel. Measured
   * 2026-12-02 in the dashboard compositions: three runs of ONE bundle over 16
   * conditions put labels over the plot in 2, 0 and 4 cells, never the same
   * ones, always the horizontal-bar cards at the two-column breakpoint.
   */
  consumerCross?: number | null;
  /**
   * For a vertical axis only: the widest gutter it may ask for, a share of the
   * CONTAINER's width. It cannot be derived from `width`, which on a vertical
   * axis is the plot's HEIGHT, so it is measured and passed in. Zero is the one
   * dangerous value — a container width read before layout settles is zero, and
   * since no other metric moves afterwards the plan would never recompute — so
   * the caller rejects a read with no container rather than planning from it.
   */
  crossLimit?: number;
}): CategoryAxisPlan {
  const n = labels.length;
  const widthOf = measure ?? ((text: string) => graphemes(text).length * fontSize * CHAR_RATIO);
  const text = (i: number) => (labels[i] === null || labels[i] === undefined ? "" : String(labels[i]));

  // HOW WIDE A GUTTER A LEFT AXIS ASKS FOR, computed before the first return so
  // that every plan carries the request.
  //
  // The request covers what HONESTY needs and stops there: the whole number on
  // a numeric axis, which must never be shortened, and the 4-grapheme floor on
  // a text one. Granting enough for the full text was measured too — at
  // 1024px / 200% text it gave whole labels and took 354 of 1008px for the
  // axis, shrinking the plot by a third in cells that were already legible.
  // Widening the gutter is the one geometry change this ladder makes, so it is
  // spent only where the alternative is dishonest: a shortened number, or a
  // label painted across the bars because even the floor does not fit.
  // Everything past that is rung 4's business.
  //
  // THE REQUEST IS MEASURED AGAINST RECHARTS' DEFAULT, NEVER AGAINST THE GUTTER
  // THE CHART CURRENTLY HAS. Comparing it with the current gutter made it
  // oscillate: granting it widened the gutter, the wider gutter then satisfied
  // the need, the request was withdrawn, the gutter snapped back — and the same
  // cell measured both ways on alternate runs of ONE bundle. Against the fixed
  // default the request is the same number before and after it is granted, so
  // one pass is a fixed point.
  const widestFull = n === 0 ? 0 : Math.max(...labels.map((_, i) => widthOf(text(i))));
  const strings = labels.map((_, i) => text(i));
  const distinguishing = n === 0 ? MIN_TRUNCATED_GRAPHEMES : Math.max(MIN_TRUNCATED_GRAPHEMES, distinguishingCap(strings));
  const keepForGutter = n === 0 ? "start" : keepSide(strings, distinguishing);
  const widestDistinguishing =
    n === 0
      ? 0
      : Math.max(...strings.map((l) => widthOf(truncateForAxis(distinguishing, keepForGutter)(l))));
  const defaultCross = RECHARTS_DEFAULT_AXIS_WIDTH - CROSS_MARGIN;
  const haveCross = (crossBudget ?? 0) > 0 ? crossBudget! : defaultCross;
  // ONE PIXEL OF SLACK. The need is measured on a canvas and the label is
  // painted by the SVG text layout engine, and the two agree only to within a
  // fraction of a pixel. Asking for exactly the measured width left the label
  // half a pixel over its own gutter in whichever cells rounded the wrong way,
  // which read as a flaky defect: four to six cells of 240 on each run, never
  // the same four.
  const requestCross = Math.max(
    defaultCross,
    Math.min(
      Math.ceil(numeric ? widestFull : widestDistinguishing) + 1,
      Math.max(0, (crossLimit ?? 0) - CROSS_MARGIN),
    ),
  );
  // The granted gutter measures back as exactly `requestCross` of usable room,
  // which is what makes this condition a fixed point rather than a limit cycle:
  // `haveCross` then equals the request instead of exceeding it, and the request
  // is renewed rather than withdrawn. Getting that arithmetic wrong by the 13px
  // of Recharts' own margins made the axis widen and snap back on every frame,
  // and the matrix measured whichever phase it happened to catch.
  // A width the consumer put on the axis is theirs. Nothing is granted over it,
  // and the labels are planned into the room it leaves.
  const consumerRoom =
    typeof consumerCross === "number" && consumerCross > 0
      ? Math.max(0, consumerCross - CROSS_MARGIN)
      : null;
  const crossWidth =
    orientation === "vertical" && requestCross > defaultCross && consumerRoom === null
      ? Math.ceil(requestCross + CROSS_MARGIN)
      : null;
  // The room the labels really have across the axis — the granted gutter where
  // one is asked for, and otherwise whatever the consumer's own layout gives
  // them. It is NOT the request: planning a cap against room the chart does not
  // have is how a label comes to overflow a gutter the consumer narrowed.
  const roomVertical =
    orientation === "vertical"
      ? consumerRoom !== null
        ? consumerRoom
        : crossWidth === null
          ? haveCross
          : requestCross
      : (crossBudget ?? 0);

  const verbatim: CategoryAxisPlan = {
    rung: 1,
    step: 1,
    maxGraphemes: null,
    lines: 1,
    shown: n,
    orientation,
    crossWidth,
    keep: "start",
  };
  if (n === 0 || !(width > 0) || !(fontSize > 0)) return verbatim;

  const pitch = width / n;
  // On a vertical axis what competes for room along the axis is the label's
  // HEIGHT, which is the same for every label, so density stops depending on
  // the text at all.
  const alongAxis = orientation === "vertical" ? () => fontSize * LINE_HEIGHT : widthOf;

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
    const widest = Math.max(...shownIdx.map((i) => alongAxis(text(i))));
    return widest * adjacencyFactor(shownIdx.length) <= spaceAt(shownIdx);
  };

  /**
   * A vertical axis's labels can fit the stack and still overflow the gutter, so
   * the cross constraint is checked separately and can trigger truncation at any
   * rung — including rung 1, where the density is already fine.
   */
  const crossCap = (shownIdx: readonly number[]): number | null => {
    if (orientation !== "vertical" || !(roomVertical > 0)) return null;
    const shownLabels = shownIdx.map((i) => text(i));
    if (shownLabels.every((l) => widthOf(l) <= roomVertical)) return null;
    let cap = Math.max(...shownLabels.map((l) => graphemes(l).length));
    while (
      cap > MIN_TRUNCATED_GRAPHEMES &&
      shownLabels.some((l) => widthOf(truncateForAxis(cap, keepSide(shownLabels, cap))(l)) > roomVertical)
    ) {
      cap -= 1;
    }
    return Math.max(MIN_TRUNCATED_GRAPHEMES, cap);
  };

  // Rung 1. Everything fits as written.
  if (fitsAt(1)) {
    const cap = crossCap(plannedTickIndices(n, 1));
    if (cap === null || numeric) return verbatim;
    return { rung: 4, step: 1, maxGraphemes: cap, lines: 1, shown: n, orientation, crossWidth,
      keep: keepSide(plannedTickIndices(n, 1).map((i) => text(i)), cap) };
  }

  // Rung 2. Label fewer ticks. Climb until it fits or the floor stops it; the
  // search is linear because `n` is a tick count, not a data volume.
  let step = 2;
  while (step < coarsest && !fitsAt(step)) step += 1;
  const shownIdx = plannedTickIndices(n, step);
  const shown = shownIdx.length;
  if (fitsAt(step)) {
    const cap = crossCap(shownIdx);
    if (cap === null || numeric)
      return { rung: 2, step, maxGraphemes: null, lines: 1, shown, orientation, crossWidth, keep: "start" };
    return { rung: 4, step, maxGraphemes: cap, lines: 1, shown, orientation, crossWidth,
      keep: keepSide(shownIdx.map((i) => text(i)), cap) };
  }

  // A number is never wrapped or cut. Thin the axis as far as the floor allows
  // and stop: fewer whole numbers beat more fictional ones.
  if (numeric) {
    const idx = plannedTickIndices(n, coarsest);
    return { rung: 2, step: coarsest, maxGraphemes: null, lines: 1, shown: idx.length, orientation, crossWidth, keep: "start" };
  }

  const budget = spaceAt(shownIdx) / adjacencyFactor(shown);

  // Rung 3. Wrap, but only where wrapping can actually happen: a label with no
  // break opportunity cannot become two lines, and claiming otherwise would
  // skip rung 4 and leave the label overflowing.
  const shownLabels = shownIdx.map((i) => text(i));
  // Wrapping a vertical axis's label makes its stack TALLER, which is the very
  // dimension that is short, so rung 3 is skipped there.
  if (orientation === "horizontal" && shownLabels.every((l) => wrapLabel(l).length === 2)) {
    const widestWrapped = Math.max(...shownLabels.map((l) => Math.max(...wrapLabel(l).map(widthOf))));
    if (widestWrapped <= budget)
      return { rung: 3, step, maxGraphemes: null, lines: 2, shown, orientation, crossWidth, keep: "start" };
  }

  // Rung 4. Truncate, by grapheme, to the largest cap every painted label fits
  // inside. The cap is found by shortening rather than by dividing, so it holds
  // for real text metrics and not only for the estimate.
  const cap = Math.max(...shownLabels.map((l) => graphemes(l).length));
  const roomAcross = orientation === "vertical" && roomVertical > 0 ? Math.min(budget, roomVertical) : budget;
  // The cap is found by shortening rather than by dividing, so it holds for real
  // text metrics and not only for the estimate — and it is fitted with the side
  // that will actually be PAINTED, because the same number of graphemes taken
  // from the other end is a different set of glyphs and a different width.
  const fit = (keep: "start" | "end") => {
    let c = cap;
    const trunc = (l: string, n: number) =>
      truncateForAxis(Math.max(MIN_TRUNCATED_GRAPHEMES, n), keep)(l);
    while (c > MIN_TRUNCATED_GRAPHEMES && shownLabels.some((l) => widthOf(trunc(l, c)) > roomAcross)) c -= 1;
    return Math.max(MIN_TRUNCATED_GRAPHEMES, c);
  };
  const keep = keepSide(shownLabels, fit("start"));
  const finalCap = fit(keep);
  return { rung: 4, step, maxGraphemes: finalCap, lines: 1, shown, orientation, crossWidth, keep };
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
    return truncateForAxis(plan.maxGraphemes, plan.keep)(text);
  };
}

/**
 * The ladder's tick renderer, used for every rung but the first.
 *
 * It exists for two reasons a `tickFormatter` cannot serve.
 *
 * EDGE CLAMPING. Recharts centres every label on its tick, so a label on an end
 * tick reaches half its own width past where the axis stops. Measured at 1008px
 * with 30-character labels, that put the first label's left edge 50px outside
 * the container.
 *
 * Every label is therefore CLAMPED into the plot's own bounds, which arrive as
 * `from` and `to` in the same user units as the tick's own `x`/`y`. Two earlier
 * versions were wrong in instructive ways:
 *
 *   `text-anchor: start` on the first label and `end` on the last resolves
 *   against the TEXT's base direction, not the screen, so under `dir="rtl"` it
 *   anchored both to the opposite side and every RTL cell spilled.
 *
 *   Nudging inward by `half - plotWidth / count / 2` assumes the end tick sits
 *   at the centre of a band with half a band to spare. That holds for a bar
 *   chart and is FALSE for a line or area chart, whose first and last points sit
 *   ON the plot edge with no room at all: measured, the last label overhung the
 *   container by 34px at 1024px, in 115 of 240 cells. Clamping to the measured
 *   bounds makes no assumption about the scale's shape.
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
  textAnchor?: "start" | "middle" | "end" | "inherit";
  plan: CategoryAxisPlan;
  fontSize: number;
  /** The plot's own bounds along the axis, in the tick's user units. */
  bounds: { from: number; to: number };
  measure: (text: string) => number;
  text: (value: unknown, index: number) => string;
}) {
  // `count` is deliberately absent: an end label used to be identified by its
  // index so it could be nudged, and the clamp now applies to every label
  // uniformly, which is both simpler and correct for a scale whose end ticks
  // sit on the plot edge.
  const { x = 0, y = 0, payload, plan, fontSize, bounds, measure, text } = props;
  const index = payload?.index ?? props.index ?? 0;
  const label = text(payload?.value, index);
  if (!label) return null;
  const lines = plan.lines === 2 ? wrapLabel(label) : [label];
  const clamp = (v: number, half: number) =>
    // A plot narrower than the label leaves nothing to clamp into; centring it
    // is then the least-bad placement and the plan's truncation rung is what
    // keeps it inside.
    bounds.to - bounds.from <= half * 2 ? v : Math.min(Math.max(v, bounds.from + half), bounds.to - half);
  if (plan.orientation === "vertical") {
    const at = clamp(y, (fontSize * lines.length) / 2);
    // A LEFT AXIS'S LABEL IS PLACED GEOMETRICALLY, NOT BY ANCHOR. `text-anchor`
    // resolves against the TEXT's base direction, not the geometry, so `"end"`
    // paints to the LEFT of `x` in a Latin label and to the RIGHT of it in an
    // Arabic one: measured, that put the labels of 30 RTL horizontal-bar cells
    // on top of the bars. Anchoring in the middle and placing the middle by
    // hand is direction-independent, and the same trap cost a measurement pass
    // on the horizontal axis's edge labels one milestone earlier.
    const half = Math.max(...lines.map(measure)) / 2;
    const atX = Math.max(x - half, half);
    return (
      <text
        x={atX}
        y={at}
        className="recharts-cartesian-axis-tick-value"
        textAnchor="middle"
        style={{ unicodeBidi: "plaintext" }}
      >
        {lines.map((line, i) => (
          <tspan key={i} x={atX} dy={i === 0 ? fontSize * 0.32 : fontSize * 1.15}>
            {line}
          </tspan>
        ))}
      </text>
    );
  }
  const at = clamp(x, Math.max(...lines.map(measure)) / 2);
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
  orientation: "horizontal" | "vertical";
} | null {
  const chart = React.Children.toArray(children).find((c) => React.isValidElement(c));
  if (!React.isValidElement(chart)) return null;
  const data = (chart.props as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) return null;

  // EITHER axis can be the category axis. A horizontal bar chart
  // (`layout="vertical"`) puts the categories on the Y axis, and looking only
  // for an XAxis left adaptive inert in all 60 measured horizontal-bar cells.
  let axis: React.ReactElement | null = null;
  let orientation: "horizontal" | "vertical" = "horizontal";
  const walk = (node: React.ReactNode): void => {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement(child)) return;
      const isX = child.type === RechartsPrimitive.XAxis;
      const isY = child.type === RechartsPrimitive.YAxis;
      if ((isX || isY) && !axis) {
        const key = (child.props as { dataKey?: unknown }).dataKey;
        const kind = (child.props as { type?: string }).type;
        // The category axis is the one bound to the data and not a number
        // scale. Both tests matter: a vertical bar chart's YAxis has no
        // dataKey, and a horizontal one's XAxis carries `type="number"`.
        if (key !== undefined && kind !== "number") {
          axis = child;
          orientation = isY ? "vertical" : "horizontal";
        }
      }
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
  const key = props.dataKey;
  if (typeof key !== "string" && typeof key !== "number") return null;

  const labels = (data as Record<string, unknown>[]).map((row) => row?.[key as string]);
  const kinds = labels.map((v) => classifyObservation(v));
  const numeric = kinds.every((k) => k === "zero" || k === "negative" || k === "positive");
  return { axis: axis as React.ReactElement, labels, numeric, orientation };
}

/** Put the planned props on the one `<XAxis>`, leaving the rest of the tree alone. */
function withPlannedAxis(
  children: React.ReactNode,
  target: React.ReactElement,
  plan: CategoryAxisPlan,
  count: number,
  fontSize: number,
  bounds: { from: number; to: number },
  measure: (text: string) => number,
): React.ReactNode {
  const text = adaptiveTickFormatter(plan, count);
  const needed = Math.ceil(fontSize * (plan.lines === 2 ? 2.7 : 1.6));
  const next: Record<string, unknown> = {
    // `interval={0}` keeps every tick GROUP, which is the point: Recharts' own
    // collision handling removes the group, mark and all, and removed all of
    // them at 320px / 200% text. Which groups carry TEXT is then decided by the
    // plan, so the count never falls below the floor.
    interval: 0,
    tick: (
      <AdaptiveTick
        plan={plan}
        fontSize={fontSize}
        bounds={bounds}
        measure={measure}
        text={text}
      />
    ),
    // HEIGHT IS SET ONLY WHEN THE DEFAULT WOULD NOT HOLD THE TEXT. Recharts'
    // default bottom-axis height is 30px, enough for one line at 100% text.
    // Setting it unconditionally looked harmless and moved the plot in 180 of
    // 240 measured cells — a taller or shorter plotting area is a visual change
    // nobody asked for, and this ladder is supposed to change labels only. Two
    // lines, or one line at 200% text, genuinely need more.
    ...(plan.orientation === "horizontal" && needed > RECHARTS_DEFAULT_AXIS_HEIGHT
      ? { height: needed }
      : {}),
    // A left axis's gutter is widened on the same terms: only when the 60px
    // default cannot hold the label, and never past the share of the container
    // the plan may claim. Past that share the label stays cut and the
    // limitation is documented rather than hidden.
    ...(plan.crossWidth !== null ? { width: plan.crossWidth } : {}),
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
 * Take the extra tab stop off every `<Pie>` in the tree.
 *
 * Recharts gives the pie's own `<g>` `tabIndex={0}` on top of the chart surface's stop. That second stop has no
 * role and no name, and no key does anything on it: ArrowLeft / ArrowRight are handled on the surface, which
 * `ChartContainer` names. `rootTabIndex` is the library's own prop for it, so an explicit one always wins.
 *
 * The pie is recognised by the `displayName` Recharts gives it. Comparing with the imported `Pie` would put the pie
 * code in the bundle of every chart. An app's own component named "Pie" receives the prop too.
 */
function withoutPieTabStop(children: React.ReactNode): React.ReactNode {
  let found = false;
  const map = (node: React.ReactNode): React.ReactNode =>
    React.Children.map(node, (child) => {
      if (!React.isValidElement(child)) return child;
      if ((child.type as { displayName?: string }).displayName === "Pie") {
        if ((child.props as { rootTabIndex?: number }).rootTabIndex !== undefined) return child;
        found = true;
        return React.cloneElement(child as React.ReactElement<{ rootTabIndex?: number }>, { rootTabIndex: -1 });
      }
      const inner = (child.props as { children?: React.ReactNode }).children;
      if (inner === undefined || typeof inner === "function") return child;
      return React.cloneElement(child, {} as never, map(inner));
    });
  const mapped = map(children);
  // a chart with no pie keeps the exact tree its consumer wrote
  return found ? mapped : children;
}

/** English defaults, as above. An `ariaLabel` on `<Brush>` replaces both. */
const BRUSH_HANDLE_NAMES = ["Range start", "Range end"] as const;

type BrushModel = {
  /** The chart's rows. Recharts starts the range again whenever this array is replaced. */
  data: readonly unknown[];
  startIndex?: number;
  endIndex?: number;
  ariaLabel?: string;
  /** What the row at this index is called: the same value the brush paints beside a handle. */
  text: (index: number) => string;
};

/**
 * The chart's `<Brush>`, read out of the element tree, or `null` when there is none this can see. It is recognised by
 * the `displayName` Recharts gives it: comparing with the imported `Brush` would load the brush in every chart.
 */
function readBrush(children: React.ReactNode): BrushModel | null {
  const chart = React.Children.toArray(children).find((c) => React.isValidElement(c));
  if (!React.isValidElement(chart)) return null;
  const { data, children: inside } = chart.props as { data?: unknown; children?: React.ReactNode };
  if (!Array.isArray(data) || data.length === 0) return null;
  const find = (node: React.ReactNode): React.ReactElement | undefined => {
    for (const child of React.Children.toArray(node)) {
      if (!React.isValidElement(child)) continue;
      if ((child.type as { displayName?: string }).displayName === "Brush") return child;
      const nested = find((child.props as { children?: React.ReactNode }).children);
      if (nested) return nested;
    }
    return undefined;
  };
  const brush = find(inside);
  if (!brush) return null;

  const { dataKey, tickFormatter, startIndex, endIndex, ariaLabel } = brush.props as {
    dataKey?: unknown;
    tickFormatter?: (value: unknown, index: number) => React.ReactNode;
    startIndex?: number;
    endIndex?: number;
    ariaLabel?: string;
  };
  const valueAt = (index: number): unknown => {
    const row = data[index] as Record<string, unknown> | undefined;
    if (dataKey === undefined) return index;
    if (typeof dataKey === "function") return dataKey(row);
    const key = String(dataKey);
    return row && key in row
      ? row[key]
      : key.split(".").reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], row);
  };
  return {
    data,
    startIndex,
    endIndex,
    ariaLabel,
    text: (index) => {
      const value = valueAt(index);
      if (tickFormatter) return spokenForm(tickFormatter(value, index), String(value ?? ""));
      const name = (data[index] as { name?: unknown } | undefined)?.name;
      return String((dataKey === undefined && typeof name === "string" ? name : value) ?? "");
    },
  };
}

/** The rows a brush shows, first and last, and what they were worked out from. */
type BrushRange = { from: number; to: number; chart: Element | null; data: unknown; startIndex?: number; endIndex?: number };

/**
 * The range Recharts shows, kept by its own rules: new data, or a new chart, starts from `startIndex` and `endIndex`
 * or from every row; a changed index prop moves its end; anything a person does arrives through `onChange`.
 *
 * It is NOT read from where the handles are drawn. After new data Recharts 3.10 and 3.11 draw them at both ends while
 * the chart shows the rows `startIndex` and `endIndex` ask for, so a position would name rows that are not shown.
 */
function nextBrushRange(before: BrushRange | null, model: BrushModel, chart: Element | null): BrushRange {
  const { data, startIndex, endIndex } = model;
  const same = before !== null && before.data === data && before.chart === chart;
  if (same && before.startIndex === startIndex && before.endIndex === endIndex) return before;
  return {
    from: startIndex ?? (same ? before.from : 0),
    to: endIndex ?? (same ? before.to : data.length - 1),
    chart,
    data,
    startIndex,
    endIndex,
  };
}

/** The same tree, with the chart's `<Brush>` also reporting its range to `onRange`. The app's `onChange` still runs. */
function withBrushRange(children: React.ReactNode, onRange: (from: number, to: number) => void): React.ReactNode {
  let found = false;
  const map = (node: React.ReactNode): React.ReactNode =>
    React.Children.map(node, (child) => {
      if (found || !React.isValidElement(child)) return child;
      if ((child.type as { displayName?: string }).displayName === "Brush") {
        found = true;
        type OnChange = (next: { startIndex?: number; endIndex?: number }) => void;
        const { onChange } = child.props as { onChange?: OnChange };
        return React.cloneElement(child as React.ReactElement<{ onChange?: OnChange }>, {
          onChange: (next) => {
            if (next.startIndex !== undefined && next.endIndex !== undefined) onRange(next.startIndex, next.endIndex);
            onChange?.(next);
          },
        });
      }
      const inner = (child.props as { children?: React.ReactNode }).children;
      if (inner === undefined || typeof inner === "function") return child;
      return React.cloneElement(child, {} as never, map(inner));
    });
  return map(children);
}

/**
 * Give each Brush handle its own name, a value from the data, and the limits the arrow keys keep it to.
 *
 * Recharts gives both handles one name, often "Min value: undefined, Max value: undefined", no limits, and the
 * handle's PIXEL position as `aria-valuenow`. No prop changes the last two, so they are corrected on the rendered
 * handles. `pixels` keeps the position Recharts wrote, which only says which of the two handles is on the left. In a
 * chart synchronised with `syncId`, Recharts moves the range without moving the other chart's handles or calling its
 * `onChange`, so those keep describing the range they were left on.
 */
function describeBrush(root: Element, model: BrushModel, range: BrushRange, pixels: WeakMap<Element, number>) {
  const handles = [...root.querySelectorAll(".recharts-brush > .recharts-brush-traveller")].map((element) => {
    const x = pixels.get(element) ?? Number(element.getAttribute("aria-valuenow"));
    pixels.set(element, x);
    return { element, x };
  });
  // the handles can be dragged past each other; the left one is always the start of the range
  const [start, end] = handles.sort((a, b) => a.x - b.x);
  if (!start || !end) return;
  const describe = (element: Element, name: string, row: number, min: number, max: number) => {
    const set = (attribute: string, value: string) => {
      if (element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
    };
    if (!model.ariaLabel) set("aria-label", name);
    // positions count from 1, as a person would
    set("aria-valuenow", String(row + 1));
    set("aria-valuemin", String(min + 1));
    set("aria-valuemax", String(max + 1));
    const text = model.text(row);
    if (text) set("aria-valuetext", text);
    else element.removeAttribute("aria-valuetext");
  };
  const last = model.data.length - 1;
  const clamp = (row: number) => Math.min(last, Math.max(0, row));
  const from = clamp(range.from);
  const to = clamp(range.to);
  describe(start.element, BRUSH_HANDLE_NAMES[0], from, 0, Math.max(from, to - 1));
  describe(end.element, BRUSH_HANDLE_NAMES[1], to, Math.min(to, from + 1), last);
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
): { text: string; kind: ObservationKind | "range"; isValue: boolean } {
  const ends = rangeEnds(value);
  if (ends) {
    return {
      text: `${ends[0].toLocaleString()}${RANGE_DASH}${ends[1].toLocaleString()}`,
      kind: "range",
      isValue: true,
    };
  }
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
     * The DEFAULT HERE IS `"verbatim"`: Recharts' own behaviour, unchanged, so
     * no existing chart changes appearance unless its consumer asks.
     *
     * The owner has decided (2026-12-03, D2) that the adaptive ladder is the
     * INTENDED FUTURE DEFAULT, with `"verbatim"` preserved as the legacy
     * opt-out. That flip is a separate candidate — branch
     * `claude/m553-e2-charts-adaptive-default` — and is deferred beyond 0.28.0
     * (D1), so this release keeps `"verbatim"` and nothing here is pre-empted.
     * When the flip lands, `axisLabels="verbatim"` reproduces today's rendering
     * exactly: measured identical to the pre-adaptive build `488171ca` in 240
     * of 240 cells. Evidence: /mnt/project-files/m5.55-integration-closure/.
     * (An earlier default-adaptive variant also exists at `ab907f06`, from
     * before this default was pinned.)
     *
     * `"adaptive"` applies the ladder in `planCategoryAxis`:
     * complete labels while they fit, then fewer of them, then two lines, then
     * truncation — and never fewer than two labels, because Recharts' own
     * collision handling removes the x axis outright at narrow widths and large
     * text (measured: 0 labels and 0 tick groups at 320px / 200%).
     *
     * An explicit `tickFormatter`, `interval`, `tick` or `ticks` on the axis
     * wins on its own, with no prop needed here.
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
  axisLabels = DEFAULT_AXIS_LABELS,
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
  const [metrics, setMetrics] = React.useState<{
    width: number;
    fontSize: number;
    font: string;
    from: number;
    to: number;
    cross: number;
    container: number;
  } | null>(null);
  // Which axis to measure is known only from the element tree, which the effect
  // cannot re-read without re-running every render; a ref carries it in.
  const orientationRef = React.useRef<"horizontal" | "vertical">("horizontal");
  orientationRef.current = readCategoryAxis(children)?.orientation ?? "horizontal";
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
      //
      // Its x1/x2/y1/y2 ATTRIBUTES are read rather than its bounding box,
      // because a tick renderer is handed `x`/`y` in these same user units and a
      // clamp has to be expressed in the coordinate space it is applied in.
      const vertical = orientationRef.current === "vertical";
      const group = el.querySelector(vertical ? ".recharts-yAxis" : ".recharts-xAxis");
      const line = group?.querySelector(".recharts-cartesian-axis-line");
      const num = (name: string) => Number(line?.getAttribute(name) ?? Number.NaN);
      const from = vertical ? num("y1") : num("x1");
      const to = vertical ? num("y2") : num("x2");
      const width = Number.isFinite(from) && Number.isFinite(to) ? Math.abs(to - from) : 0;
      // A left axis's labels are bounded horizontally by the gutter between the
      // surface's edge and where the plot begins, which is the axis line's own
      // x. The axis GROUP's box was measured here first and is wrong for the
      // same reason it is wrong along the axis: the group CONTAINS the labels,
      // so its width grows with them and every plan would feed the next.
      const cross = vertical ? num("x1") - CHART_MARGIN_LEFT - CROSS_MARGIN : 0;
      // The CONTAINER's inner width, which is what bounds how wide a gutter may
      // be asked for. A different measurement from `width` above: that one is
      // the plot — its HEIGHT, on a vertical axis — and a gutter is paid for out
      // of the whole.
      const container = el.clientWidth;
      const style = getComputedStyle(el);
      const fontSize = parseFloat(style.fontSize);
      // A ZERO CONTAINER IS REJECTED RATHER THAN PLANNED FROM: it is what a read
      // before layout settles returns, nothing else would move afterwards, and
      // the plan would keep a narrow gutter for the life of the chart.
      if (!(width > 0) || !(fontSize > 0) || !(container > 0)) return;
      // The font the ticks are actually painted in, so the plan measures the
      // same text the reader sees. A single multiplier cannot do this job: over
      // 90 measured strings the width-per-grapheme ranged from 0.24 to 1.01 of
      // the font size, so one constant is either unsafe for "WWW" or wildly
      // over-cautious for everything else. The constant survives only as the
      // fallback for an environment with no canvas.
      const font = `${style.fontStyle} ${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
      const next = { width, fontSize, font, from: Math.min(from, to), to: Math.max(from, to), cross, container };
      setMetrics((prev) =>
        prev &&
        Math.abs(prev.width - width) < 0.5 &&
        prev.fontSize === fontSize &&
        prev.font === font &&
        Math.abs(prev.from - next.from) < 0.5 &&
        Math.abs(prev.cross - next.cross) < 0.5 &&
        Math.abs(prev.container - next.container) < 0.5
          ? prev
          : next,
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
    // ONE RE-READ ON THE NEXT FRAME, and one after the fonts settle. Neither
    // observer notices a change in TEXT SIZE: nothing is added or removed and
    // the box need not resize, so a first read taken before the style recalc
    // has flushed keeps a 16px measurement for the life of the chart. Measured,
    // that left 4 of 240 cells planning against the wrong font on some runs and
    // not others, from one bundle — the same cell legible or not by luck.
    const raf =
      typeof requestAnimationFrame === "undefined" ? null : requestAnimationFrame(() => read());
    void document.fonts?.ready?.then(() => read()).catch(() => {});
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      observers.forEach((o) => o.disconnect());
    };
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
          orientation: read.orientation,
          crossBudget: metrics.cross,
          consumerCross:
            typeof (read.axis.props as { width?: unknown }).width === "number"
              ? ((read.axis.props as { width: number }).width)
              : null,
          crossLimit: metrics.container * MAX_CROSS_SHARE,
        })
      : null;
  const estimate = React.useCallback(
    (text: string) => graphemes(text).length * (metrics?.fontSize ?? 12) * CHAR_RATIO,
    [metrics?.fontSize],
  );
  const planned =
    // A rung-1 plan that still carries a gutter request has to be applied too:
    // the labels are verbatim, the room they need is not what Recharts gives.
    read && plan && metrics && (plan.rung !== 1 || plan.crossWidth !== null)
      ? withPlannedAxis(
          children,
          read.axis,
          plan,
          read.labels.length,
          metrics.fontSize,
          { from: metrics.from, to: metrics.to },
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

  const brush = readBrush(children);
  const hasBrush = brush !== null;
  const brushRef = React.useRef(brush);
  brushRef.current = brush;
  const brushPixels = React.useRef(new WeakMap<Element, number>());
  const brushRange = React.useRef<BrushRange | null>(null);
  const onBrushRange = React.useCallback((from: number, to: number) => {
    if (brushRange.current) brushRange.current = { ...brushRange.current, from, to };
    // at the end of a drag only the range changes, not a handle, so there is no mutation to wait for
    queueMicrotask(() => refreshBrush.current?.());
  }, []);
  const refreshBrush = React.useRef<(() => void) | null>(null);
  React.useEffect(() => {
    const el = innerRef.current;
    if (!el || placeholder || !hasBrush) return;
    // Every `aria-valuenow` record seen here is Recharts moving a handle: our own writes are taken off the queue.
    const keepPixels = (records: MutationRecord[]) => {
      for (const { target, attributeName } of records) {
        if (attributeName === "aria-valuenow") {
          brushPixels.current.set(target as Element, Number((target as Element).getAttribute(attributeName)));
        }
      }
    };
    const update = (records: MutationRecord[]) => {
      keepPixels(records);
      const model = brushRef.current;
      if (model) {
        brushRange.current = nextBrushRange(brushRange.current, model, el.querySelector(".recharts-wrapper"));
        describeBrush(el, model, brushRange.current, brushPixels.current);
      }
      mo.takeRecords();
    };
    const mo = new MutationObserver(update);
    mo.observe(el, { childList: true, subtree: true, attributeFilter: ["aria-valuenow", "aria-label"] });
    refreshBrush.current = () => update(mo.takeRecords());
    refreshBrush.current();
    return () => {
      keepPixels(mo.takeRecords());
      mo.disconnect();
      refreshBrush.current = null;
    };
  }, [hasBrush, placeholder]);
  // new data can rename the rows without moving a handle
  React.useEffect(() => refreshBrush.current?.());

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
        // Only Recharts' DEFAULT ink is replaced, so a colour the app sets on the axis wins. The default is `#666`
        // on both supported lines, written differently: 3.10 as a `fill` attribute, which any class beats, and
        // 3.11 as an inline style too, which only `!important` beats. An app that asks for exactly `#666` on an
        // axis cannot be told apart from the default.
        //
        // `unicode-bidi: plaintext` on the same element is the RTL fix. Under `dir="rtl"` a
        // signed tick painted its sign on the wrong side — `-45` rendered as `45-`, measured by
        // the x position of each character rather than read off the string. `plaintext` resolves
        // each label's direction from its own first strong character, so a number is laid out
        // left-to-right while an Arabic label stays right-to-left. Measured: the sign is restored
        // and mixed Arabic/Latin labels are unchanged, each Latin run keeping its internal order.
        // Quantitative scales are NOT mirrored by this and must not be.
        //
        // Recharts' other fixed inks fail 4.5:1 too: #808080 on labels and angle axes, #ccc on radius axes. Only those
        // exact defaults follow the theme.
        // Text Recharts paints in a series' colour is left alone. Measured by scripts/chart-text-browser.mjs.
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-surface:focus-visible]:[outline:2px_solid_hsl(var(--ring))] [&_.recharts-surface:focus-visible]:rounded-sm [&_.recharts-cartesian-axis-tick-value:is(:not([fill]),[fill='#666'])]:fill-muted-foreground [&_.recharts-cartesian-axis-tick-value[style*='fill:_rgb(102,_102,_102)']]:!fill-muted-foreground [&_.recharts-text:is([fill='#808080'],.recharts-polar-radius-axis-tick-value[fill='#ccc'])]:fill-muted-foreground [&_.recharts-text:is([style*='fill:_rgb(128,_128,_128)'],.recharts-polar-radius-axis-tick-value[style*='fill:_rgb(204,_204,_204)'])]:!fill-muted-foreground [&_.recharts-cartesian-axis-tick-value]:[unicode-bidi:plaintext] [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-none [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-sector]:outline-none [&_.recharts-surface]:outline-none",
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
            {withoutPieTabStop(hasBrush ? withBrushRange(planned, onBrushRange) : planned) as React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"]}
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
    // ONE resolution per render, shared by the painted row and the spoken form.
    //
    // The formatter is consulted EXACTLY ONCE per visible series and the two
    // forms are derived from the same result, so they cannot disagree — a screen
    // reader hearing a value the tooltip does not show would be worse than
    // silence. Deriving them from two separate calls was measured to diverge on a
    // formatter that is not pure: a counting formatter painted `call#2` while the
    // region said `call#1`, which is the very defect the spoken form exists to
    // avoid. It also means a consumer formatter carries NO purity requirement
    // from this component, and is called no more often than it was before the
    // live region existed.
    const resolved = rows.map((item, i) => {
      const key = configKeyFor(
        { dataKey: item.name || item.dataKey, value: item.name, payload: item.payload },
        config,
        nameKey,
      );
      const obs = observationText(item.value, { missing: missingText, invalid: invalidText });
      // A kind carrying no usable number is NAMED, and a formatter is never
      // handed one to print — so it is not consulted for one either.
      const formatted = obs.isValue && formatter ? formatter(item.value, item.name!, item, i, rows) : undefined;
      return { item, i, key, itemConfig: config[key], itemName: config[key]?.label ?? item.name ?? key, obs, formatted };
    });
    // Likewise once for the category: the heading paints it and the announcement
    // speaks it, from the same call.
    const hasLabelValue = labelValue != null && labelValue !== "";
    const formattedLabel = hasLabelValue && labelFormatter ? labelFormatter(labelValue, rows) : undefined;
    // Publishing happens in an effect, and the text is computed before the
    // `active` check so that going inactive CLEARS the region rather than leaving
    // the last point to be read as current.
    const announcement =
      !active || !resolved.length
        ? ""
        : (() => {
            const spoken = resolved.map(
              (row) => `${String(row.itemName)}: ${spokenForm(row.formatted, row.obs.text)}`,
            );
            const head = !hasLabelValue
              ? ""
              : labelFormatter
                ? spokenForm(formattedLabel, String(labelValue))
                : String(labelValue);
            return head ? `${head}. ${spoken.join(". ")}` : spoken.join(". ");
          })();

    React.useEffect(() => {
      announce?.(announcement);
    }, [announce, announcement]);

    if (!active) return null;

    const hasLabel = !hideLabel && hasLabelValue;
    const heading = hasLabel ? (labelFormatter ? formattedLabel : labelValue) : null;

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
          {resolved.map(({ item, i, key, itemConfig, obs, formatted }) => {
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
                  {!obs.isValue ? (
                    <span className="text-muted-foreground" data-observation={obs.kind}>
                      {obs.text}
                    </span>
                  ) : (
                    <span className="font-mono font-medium tabular-nums text-foreground" data-observation={obs.kind}>
                      {formatter ? formatted : obs.text}
                    </span>
                  )}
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
