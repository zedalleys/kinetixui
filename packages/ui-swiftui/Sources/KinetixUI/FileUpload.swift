//
// FileUpload.swift — KinetixFileUpload family.
//
// Mirrors packages/ui/src/components/file-upload.tsx. Presentational only
// (same as the source and the Compose port): it reports "browse" intent
// via `onBrowse` and renders whatever `files` you hand back, each with
// its own status. Web drag-and-drop has no touch idiom — the drop zone
// is a large tap target; wire `onBrowse` to a `.fileImporter` yourself.
//

import SwiftUI

public enum KinetixFileStatus: Hashable {
    case pending, uploading, done, error
}

public struct KinetixFileItem: Identifiable {
    public let id: UUID
    public let name: String
    public let status: KinetixFileStatus
    public let detail: String?

    public init(name: String, status: KinetixFileStatus = .pending, detail: String? = nil) {
        self.init(id: UUID(), name: name, status: status, detail: detail)
    }

    /// Supply the same identity when a product rebuilds or reorders accepted records.
    /// Filename, status and list position are not record identity.
    public init(id: UUID, name: String, status: KinetixFileStatus = .pending, detail: String? = nil) {
        self.id = id
        self.name = name
        self.status = status
        self.detail = detail
    }
}

public struct KinetixFileUpload: View {
    @Environment(\.kinetixColors) private var colors
    @Environment(\.kinetixRadii) private var radii

    private let files: [KinetixFileItem]
    private let prompt: String
    private let statusLabels: [KinetixFileStatus: String]
    private let onBrowse: () -> Void
    private let onRemove: (KinetixFileItem) -> Void

    public init(
        files: [KinetixFileItem] = [],
        prompt: String = "Tap to choose files",
        onBrowse: @escaping () -> Void,
        onRemove: @escaping (KinetixFileItem) -> Void = { _ in }
    ) {
        self.init(files: files, prompt: prompt, statusLabels: [:], onBrowse: onBrowse, onRemove: onRemove)
    }

    /// Localized words describe supplied status; this component never executes an upload.
    public init(
        files: [KinetixFileItem] = [],
        prompt: String = "Tap to choose files",
        statusLabels: [KinetixFileStatus: String],
        onBrowse: @escaping () -> Void,
        onRemove: @escaping (KinetixFileItem) -> Void = { _ in }
    ) {
        self.files = files
        self.prompt = prompt
        self.statusLabels = statusLabels
        self.onBrowse = onBrowse
        self.onRemove = onRemove
    }

    private func statusSymbol(_ s: KinetixFileStatus) -> String {
        switch s {
        case .pending:   return "doc"
        case .uploading: return "arrow.up.circle"
        case .done:      return "checkmark.circle"
        case .error:     return "exclamationmark.circle"
        }
    }

    private func statusColor(_ s: KinetixFileStatus) -> Color {
        switch s {
        case .done:  return colors.success
        case .error: return colors.destructive
        default:     return colors.mutedForeground
        }
    }

    public var body: some View {
        VStack(spacing: 12) {
            Button(action: onBrowse) {
                VStack(spacing: 8) {
                    Image(systemName: "arrow.up.doc")
                        .font(.system(size: 28))
                    Text(prompt)
                        .font(.kinetixBody)
                }
                .foregroundStyle(colors.mutedForeground)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 32)
                .background(colors.muted.opacity(0.4))
                .overlay {
                    RoundedRectangle(cornerRadius: radii.control, style: .continuous)
                        .strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [6]))
                        .foregroundStyle(colors.border)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            ForEach(files) { file in
                HStack(spacing: 8) {
                    Image(systemName: statusSymbol(file.status))
                        .foregroundStyle(statusColor(file.status))
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(file.name)
                            .font(.kinetixBody)
                            .foregroundStyle(colors.foreground)
                            .lineLimit(1)
                        Text(file.status.label(overrides: statusLabels))
                            .font(.kinetixBodySm)
                            .foregroundStyle(statusColor(file.status))
                        if let detail = file.detail {
                            Text(detail)
                                .font(.kinetixBodySm)
                                .foregroundStyle(colors.mutedForeground)
                        }
                    }
                    Spacer(minLength: 0)
                    Button { onRemove(file) } label: {
                        Image(systemName: "xmark")
                            .font(.kinetixBodySm)
                            .foregroundStyle(colors.mutedForeground)
                            .frame(minWidth: 44, minHeight: 44) // Local native action target; not a global Button sizing change.
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text("Remove \(file.name)"))
                    .accessibilityValue(Text(file.detail ?? ""))
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .background(colors.background, in: RoundedRectangle(cornerRadius: 6, style: .continuous))  // 6 is off the radius ladder — see Radii.swift
                .overlay {
                    RoundedRectangle(cornerRadius: 6, style: .continuous)
                        .strokeBorder(colors.border, lineWidth: 1)
                }
            }
        }
    }
}

// Presentation words remain independent from product review or availability facts.
extension KinetixFileStatus {
    func label(overrides: [KinetixFileStatus: String]) -> String {
        if let supplied = overrides[self], !supplied.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return supplied }
        switch self {
        case .pending: return "Pending"
        case .uploading: return "Uploading"
        case .done: return "Uploaded"
        case .error: return "Failed"
        }
    }
}
