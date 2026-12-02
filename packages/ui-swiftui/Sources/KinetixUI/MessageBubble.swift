//
// MessageBubble.swift — KinetixMessageBubble / KinetixTypingIndicator.
//
// Mirrors packages/ui/src/components/message-bubble.tsx: a sent/received
// chat bubble with grouping, timestamp, and a status tick, plus a typing
// indicator. `grouped` uses a uniform (not single-corner) radius
// reduction as its consecutive-run cue — `UnevenRoundedRectangle`'s exact
// OS-version floor isn't certain enough to rely on without a local
// toolchain to verify against this package's iOS 16.0 floor, so this is
// a documented, simpler fallback rather than the web/Compose ports'
// precise single-corner treatment. SF Symbols give a real checkmark
// glyph, but no "double checkmark" one exists, so delivered/read use two
// plain "✓" characters, matching the web/Compose "✓✓" convention.
//

import SwiftUI

public enum KinetixMessageVariant {
    case sent, received
}

public enum KinetixMessageStatus: Hashable {
    case sent, delivered, read
}

public struct KinetixMessageBubble<Avatar: View>: View {
    @Environment(\.kinetixColors) private var colors

    @Environment(\.dynamicTypeSize) private var typeSize
    private let text: String
    private let variant: KinetixMessageVariant
    private let timestamp: String?
    private let status: KinetixMessageStatus?
    private let statusLabels: [KinetixMessageStatus: String]
    private let grouped: Bool
    private let avatar: Avatar

    public init(
        _ text: String,
        variant: KinetixMessageVariant = .received,
        timestamp: String? = nil,
        status: KinetixMessageStatus? = nil,
        grouped: Bool = false,
        @ViewBuilder avatar: () -> Avatar = { EmptyView() }
    ) {
        self.init(text, variant: variant, timestamp: timestamp, status: status, grouped: grouped, statusLabels: [:], avatar: avatar)
    }

    /// Caller-supplied words localize delivery facts without conflating them with color.
    public init(
        _ text: String,
        variant: KinetixMessageVariant = .received,
        timestamp: String? = nil,
        status: KinetixMessageStatus? = nil,
        grouped: Bool = false,
        statusLabels: [KinetixMessageStatus: String],
        @ViewBuilder avatar: () -> Avatar = { EmptyView() }
    ) {
        self.text = text
        self.statusLabels = statusLabels
        self.variant = variant
        self.timestamp = timestamp
        self.status = status
        self.grouped = grouped
        self.avatar = avatar()
    }

    private var sent: Bool { variant == .sent }

    @ViewBuilder private var metadata: some View {
        if let timestamp {
            Text(timestamp)
                .font(.kinetixLabelSm)
                .foregroundStyle(colors.mutedForeground)
                .fixedSize(horizontal: false, vertical: true)
        }
        if sent, let status {
            HStack(spacing: 4) {
                Text(status == .sent ? "✓" : "✓✓").accessibilityHidden(true)
                Text(status.label(overrides: statusLabels))
            }
            .font(.kinetixLabelSm)
            .foregroundStyle(status == .read ? colors.action : colors.mutedForeground)
        }
    }

    public var body: some View {
        HStack(alignment: .bottom, spacing: 8) { // spacing/2
            if !sent {
                avatar
            } else {
                Spacer(minLength: 40)
            }

            VStack(alignment: sent ? .trailing : .leading, spacing: 4) {
                Text(text)
                    .font(.kinetixBodySm)
                    .foregroundStyle(sent ? colors.actionForeground : colors.foreground)
                    .padding(.horizontal, 14) // px-3.5, off-scale — same call as KinetixBadge
                    .padding(.vertical, 8) // spacing/2
                    .background(
                        sent ? colors.action : colors.muted,
                        in: RoundedRectangle(cornerRadius: grouped ? 10 : 16, style: .continuous)
                    )
                    .frame(maxWidth: 280, alignment: sent ? .trailing : .leading)

                if timestamp != nil || (sent && status != nil) {
                    Group {
                        if typeSize.isAccessibilitySize {
                            VStack(alignment: sent ? .trailing : .leading, spacing: 4) { metadata }
                        } else {
                            ViewThatFits(in: .horizontal) {
                                HStack(spacing: 4) { metadata }
                                VStack(alignment: sent ? .trailing : .leading, spacing: 4) { metadata }
                            }
                        }
                    }
                    .frame(maxWidth: 280, alignment: sent ? .trailing : .leading)
                    .padding(.horizontal, 4)
                }
            }

            if !sent {
                Spacer(minLength: 40)
            }
        }
    }
}

extension KinetixMessageStatus {
    func label(overrides: [KinetixMessageStatus: String]) -> String {
        if let supplied = overrides[self], !supplied.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return supplied }
        switch self { case .sent: return "Sent"; case .delivered: return "Delivered"; case .read: return "Read" }
    }
}

public struct KinetixTypingIndicator: View {
    @Environment(\.kinetixColors) private var colors
    @Environment(\.kinetixRadii) private var radii
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var animate = false
    private let label: String

    /// `label` is what VoiceOver announces; React's `aria-label="Typing"`. With Reduce Motion on the dots
    /// rest at the muted opacity and do not move (KinetixLoopMotion), like `motion-reduce:opacity-70`.
    public init(label: String = "Typing") { self.label = label }

    public var body: some View {
        HStack(spacing: 4) { // spacing/1
            ForEach(0..<3, id: \.self) { i in
                Circle()
                    .fill(colors.mutedForeground)
                    .frame(width: 6, height: 6)
                    .opacity(reduceMotion ? KinetixLoopMotion.restingDotOpacity : 1)
                    .offset(y: animate && !reduceMotion ? -3 : 0)
                    .animation(
                        KinetixLoopMotion.loop(
                            .easeInOut(duration: KinetixLoopMotion.typingHalfCycleSeconds),
                            reduceMotion: reduceMotion,
                            autoreverses: true,
                            delay: Double(i) * KinetixLoopMotion.typingStaggerSeconds
                        ),
                        value: animate
                    )
            }
        }
        .padding(.horizontal, 14) // px-3.5, off-scale
        .padding(.vertical, 10) // spacing/2.5, off-scale
        .background(colors.muted, in: RoundedRectangle(cornerRadius: radii.surface, style: .continuous))
        .onAppear { animate = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }
}
