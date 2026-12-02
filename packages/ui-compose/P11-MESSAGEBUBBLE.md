# P11 MessageBubble status words

Existing MessageBubble identity and original seven-parameter callable signature (including trailing avatar lambdas) remain. A separate overload accepts required caller `statusLabels: Map<KinetixMessageStatus, String>`. Missing/blank entries fall back to the supplied enum's English name. Both overloads preserve String body, supplied timestamps, sent/received behavior, grouping and avatar slots. No attachment, transport, receipt inference or messaging engine is added.

Sent/Delivered/Read have visible words, so Delivered and Read are no longer distinguished solely by tick color. Existing ticks remain decorative and are hidden from semantics. FlowRow wraps the metadata supporting localized words at large text; the existing logical corner geometry was already RTL-correct and is not replaced. The old timestamp/tick bounds probe passed: no inherited geometry defect is fabricated. Existing TypingIndicator implementation and motion contracts remain byte-identical.

`tools/p11-compose-consumer` builds an independent application from an actual content-addressed AAR. Legacy and new overload imports compile. Native own-app AccessibilityNodeInfo inspection verifies localized delivery labels, controlled Delivered→Read and body replacement. This is actual Android OS tree/action evidence, not TalkBack/VoiceOver speech or physical-device certification.

Consumer-only cached core/core-ktx1.13.1 pin and explicit Kinetix Material Surface are fixture boundaries; production package configuration, themes, SDKs and dependencies remain unchanged. Failed association/cache and initial dark-surface measurements are retained/excluded, never recounted as passing native visual proof.
