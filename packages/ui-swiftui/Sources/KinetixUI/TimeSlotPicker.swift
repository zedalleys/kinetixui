import SwiftUI

public struct KinetixTimeSlot: Identifiable {
    public var id: String { value }
    public let value: String
    public let label: String
    public let unavailable: Bool
    public let unavailableReason: String?
    public let note: String?
    public init(value: String, label: String, unavailable: Bool = false, unavailableReason: String? = nil, note: String? = nil) {
        self.value=value; self.label=label; self.unavailable=unavailable; self.unavailableReason=unavailableReason; self.note=note
    }
}
/// Controlled by product-owned binding. Times are displayed exactly as supplied; selecting is not reserving.
public struct KinetixTimeSlotPicker: View {
    @Environment(\.kinetixColors) private var colors
    private let label: String
    private let timeZoneLabel: String
    private let slots: [KinetixTimeSlot]
    @Binding private var selection: String?
    private let loadingMessage: String?
    private let errorMessage: String?
    private let emptyMessage: String
    private let unavailableLabel: String
    public init(label: String, timeZoneLabel: String, slots: [KinetixTimeSlot], selection: Binding<String?>, loadingMessage: String? = nil, errorMessage: String? = nil, emptyMessage: String = "No times are available.", unavailableLabel: String = "Unavailable") {
        self.label=label; self.timeZoneLabel=timeZoneLabel; self.slots=slots; self._selection=selection
        self.loadingMessage=loadingMessage; self.errorMessage=errorMessage;self.emptyMessage=emptyMessage; self.unavailableLabel=unavailableLabel
    }
    public var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(label).font(.kinetixLabelMd).accessibilityAddTraits(.isHeader)
            Text(timeZoneLabel).font(.kinetixBodySm)
            if let loadingMessage { Text(loadingMessage).accessibilityAddTraits(.updatesFrequently) }
            if let errorMessage { Text(errorMessage).accessibilityAddTraits(.updatesFrequently) }
            if slots.isEmpty { Text(emptyMessage) }
            ForEach(slots) { slot in
                Button {
                    guard loadingMessage == nil, errorMessage == nil, slots.contains(where: { $0.value == slot.value && !$0.unavailable }) else { return }
                    selection=slot.value
                } label: {
                    HStack {
                        Text(selection == slot.value ? "✓" : "○").accessibilityHidden(true)
                        VStack(alignment: .leading) {
                            Text(slot.label)
                            if slot.unavailable { Text(unavailableLabel + (slot.unavailableReason.map { ": " + $0 } ?? "")) }
                            else if let note=slot.note { Text(note) }
                        }
                        Spacer(minLength: 0)
                    }.frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain).foregroundStyle(colors.foreground)
                .disabled(slot.unavailable || loadingMessage != nil || errorMessage != nil)
                .accessibilityValue(selection == slot.value ? "Selected" : "Not selected")
                .accessibilityAddTraits(selection == slot.value ? [.isSelected] : [])
            }
        }
    }
}
