---
"@kinetixui/ui": patch
---

A focused `CodeBlock` file tab now paints a focus ring.

The header's file buttons carried `outline-none` with nothing in its place. They are keyboard tab stops — one per file, and one for the single-file header — and focusing one painted nothing: measured on the shipped docs route in Chromium 158, with real Tab presses and the focused button compared against itself unfocused, 0 of 4,278 pixels changed.

They now carry `focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`, the same declaration `Tabs` triggers use. `ring-inset` matters because the `CodeBlock` root clips its header with `overflow-hidden`, and a ring on all four sides reads differently from the 2px bottom border that marks the open file, so focus stays distinguishable from which file is showing even though both draw from the accent. The repaired button changes 436 pixels when it is the open file and 596 when it is not, in light and dark. The copy button's own indicator is unchanged, and Enter and Space still switch files — those always worked; only the indicator was missing.

In forced colours, where rings are dropped, the focused file button now takes a highlight outline and the others take none; before, every file button was outlined all the time.

**No API change.**
