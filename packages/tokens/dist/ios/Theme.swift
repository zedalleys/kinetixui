
//
// Theme.swift
//

// Do not edit directly, this file was auto-generated.


import SwiftUI

public class KinetixTheme {
    public static let colorAccent = UIColor(red: 0.941, green: 0.933, blue: 1.000, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorAccentForeground = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorAction = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** the interactive colour (buttons, selected controls). Defaults to `primary`; override `--action` on its own to split the interactive colour from `primary`. */
    public static let colorActionForeground = UIColor(red: 0.965, green: 0.969, blue: 0.988, alpha: 1) /** text/icons on `action` */
    public static let colorActionHover = UIColor(red: 0.384, green: 0.337, blue: 0.875, alpha: 1) /** Kinetic Weave action at 90% over background; mirrors web alpha state. */
    public static let colorActionPressed = UIColor(red: 0.420, green: 0.373, blue: 0.878, alpha: 1) /** Kinetic Weave action at 85% over background; mirrors web alpha state. */
    public static let colorBackground = UIColor(red: 1.000, green: 1.000, blue: 1.000, alpha: 1) /** figma: surfaceContainerLowest #ffffff */
    public static let colorBorder = UIColor(red: 0.573, green: 0.698, blue: 0.784, alpha: 1) /** figma: outline #92b2c8 */
    public static let colorBrand = UIColor(red: 0.376, green: 0.329, blue: 0.957, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorBrandForeground = UIColor(red: 0.965, green: 0.969, blue: 0.988, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorCard = UIColor(red: 1.000, green: 1.000, blue: 1.000, alpha: 1) /** synth: no Figma card token; = background */
    public static let colorCardForeground = UIColor(red: 0.090, green: 0.137, blue: 0.239, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorChart1 = UIColor(red: 0.376, green: 0.329, blue: 0.957, alpha: 1) /** Data series 1, indigo. Series keep one hue in both themes and are never a status colour. */
    public static let colorChart2 = UIColor(red: 0.941, green: 0.267, blue: 0.482, alpha: 1) /** Data series 2, rose. Series keep one hue in both themes and are never a status colour. */
    public static let colorChart3 = UIColor(red: 0.051, green: 0.631, blue: 0.698, alpha: 1) /** Data series 3, teal. Series keep one hue in both themes and are never a status colour. */
    public static let colorChart4 = UIColor(red: 0.690, green: 0.537, blue: 0.055, alpha: 1) /** Data series 4, ochre. Series keep one hue in both themes and are never a status colour. */
    public static let colorChart5 = UIColor(red: 0.439, green: 0.529, blue: 0.918, alpha: 1) /** Data series 5, periwinkle. Series keep one hue in both themes and are never a status colour. */
    public static let colorChart6 = UIColor(red: 0.216, green: 0.384, blue: 0.118, alpha: 1) /** Data series 6, moss. Series keep one hue in both themes and are never a status colour. */
    public static let colorChart7 = UIColor(red: 0.576, green: 0.369, blue: 0.675, alpha: 1) /** Data series 7, orchid. Series keep one hue in both themes and are never a status colour. */
    public static let colorChart8 = UIColor(red: 0.055, green: 0.557, blue: 0.349, alpha: 1) /** Data series 8, green. Series keep one hue in both themes and are never a status colour. */
    public static let colorDestructive = UIColor(red: 0.776, green: 0.039, blue: 0.039, alpha: 1) /** a11y: figma error #ec5047 is 3.33:1 under on-error / 3.62:1 as text on the page — fails WCAG AA. red.500 #c60a0a clears 5.6:1 / 6.1:1. See ACCESSIBILITY-AUDIT.md. */
    public static let colorDestructiveForeground = UIColor(red: 0.996, green: 0.953, blue: 0.949, alpha: 1) /** figma: onError #fef3f2 */
    public static let colorFocus = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** focus indicator colour. Defaults to `ring`; override `--focus` to theme focus separately. */
    public static let colorForeground = UIColor(red: 0.090, green: 0.137, blue: 0.239, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorInfo = UIColor(red: 0.341, green: 0.467, blue: 0.553, alpha: 1) /** the informational status hue, 4.7419:1 on `background`. Synthesized (Figma exposes no info token). Its old description read "distinct from navy primary", which described the pre-Kinetic-Weave palette: primary is now `indigo.600`. The reason the status families stayed on the inherited slate-blue is the same one — an informational state must not read as the interactive colour — so the value is unchanged and only the wording was wrong. */
    public static let colorInfoForeground = UIColor(red: 0.941, green: 0.969, blue: 1.000, alpha: 1) /** the near-white that pairs with a solid `info` fill, 4.3927:1 on it — below AA, and left as it is because no component draws this pair: Banner, Inform and ResultState use `bg-info/10` with `on-info-container`, which is what check-contrast.mjs measures. A consumer that wants solid-filled info text should pick its own foreground. */
    public static let colorInput = UIColor(red: 0.573, green: 0.698, blue: 0.784, alpha: 1) /** figma: outline #92b2c8 (same as border) */
    public static let colorLink = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** inline link / Link-button text colour. Defaults to `primary`. */
    public static let colorMuted = UIColor(red: 0.965, green: 0.965, blue: 0.965, alpha: 1) /** figma: surfaceContainer #f6f6f6 */
    public static let colorMutedForeground = UIColor(red: 0.427, green: 0.427, blue: 0.427, alpha: 1) /** figma: onSurfaceVariant #6d6d6d */
    public static let colorOnDestructiveContainer = UIColor(red: 0.776, green: 0.039, blue: 0.039, alpha: 1) /** text and icons on a tinted error surface (`destructive` at 10%). Light: the same step as `destructive`, which clears AA at its worst case (4.71:1 over `muted`). Named for the `destructive` role it sits on, not `error` — the two names are reconciled separately. */
    public static let colorOnInfoContainer = UIColor(red: 0.224, green: 0.353, blue: 0.439, alpha: 1) /** text and icons on a tinted info surface (`info` at 10% over the page) — Banner and Inform information, on every platform. `info` itself is 4.19:1 on its own 10% tint; this is 6.47:1. Web exposes it as `text-info-on-container`; SwiftUI, Compose and Flutter as `onInfoContainer`. */
    public static let colorOnSuccessContainer = UIColor(red: 0.275, green: 0.322, blue: 0.271, alpha: 1) /** text and icons on a tinted success surface (`success` at 15% over the page) — Banner, Inform and ResultState success, on every platform. `success` itself is 4.20:1 on its own 15% tint over `muted` (a notice inside a muted panel, the tightest surface it ships on) and fails AA there; this is 6.26:1 at the same worst case. Web exposes it as `text-success-on-container`; SwiftUI, Compose and Flutter as `onSuccessContainer`. The same hex as the Figma `semantic.on-success-container`, but this is the per-mode role — the Figma block is light-only, so it cannot be used directly. */
    public static let colorOnWarningContainer = UIColor(red: 0.498, green: 0.357, blue: 0.129, alpha: 1) /** text and icons on a tinted warning surface (`warning` at 15%). Light: the same step as `warning`, which already clears AA at its worst case (4.63:1 over `muted`). It exists as its own role so all four statuses are addressed the same way and a theme that moves `warning` cannot silently take the on-container text with it. */
    public static let colorPopover = UIColor(red: 1.000, green: 1.000, blue: 1.000, alpha: 1) /** synth: no Figma popover token; = background */
    public static let colorPopoverForeground = UIColor(red: 0.090, green: 0.137, blue: 0.239, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorPrimary = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorPrimaryForeground = UIColor(red: 0.965, green: 0.969, blue: 0.988, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorRing = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorScrim = UIColor(red: 0.000, green: 0.000, blue: 0.000, alpha: 0.4) /** the dimming layer behind a modal surface (Dialog, AlertDialog, Sheet, Drawer, Modal, Command, Tour, mobile Sidebar) on every platform: black at 40%. Black, not `foreground` — in dark `foreground` is near-white and would lift the page toward the dialog's own surface. The alpha is part of the role, so draw it as is (web `bg-scrim`, native `colors.scrim`) rather than adding opacity. */
    public static let colorSecondary = UIColor(red: 0.780, green: 0.812, blue: 0.780, alpha: 1) /** figma secondaryContainer was green.50 #f1f3f1 (invisible on bg); deepened to green.200 #c7cfc7 so a secondary button/chip clearly stands off the white page — same sage hue */
    public static let colorSecondaryForeground = UIColor(red: 0.275, green: 0.322, blue: 0.271, alpha: 1) /** green.700 #465245 on secondary green.200 #c7cfc7 clears ~5.2:1 */
    public static let colorSemanticError = UIColor(red: 0.925, green: 0.314, blue: 0.278, alpha: 1) /** figma: error (NOT red.500 #c60a0a — Figma keeps error as its own value) */
    public static let colorSemanticErrorContainer = UIColor(red: 0.996, green: 0.953, blue: 0.949, alpha: 1) /** figma: errorContainer */
    public static let colorSemanticInfoContainer = UIColor(red: 0.941, green: 0.969, blue: 1.000, alpha: 1)
    public static let colorSemanticMutedOnContainer = UIColor(red: 0.380, green: 0.380, blue: 0.380, alpha: 1) /** secondary text on a tinted container (bg-primary/10, bg-destructive/10 and their /5 variants) — IoT device, group and activity cards. --muted-foreground (neutral.600 #6d6d6d) is tuned against --background and --muted and clears AA there at 5.17:1, but a 10% tint eats the margin: 4.43:1 on bg-primary/10 and 4.33:1 on bg-destructive/10. This is one step darker and clears AA on every tint those surfaces use, worst case 4.79:1 on bg-destructive/10 over --muted, while staying visibly lighter than --foreground. Exposed as text-muted-on-container. */
    public static let colorSemanticOnError = UIColor(red: 0.996, green: 0.953, blue: 0.949, alpha: 1) /** figma: onError */
    public static let colorSemanticOnErrorContainer = UIColor(red: 0.925, green: 0.314, blue: 0.278, alpha: 1) /** figma: onErrorContainer */
    public static let colorSemanticOnInfoContainer = UIColor(red: 0.224, green: 0.353, blue: 0.439, alpha: 1) /** text on a tinted info surface (bg-info/10) — Banner/Inform information. --info itself is only 4.15:1 on its own 10% tint; this clears AA. Exposed as text-info-on-container. */
    public static let colorSemanticOnSuccessContainer = UIColor(red: 0.275, green: 0.322, blue: 0.271, alpha: 1)
    public static let colorSemanticOnWarningContainer = UIColor(red: 0.976, green: 0.475, blue: 0.027, alpha: 1) /** figma: onWarningContainer */
    public static let colorSemanticSuccessContainer = UIColor(red: 0.945, green: 0.953, blue: 0.945, alpha: 1)
    public static let colorSemanticWarning = UIColor(red: 0.976, green: 0.475, blue: 0.027, alpha: 1)
    public static let colorSemanticWarningContainer = UIColor(red: 1.000, green: 0.973, blue: 0.922, alpha: 1) /** figma: warningContainer */
    public static let colorSidebar = UIColor(red: 0.980, green: 0.980, blue: 0.980, alpha: 1)
    public static let colorSidebarAccent = UIColor(red: 0.941, green: 0.933, blue: 1.000, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorSidebarAccentForeground = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorSidebarBorder = UIColor(red: 0.878, green: 0.878, blue: 0.878, alpha: 1)
    public static let colorSidebarForeground = UIColor(red: 0.090, green: 0.137, blue: 0.239, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorSidebarPrimary = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorSidebarPrimaryForeground = UIColor(red: 0.965, green: 0.969, blue: 0.988, alpha: 1) /** Kinetic Weave v1 semantic role; existing token name preserved. */
    public static let colorSidebarRing = UIColor(red: 0.318, green: 0.263, blue: 0.859, alpha: 1)
    public static let colorSuccess = UIColor(red: 0.365, green: 0.427, blue: 0.361, alpha: 1) /** synth: no Figma success token; green ramp step 6 (distinct from secondary) */
    public static let colorSuccessForeground = UIColor(red: 0.945, green: 0.953, blue: 0.945, alpha: 1) /** synth */
    public static let colorSurfaceGrouped = UIColor(red: 0.965, green: 0.965, blue: 0.965, alpha: 1) /** A grouped section that raised content (Card) sits on. Light: the grey of `muted`. Its own role because dark `muted` is lighter than `card`, which made a card on a group read as recessed. Surface model: TOKENS.md. */
    public static let colorTertiary = UIColor(red: 0.690, green: 0.690, blue: 0.690, alpha: 1) /** figma: tertiary — switch off-track */
    public static let colorTertiaryForeground = UIColor(red: 0.941, green: 0.969, blue: 1.000, alpha: 1)
    public static let colorWarning = UIColor(red: 0.498, green: 0.357, blue: 0.129, alpha: 1) /** a11y: Figma onWarningContainer #f97907 is 2.7:1 as text on the page / 2.6:1 in the Tag warning variant — fails WCAG AA. amber.800 #7f5b21 clears 6.1:1 / 5.8:1. Dark --warning stays bright (amber.400). See ACCESSIBILITY-AUDIT.md. */
    public static let colorWarningForeground = UIColor(red: 1.000, green: 0.973, blue: 0.922, alpha: 1) /** figma: warningContainer #fff8eb */
}