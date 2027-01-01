---
"@kinetixui/ui": patch
---

A focused `TreeView` row now paints its focus ring.

`focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring` was declared on the row `div` nested inside `[role="treeitem"]`, while the treeitem itself carried `outline-none`. `:focus-visible` matches only the focused element, never a descendant of it, so the ring could not paint and the browser's own outline was suppressed: a keyboard user moving through a tree saw no indicator at all. Measured on the shipped docs route in Chromium 158, with real Tab presses and the focused row compared against itself unfocused, 0 of 13,280 pixels changed.

The ring stays on the row, where it can paint over that row's own background, and is now driven from the treeitem's focus through `group` / `group-focus-visible:`. Moving the ring up onto the treeitem instead does not work: an inset box-shadow paints behind its element's descendants, so a selected row's `bg-accent` covered it and only 24 pixels changed. The repaired row changes 708 pixels in light and dark, selected or not, and 1,056 inside a scrolling container — `ring-inset` keeps the indicator inside the row's box, so a clipped tree cannot cut it off. Selection is still the filled row and focus is the ring, so the two stay distinguishable and a row that is both shows both.

In forced colours, where rings are dropped, the focused row now takes a highlight outline and the others take none; before, every row was outlined all the time.

**No API change.**
