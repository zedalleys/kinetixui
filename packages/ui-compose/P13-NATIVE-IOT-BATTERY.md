# Native DeviceBattery local equivalent

This is a bounded local native implementation of existing `iot:DeviceBattery`, imported from `com.kinetixui.ui.iot`. It is not a new Core catalogue identity, a separate IoT package, native-module publication or full React API parity. Production package/dependency/export metadata is unchanged.

Nullable Double input is strict: null is unknown; finite0..100inclusive is valid; any negative, value above100, NaN or infinity is invalid. No tolerance/clamp converts an erroneous observation to empty/full. A generated accessible sentence preserves every significant supplied representable Double digit. Visible numeric text is isolated LTR while decorative fill uses logical RTL start. Visual children do not duplicate the one complete accessible sentence.

Charging, freshness and support are caller-owned independent facts. Stale remains stale rather than offline. Full battery does not imply charging. Unsupported is distinct from unknown. Monitoring values do not set a live region or confirm commands. Caller-owned state identity/revision rejects stale service responses before supplying snapshots; this component has no callbacks, transport, persistence, timers or acknowledgement authority. No threshold/alarm-band, timestamp/age or automatic announcement policy is implemented in this first port.

Owner coordination is required before any public native IoT distribution or canonical platform-availability metadata. Core Progress and existing React/web IoT source remain unchanged. Native tests distinguish actual OS hierarchy from spoken assistive technology and physical-device acceptance.
