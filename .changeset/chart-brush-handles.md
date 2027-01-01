---
"@kinetixui/ui": patch
---

The two handles of a chart `<Brush>` have their own names, values and limits.

Both were announced as "Min value: undefined, Max value: undefined", with a pixel position as the value. They are now
"Range start" and "Range end", with the row each one is on, such as "Mar", and the range the arrow keys can move it
in. An `ariaLabel` on `<Brush>` is kept as the name of both handles.

The brush and the chart's `data` must be inside `<ChartContainer>` directly, not inside a component of your own.
