# P14 JsonViewer motion correctness

Existing100ms default decorative chevron rotation remains. Parent JSON data and existing per-node expansion state remain separate from animation. Interrupted normal rotation retargets from the current rendered angle. Live Reduce Motion toggles reset only the decorative rotation's state to its actual expansion destination and use zero duration; the owning node, children, focus owner and expansion state survive. Turning motion back on permits subsequent normal transitions; no stale active animation resumes.

Existing expandable container now exposes a button/expanded semantics annotation. This does not add a keyboard-navigation model, public variant, authorization rule or new component. Empty/noncontainer values are not falsely marked expandable. Tests inspect actual framework semantics and surviving ancestor focus. RTL normal/reduced interactions execute; no physical directional-glyph, OS hierarchy, AT speech or five-platform motion parity claim is implied.

Rendered test-clock observations and precise production-source controls are retained in the P14 Flutter evidence package. No global motion helper/token, dependency, protected selection/Toast/Progress stack or public export changed.
