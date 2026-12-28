//
// Button.swift — KinetixButton.
//
// Mirrors packages/ui/src/components/button.tsx's `buttonVariants` CVA 1:1
// (variant × size × corners). Figma source: "KinetixUI" › UI Components ›
// 02. Controls & Actions › Button (node 54863:351). Same contract as
// `KinetixButton` in packages/ui-compose.
//
// The primary variant follows the React `hover:bg-action/90` / `active:bg-action/85`
// states through the explicit `actionHover` / `actionPressed` tokens (hover is pointer-only:
// macOS and iPadOS). Not ported from the React source: the `state` CVA axis (Hover/Focus/Active
// are docs/snapshot-only there) and the `sr-only` text treatment on the `icon` size (pass an
// icon-only `label` yourself; nothing is auto-hidden).
//
// Padding and radii are hardcoded from the Figma spacing / radius scale —
// there's no `dimensionResource` equivalent for a plain SwiftPM target.
// Each is annotated with the token it maps to, the same convention the
// Compose port uses. Type is NOT hardcoded: each size carries a role from
// the generated `KinetixType` scale, so the label follows the reader's
// Dynamic Type setting (`.custom(_:size:relativeTo:)`). A bare
// `.system(size:)` is a fixed point size and does not scale.
//

import SwiftUI

public enum KinetixButtonVariant {
    case primary, secondary, outline, destructive, ghost, link
}

public enum KinetixButtonSize {
    case sm, md, lg, icon
}

public enum KinetixCorners {
    case sharp, `default`, pill
}

private struct KinetixButtonSizeSpec {
    let horizontal: CGFloat
    let vertical: CGFloat
    /// Role from `KinetixType.swift` (generated): carries the family, the
    /// point size, the weight, the Dynamic Type style it scales against and
    /// the role's own tracking.
    let textStyle: KinetixTextStyle
    /// icon size renders square (equal padding, min width matches height)
    let square: Bool
}

private func spec(for size: KinetixButtonSize) -> KinetixButtonSizeSpec {
    switch size {
    // padding = spacing/3 + spacing/2 ; Label Small (11, +0.5 tracking)
    case .sm:
        return .init(horizontal: 12, vertical: 8, textStyle: KinetixType.labelSm, square: false)
    // spacing/4 + spacing/3 ; Label Medium (12, +0.5)
    case .md:
        return .init(horizontal: 16, vertical: 12, textStyle: KinetixType.labelMd, square: false)
    // spacing/6 + spacing/3 ; Label Large (14, +0.1)
    case .lg:
        return .init(horizontal: 24, vertical: 12, textStyle: KinetixType.labelLg, square: false)
    // spacing/3 all round, square — same type scale as md
    case .icon:
        return .init(horizontal: 12, vertical: 12, textStyle: KinetixType.labelMd, square: true)
    }
}

private func kinetixCornerRadius(_ corners: KinetixCorners) -> CGFloat {
    switch corners {
    case .sharp:    return 0        // radius/none
    case .default:  return 8        // radius/md — React's `rounded-md`
    case .pill:     return 9999     // radius/full
    }
}

/// A styled button. Provide an `action` and a `label` view builder, exactly
/// like SwiftUI's own `Button`.
///
/// ```swift
/// KinetixButton(action: save) { Text("Save") }
/// KinetixButton(variant: .outline, size: .sm, action: {}) { Text("Cancel") }
/// ```
public struct KinetixButton<Label: View>: View {
    @Environment(\.kinetixColors) private var colors
    @Environment(\.isEnabled) private var isEnabled
    @State private var isHovering = false
    /// `icon` size's square floor: Label Medium (12) + 12pt padding either
    /// side = 36. Scaled against the same text style the role uses, so the
    /// control stays square as the label grows.
    @ScaledMetric(relativeTo: .caption) private var squareMinWidth: CGFloat = 36

    private let variant: KinetixButtonVariant
    private let size: KinetixButtonSize
    private let corners: KinetixCorners
    private let action: () -> Void
    private let label: Label

    public init(
        variant: KinetixButtonVariant = .primary,
        size: KinetixButtonSize = .md,
        corners: KinetixCorners = .default,
        action: @escaping () -> Void,
        @ViewBuilder label: () -> Label
    ) {
        self.variant = variant
        self.size = size
        self.corners = corners
        self.action = action
        self.label = label()
    }

    public var body: some View {
        let s = spec(for: size)
        let isLink = variant == .link
        let radius: CGFloat = isLink ? 0 : kinetixCornerRadius(corners)

        Button(action: action) {
            label
                .font(s.textStyle.font)
                .tracking(s.textStyle.tracking)
                .padding(.horizontal, isLink ? 0 : s.horizontal)   // Link drops its own x-padding (`px-0`)
                .padding(.vertical, isLink ? 0 : s.vertical)
                // icon size renders square — floor the width to the button height
                .frame(minWidth: s.square ? squareMinWidth : nil)
                .foregroundStyle(foreground)
        }
        .buttonStyle(KinetixButtonStyle(radius: radius, resting: background, hover: hoverBackground, pressed: pressedBackground, showsBorder: variant == .outline, border: colors.input))
        .onHover { isHovering = $0 }
    }

    // MARK: - per-variant colour resolution (matches button.tsx resting state)

    private var foreground: Color {
        guard isEnabled else {
            // every disabled variant → muted-foreground text
            return colors.mutedForeground
        }
        switch variant {
        case .primary:     return colors.actionForeground
        case .secondary:   return colors.secondaryForeground
        case .outline:     return colors.foreground
        case .destructive: return colors.destructiveForeground
        case .ghost:       return colors.foreground
        case .link:        return colors.link
        }
    }

    private var background: Color {
        guard isEnabled else {
            switch variant {
            case .outline, .ghost, .link: return .clear      // stay transparent when disabled
            default:                       return colors.border // primary/secondary/destructive → border grey
            }
        }
        switch variant {
        case .primary:     return colors.action
        case .secondary:   return colors.secondary
        case .destructive: return colors.destructive
        case .outline, .ghost, .link: return .clear
        }
    }

    /// Only the enabled primary variant has explicit hover / pressed fills; the rest keep their resting fill.
    private var hoverBackground: Color {
        isEnabled && variant == .primary && isHovering ? colors.actionHover : background
    }

    private var pressedBackground: Color {
        isEnabled && variant == .primary ? colors.actionPressed : background
    }
}

/// Draws the fill (resting, hovered or pressed), the clip and the outline border.
private struct KinetixButtonStyle: ButtonStyle {
    let radius: CGFloat
    let resting: Color
    let hover: Color
    let pressed: Color
    let showsBorder: Bool
    let border: Color

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? pressed : hover)
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay(alignment: .center) {
                if showsBorder {
                    RoundedRectangle(cornerRadius: radius, style: .continuous)
                        .strokeBorder(border, lineWidth: 1) // border/width/default
                }
            }
    }
}
