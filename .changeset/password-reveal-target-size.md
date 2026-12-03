---
"@kinetixui/ui": patch
---

The `PasswordInput` reveal button has a target of its own.

The button had no box. The input add-on sizes the drawn icon with `[&_svg]:size-4`, and the button inherited that and nothing else, so the whole interactive target was 16x16 CSS px on a fine pointer. WCAG 2.2 SC 2.5.8 (Target Size (Minimum), AA) asks for 24x24, and its Spacing exception is unavailable here: the field's own `<input>` is another target, and its bounding box sits 8.0px from the button's centre, inside the 12px radius the exception measures. The Inline exception does not apply to a control inside a form field.

The button now carries a 24px box of its own, and 40px under a coarse pointer, which is the comfortable-touch floor the rest of the library already enforces for dense controls.

What a consumer may see move, measured at 1440px from a packed tarball installed into a fresh app: the field's own box is unchanged (1408x46 at the same origin, on both pointers) and so are the input's left edge, top and height, so no text and no caret moves. The input's width gives up the width the button gains — 1378 to 1370 on a fine pointer, to 1354 on a coarse one — and the drawn icon, still 16x16 and on the same baseline, sits 4px further left on a fine pointer and 12px further left on a coarse one. A layout that depended on the add-on's exact width will notice; nothing outside the field is affected.

Measured in Chromium 158 at 320, 390 and 1440 CSS px, fine and coarse pointer, light and dark, LTR and RTL, at 100% and 200% text. Before: 5 of 6 cases 16x16; the 320px/200%-text case already passed at 32x32, because the icon is rem-sized, so the defect existed only at default text size. After: 24x24 fine, 40x40 coarse, 48x48 at 200% text.

**No API change.** The button gains no new prop; a consumer's own `className` still merges last.
