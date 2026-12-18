# Chart data integrity and platform capability

What the chart component does with data that is missing, zero or invalid, and what each platform's
chart can actually draw. Measured 30 November 2026 against candidate `56d86b9a` (parent
`8b002ff4`, whose parent is `main` `6b1c990e`). Figures in the platform table come from reading
each implementation file, not from `components.manifest.json`.

## 1. The missing-observation contract

A reading that is **missing** and a reading that is **zero** are different facts, and the component
must never make one look like the other.

| The datum says | The tooltip shows |
| --- | --- |
| `0` | `0` |
| `-4` | `-4` |
| `null` / `undefined` | `No data` |
| `NaN` | `NaN` |
| the series is `hide`den | nothing — the row is omitted |

Nothing is interpolated and nothing is filled forward. A missing reading never inherits the
previous point's value, and `No data` is a statement, not a placeholder for a number we could have
computed.

### Why this needed code rather than documentation

Recharts drops every tooltip payload row whose value is null or undefined, and the surviving count
becomes `hasPayload`, which is what decides its *own* wrapper's visibility
(`Tooltip.js` → `TooltipBoundingBox.js`). One cause, two failures:

- **one series** — the payload is empty, the wrapper is `visibility: hidden`, and hovering the gap
  shows nothing. A reader cannot tell a gap in the data from a gap in the chart, or from having
  missed the hover target.
- **several series** — the row vanishes from a tooltip that stays visible and is therefore
  trusted: "Wed · Air temp 20", with no sign that soil moisture was ever a series.

`ChartTooltip` therefore defaults Recharts' own `filterNull` to `false`, so the rows reach
`ChartTooltipContent` and it can say what is missing. Two consequences a reader of that code
should know:

- the same flag carried Recharts' hidden-series filter, so `ChartTooltipContent` applies
  `item.hide !== true` itself, honouring `includeHidden`;
- it costs no deduplication — `getUniqPayload` is a no-op unless `payloadUniqBy` is passed, and
  Recharts does not default it. A consumer who passes `payloadUniqBy` and needs it should pass
  `filterNull` back as `true`.

A consumer `formatter` is deliberately **not** called for a missing row. It is written for a value;
one that did `value.toFixed(1)` would throw and take the whole chart down.

Assertions: `packages/ui/src/chart-missing-observations.test.tsx` (8, component-contract, jsdom).

## 2. Keyboard and pointer behaviour

Measured in headless Chromium 158.0.8127.36.

Recharts 3.10.1 defaults `accessibilityLayer` to **true**, so this holds for every KinetixUI chart
unless a consumer explicitly passes `false`:

- the plot surface is `role="application" tabindex="0"` and Tab reaches it;
- focus alone shows the first point's tooltip;
- ArrowLeft / ArrowRight move the active point — including onto a missing reading, which reads
  `No data` for keyboard users too;
- Enter toggles the active state; Escape hides the tooltip and keeps focus;
- moving the pointer clear of the plot hides the tooltip, and replacing the data under an open
  tooltip shows the new values rather than retaining obsolete ones.

An explicit `accessibilityLayer={false}` produces a surface with no role and no tabindex: that
chart is pointer-only. There is no selection model on any platform.

## 3. What each platform's chart can draw

| | React | Angular | SwiftUI | Compose | Flutter |
| --- | --- | --- | --- | --- | --- |
| Families | imposes none; 8 appear in the demos | none | 3 (bar, line, area) | 2 (Bar, Line) | **1 (bar)** |
| Multiple series | consumer's own | — | yes, grouped by x | by index, see below | by index, see below |
| Axes | consumer's | — | Apple defaults | one baseline rule | baseline + category labels |
| Units | **none** | — | **none** | **none** | **none** |
| Legend | yes | — | optional, off by default | none | none |
| Tooltip | yes | — | none | none | none |
| Keyboard | yes, by default | — | not configured | none | none |
| Data alternative | optional `srTable` | — | none | required `description` | **none** |

Files: `packages/ui/src/components/chart.tsx` (448),
`packages/ui-swiftui/Sources/KinetixUI/Chart.swift` (80),
`packages/ui-compose/ui/src/main/kotlin/com/kinetixui/ui/Chart.kt` (111),
`packages/ui-flutter/lib/src/chart.dart` (99). Angular has no chart source;
`platformGuidance.Angular` is `planned`, wave `data`.

## 4. Known defects, not fixed here

1. **The Flutter chart has no accessible name.** `CustomPaint` with no `Semantics` wrapper, so the
   chart is an unlabelled opaque rectangle to assistive technology. Compose requires a
   `description`; React has `aria-label`. This is the largest parity gap in the table.
2. **Both hand-drawn charts lay out slots by point, not by category.** `Chart.kt` and `chart.dart`
   compute `slot = width / points.size` over every point across all series, so the documented
   two-series usage — `apps/web/src/registry/platform-code.ts:1572-1578` passes two points both
   labelled `'Jan'` — paints two adjacent bars each labelled "Jan" rather than a grouped pair.
   Compose's `Line` branch compounds it: the per-series path indexes within its own group against a
   slot width sized by all points, so a two-series line spans only its share of the width.
3. **Flutter's `rtl` and `largeText` evidence cannot see the chart's adaptivity defects.** The
   chart is genuinely covered by `packages/ui-flutter/test/adaptivity_test.dart` — it is the last
   entry of `inlineWidgets()` — but the RTL group asserts only
   `expect(tester.takeException(), isNull)` while the chart hardcodes
   `textDirection: TextDirection.ltr` and never consults `Directionality`; and the large-text group
   checks for overflow at 2× while the labels are a fixed `fontSize: 10` with no `textScaler`, so it
   passes *because* the chart ignores the setting. The correction belongs in that test.
4. **No chart on any platform carries a unit.** `ChartConfig` has no unit field, so no tooltip,
   legend or alternative table can distinguish 20 °C from 20 % from 20 devices. Adding one is a
   public API change.
5. **`ChartSrTable` renders inside the `role="img"` element,** whose children the ARIA spec makes
   presentational — so the component's only data alternative is a child of the image. Chromium does
   **not** prune it (the table and all 14 cells measured as `ignored: false`), so this is a
   specified risk rather than a reproduced defect, and it was deliberately left alone rather than
   changed on the strength of a spec reading no engine here disagrees with.

## 5. Limits of this audit

- The three native rows are **source inspection only**. This container has no Swift SDK, no Flutter
  SDK and no Android SDK, so nothing about rendered native behaviour is claimed; their `build`
  levels in `verification.json` mean CI compiled the package, and no more.
- The React rows are measured in **headless Chromium only**. No other engine, no real assistive
  technology, and no physical device.
- Render cost at 12 to 4,000 points was measured, and is deliberately **not** recorded here. The
  numbers come from headless Chromium on a shared cloud container, where they describe that machine
  on that day; pinned into a repository document they would read as a guarantee. They are in the
  CH-02 evidence package instead, with the method and the two instrument faults that had to be
  repaired before the first set of figures meant anything.
- The jsdom assertions are **component-contract** evidence: jsdom performs no layout, so the suite
  installs a sized `ResizeObserver` and forces the tooltip open with `active defaultIndex`. They
  earn `headless`, not `runtime`.
