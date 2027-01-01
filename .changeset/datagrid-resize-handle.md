---
"@kinetixui/ui": minor
---

`DataGrid` columns can be resized by keyboard from a named handle, and without dragging.

- Dragging a column's edge with a mouse works again on columns that can be reordered. The header's own
  drag-and-drop started after a few pixels and cancelled the resize, so a 60px drag moved the edge 10px.
- The edge is now a `separator` named "Resize … column", with its width, limits and orientation. F2 on a header
  moves to it; the arrow keys resize by 10px, Shift+arrow by 50px, Home and End go to the limits, and Escape,
  Enter or F2 return to the header. The grid is still one tab stop, and Shift+arrow on the header still resizes.
- Clicking or tapping the edge shows narrower and wider buttons (WCAG 2.2 SC 2.5.7 Dragging Movements).
- The pointer target is 24px wide instead of 4px (SC 2.5.8 Target Size), with a thin line that shows where it is.
- In right-to-left layouts the handle is on the column's end edge, and dragging and keys follow the direction.
- A column can be resized to 1000px at most. Set `maxWidth` on a column to change that; a column whose `width` starts
  wider than the limit can still return to that width.
