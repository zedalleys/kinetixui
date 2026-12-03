# P14 Marquee retarget correctness

Existing duplicated-content linear looping contract and caller duration remain; durations must be positive. Parent duration changes retain the current phase/physical offset and use the new period for subsequent actual movement. Parent or primary child size changes are remeasured after layout with mounted/running guards; notifications are coalesced and callbacks cannot mutate a disposed state.

The declared content-resize contract preserves cycle phase: width100→160 at phase0.25 changes displacement-25→-40. This is an observable physical offset rescale, not a claim of pixel-continuous resize. Duration-only retarget preserves displacement before advancing at the new speed. Caller-controlled content changes may alter geometry; no global animation engine or generic morphing contract was added. Stateful content is duplicated by the existing renderer; decorative duplicate state is not authoritative primary content.

Reduced-motion fallback remains one unmasked manually horizontally scrollable copy; automatic movement stops. Resume/disposal/RTL and actual test-clock intermediate displacement are verified. Existing loop direction remains; no new RTL-direction policy, native device smoothness, universal performance budget, AT speech or five-platform parity is claimed. Source controls must detect stale width and stale period independently.

No protected motion helper, token, dependency, export or public component identity changed. Evidence/recovery remain an independent option, not a mandatory combined Flutter package.
