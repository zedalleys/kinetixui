---
"@kinetixui/ui": patch
---

A pie or donut in `ChartContainer` is one tab stop instead of two.

Recharts makes a pie's own group focusable as well as the chart surface. The second stop had no name and no key
did anything on it. Arrow-key inspection is on the surface, which keeps the chart's name and still announces each
slice. Pass `rootTabIndex={0}` to `<Pie>` to keep the extra stop.
