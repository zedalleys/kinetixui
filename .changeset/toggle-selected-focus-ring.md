---
"@kinetixui/ui": patch
---

A selected `Toggle` shows a focus ring again.

The selected state draws its own ring, and the pill variant zeroes it; a plain `focus-visible:ring-*`
ties with those on specificity, so the state won on source order and a chosen toggle had no visible
focus at all. On the component catalogue the selected filter chip measured byte-identical in PNG before
and after real keyboard focus. Focus now uses the pattern `Checkbox`, `RadioGroup`, `Switch` and
`SegmentedControl` already use for the same collision — an important 2px ring with an offset — and is
drawn outside the control in every state, so focus stays distinct from selection (WCAG 2.2 SC 2.4.7
Focus Visible).
