---
"@kinetixui/ui": patch
---

`Sheet` and `Drawer` no longer lose a press made while they are closing.

Both stay mounted for their exit animation, and until it ended the page behind them did not respond: the fading scrim still took the pointer, a press on the trigger reopened the surface and closed it again, and a control that did receive the press lost focus back to the trigger when the surface unmounted. Measured in Chromium, a press was swallowed for about 120ms by the Sheet and for the whole 500ms exit by the Drawer, and under reduced motion for a few frames.

Now the scrim stops taking the pointer when closing starts, a press on the trigger reopens the surface with focus inside it, and a control pressed during the exit keeps its focus. An open surface still shields the page, an undisturbed close still returns focus to the trigger, and the closing panel itself still covers what is under it. The other overlays are unchanged.

**No API change.** A consumer's `onPointerDownOutside` and `onCloseAutoFocus` still run first.
