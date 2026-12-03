# Controlled automatic movement and static inspection

`KinetixMarquee` retains its existing identity and calls; optional `autoScroll` defaults true. False stops automatic movement and presents one unmasked manually horizontally scrollable copy. Stop returns the automatic controller to its rest value; Start resumes from rest. This is a static inspection mode, not frozen-offset pause. Reduced Motion also selects static mode and cannot override an explicit caller Stop.

The product must compose a reachable user control outside the moving viewport when it enables automatic movement. A property alone is not user acceptance. A minimal composition is:

```dart
Column(children: [
  TextButton(
    onPressed: () => setState(() => automatic = !automatic),
    child: Text(automatic
        ? 'Stop automatic scrolling' : 'Start automatic scrolling'),
  ),
  KinetixMarquee(autoScroll: automatic, child: suppliedContent),
]);
```

The accepted parent value is authoritative. Rejected updates do not falsely stop or change component state. Tests execute Enter/Space on this control, reject/accept Stop, keep the control focused, cross reduced-motion preference changes while stopped, resume and dispose. A stopped RTL/dark/2x fixture manually reaches and activates the last item without following automatic movement.

The visual duplicate is excluded from semantics, keyboard focus and pointer input. The primary subtree retains its GlobalKey when moving to static layout, preserving internal input state and focus; no global focus restoration steals deliberate external focus. These protections do not turn arbitrary widget cloning into shared state. For content with externally shared FocusNodes/GlobalKeys or interactive state that must not be duplicated, start in static mode and put controls outside the moving content. No arbitrary interactive-clone parity claim.

P14 phase-on-resize and duration retarget remain. Existing moving long-row debug overflow behavior is unchanged and remains isolated by the legacy test's pre-existing filter; this candidate does not certify all long moving layouts. Static full-content reachability is separately executed. No global motion helper/token, dependency, public identity or distribution changed.

The default (`autoScroll: true`) owns no Pause/Stop UI. Applicable nonessential automatic movement continuing beyond five seconds alongside other content needs a usable user mechanism; focus/hover-only interruption does not provide a lasting stop. Supply and honor the explicit control rather than claiming default conformance. The rejection test is state-integrity evidence only; a consumer that rejects Stop has not demonstrated the user stop mechanism. This follows [W3C's SC2.2.2 explanation](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html), not native-app or full-WCAG certification.
