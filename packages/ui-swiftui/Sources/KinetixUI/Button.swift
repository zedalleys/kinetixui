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
                // icon size renders square — see KinetixSquareLayout
                .kinetixSquare(s.square)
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


/// Renders its content square, at the larger of the content's own two dimensions.
///
/// The `icon` size used to floor its width with
/// `@ScaledMetric(relativeTo: .caption) = 36`, read as "Label Medium (12) + 12pt
/// padding either side". That made the floor and the height two INDEPENDENT functions
/// of Dynamic Type: `@ScaledMetric` scales the whole 36, padding included, while the
/// height is a scaled label plus 24pt of padding that does not scale. Measured on a
/// UIKit host they never agreed, and they crossed over:
///
///     xSmall           32.33 x 35.67     taller than wide
///     large (default)  36.00 x 38.00     taller than wide
///     xxxLarge         51.67 x 43.67     wider than tall
///     accessibility2   72.00 x 51.67
///     accessibility5  114.67 x 68.00     the reported defect
///
/// The 36 was also arithmetically wrong at the default size: a label's rendered
/// height is its line height, not its point size, so the true height is 38. A
/// constant cannot be made to track the height — it can only be tuned until it
/// agrees at one step.
///
/// Reading the height through a preference was tried and rejected by measurement:
/// `sizeThatFits` resolves in a single pass, so the preference arrives after the size
/// is decided and the control measured NARROWER than tall at every step
/// (-3.33 to -14.33). A `Layout` resolves in that same pass, which is why this is one.
///
/// iOS 16 / macOS 13 is the package floor, and `Layout` is available from there.
struct KinetixSquareLayout: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let content = subviews.first?.sizeThatFits(proposal) ?? .zero
        let side = max(content.width, content.height)
        return CGSize(width: side, height: side)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for subview in subviews {
            subview.place(at: CGPoint(x: bounds.midX, y: bounds.midY), anchor: .center, proposal: proposal)
        }
    }
}

private extension View {
    /// Applied only by the `icon` size. Module-private: no consumer sets it.
    @ViewBuilder func kinetixSquare(_ square: Bool) -> some View {
        if square { KinetixSquareLayout() { self } } else { self }
    }
}
