//
// MultiSelect.swift — KinetixMultiSelect.
//
// Mirrors packages/ui/src/components/multi-select.tsx: a Combobox-like
// field that keeps multiple KinetixTag chips, with a `creatable`
// free-entry mode. Built directly on KinetixPopover with KinetixInput as
// the search field — no new text-entry mechanism. Chips scroll
// horizontally in a single row rather than wrapping to multiple lines —
// SwiftUI has no built-in flow layout the way Compose's `FlowRow` is, and
// a custom `Layout` conformance felt like more machinery than this
// gap-fill component warrants. A documented simplification, not a
// silent one. Filtering is a plain `localizedCaseInsensitiveContains`
// check — the web version's `cmdk`-driven search has no SwiftUI
// equivalent to lean on.
//

import SwiftUI

public struct KinetixMultiSelectOption: Identifiable {
    public let value: String
    public let label: String
    public var id: String { value }

    public init(value: String, label: String) {
        self.value = value
        self.label = label
    }
}

public struct KinetixMultiSelect: View {
    @Environment(\.kinetixColors) private var colors
    @Environment(\.kinetixRadii) private var radii
    @Environment(\.layoutDirection) private var layoutDirection
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .caption) private var indicatorWidth: CGFloat = 16

    private let options: [KinetixMultiSelectOption]
    @Binding private var selected: Set<String>
    private let placeholder: String
    private let creatable: Bool

    @State private var isOpen = false
    @State private var query = ""

    public init(
        options: [KinetixMultiSelectOption],
        selected: Binding<Set<String>>,
        placeholder: String = "Select…",
        creatable: Bool = false
    ) {
        self.options = options
        self._selected = selected
        self.placeholder = placeholder
        self.creatable = creatable
    }

    private func toggle(_ value: String) {
        if selected.contains(value) { selected.remove(value) } else { selected.insert(value) }
    }

    private func label(for value: String) -> String {
        options.first { $0.value == value }?.label ?? value
    }

    private var trimmed: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var canCreate: Bool {
        creatable && !trimmed.isEmpty && !options.contains { $0.label.localizedCaseInsensitiveCompare(trimmed) == .orderedSame }
    }

    private var visibleOptions: [KinetixMultiSelectOption] {
        creatable ? options.filter { trimmed.isEmpty || $0.label.localizedCaseInsensitiveContains(trimmed) } : options
    }

    public var body: some View {
        KinetixPopover(isPresented: $isOpen) {
            // Keep independent removal actions outside the disclosure Button. A Button
            // containing chip Buttons hides those actions from native accessibility.
            VStack(alignment: .leading, spacing: 8) {
                if !selected.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(Array(selected), id: \.self) { value in
                                HStack(spacing: 0) {
                                    KinetixTag(label(for: value), variant: .secondary)
                                    Button { toggle(value) } label: {
                                        Image(systemName: "xmark")
                                            .font(.kinetixBodySm)
                                            .frame(minWidth: 44, minHeight: 44)
                                            .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel(Text("Remove \(label(for: value))"))
                                }
                            }
                        }
                    }
                }
                Button(action: { isOpen = true }) {
                    HStack {
                        Text(placeholder)
                            .font(.kinetixBodySm)
                            .foregroundStyle(colors.mutedForeground)
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.down").accessibilityHidden(true)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .padding(12) // spacing/3
            .frame(minHeight: 44, alignment: .leading)
            .overlay {
                RoundedRectangle(cornerRadius: radii.field, style: .continuous)
                    .strokeBorder(colors.border, lineWidth: 1)
            }
        } content: {
            VStack(alignment: .leading, spacing: 0) {
                KinetixInput(text: $query, placeholder: "Search…")
                    .padding(.bottom, 8) // spacing/2

                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        if visibleOptions.isEmpty {
                            if canCreate {
                                Button {
                                    toggle(trimmed)
                                    query = ""
                                } label: {
                                    Text("Create “\(trimmed)”")
                                        .font(.kinetixBodySm)
                                        .foregroundStyle(colors.foreground)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                }
                                .buttonStyle(.plain)
                            } else {
                                Text("No results.")
                                    .font(.kinetixBodySm)
                                    .foregroundStyle(colors.mutedForeground)
                            }
                        }
                        ForEach(visibleOptions) { option in
                            Button(action: { toggle(option.value) }) {
                                HStack(spacing: 8) { // spacing/2
                                    Text(selected.contains(option.value) ? "✓" : "")
                                        .accessibilityHidden(true)
                                        .foregroundStyle(colors.action)
                                        .frame(width: indicatorWidth)
                                    Text(option.label)
                                        .font(.kinetixBodySm)
                                        .foregroundStyle(colors.foreground)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.vertical, 8) // spacing/2
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(Text(option.label))
                            .accessibilityAddTraits(selected.contains(option.value) ? .isSelected : [])
                        }
                    }
                }
                .frame(maxHeight: 240)
            }
            .frame(minWidth: 240)
            // Compact iOS popovers adapt to a native sheet. Carry the caller's
            // direction and text-size preferences across that presentation boundary.
            .environment(\.layoutDirection, layoutDirection)
            .dynamicTypeSize(typeSize)
        }
    }
}
