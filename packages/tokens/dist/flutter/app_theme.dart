
//
// app_theme.dart
//

// Do not edit directly, this file was auto-generated.



import 'dart:ui';

class KinetixTheme {
    KinetixTheme._();

    static const colorAccent = Color(0xFFF0EEFF); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorAccentForeground = Color(0xFF5143DB); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorAction = Color(0xFF5143DB); /** the interactive colour (buttons, selected controls). Defaults to `primary`; override `--action` on its own to split the interactive colour from `primary`. */
    static const colorActionForeground = Color(0xFFF6F7FC); /** text/icons on `action` */
    static const colorActionHover = Color(0xFF6256DF); /** Kinetic Weave action at 90% over background; mirrors web alpha state. */
    static const colorActionPressed = Color(0xFF6B5FE0); /** Kinetic Weave action at 85% over background; mirrors web alpha state. */
    static const colorBackground = Color(0xFFFFFFFF); /** figma: surfaceContainerLowest #ffffff */
    static const colorBorder = Color(0xFF92B2C8); /** figma: outline #92b2c8 */
    static const colorBrand = Color(0xFF6054F4); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorBrandForeground = Color(0xFFF6F7FC); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorCard = Color(0xFFFFFFFF); /** synth: no Figma card token; = background */
    static const colorCardForeground = Color(0xFF17233D); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorChart1 = Color(0xFF6054F4); /** Data series 1, indigo. Series keep one hue in both themes and are never a status colour. */
    static const colorChart2 = Color(0xFFF0447B); /** Data series 2, rose. Series keep one hue in both themes and are never a status colour. */
    static const colorChart3 = Color(0xFF0DA1B2); /** Data series 3, teal. Series keep one hue in both themes and are never a status colour. */
    static const colorChart4 = Color(0xFFB0890E); /** Data series 4, ochre. Series keep one hue in both themes and are never a status colour. */
    static const colorChart5 = Color(0xFF7087EA); /** Data series 5, periwinkle. Series keep one hue in both themes and are never a status colour. */
    static const colorChart6 = Color(0xFF37621E); /** Data series 6, moss. Series keep one hue in both themes and are never a status colour. */
    static const colorChart7 = Color(0xFF935EAC); /** Data series 7, orchid. Series keep one hue in both themes and are never a status colour. */
    static const colorChart8 = Color(0xFF0E8E59); /** Data series 8, green. Series keep one hue in both themes and are never a status colour. */
    static const colorDestructive = Color(0xFFC60A0A); /** a11y: figma error #ec5047 is 3.33:1 under on-error / 3.62:1 as text on the page — fails WCAG AA. red.500 #c60a0a clears 5.6:1 / 6.1:1. See ACCESSIBILITY-AUDIT.md. */
    static const colorDestructiveForeground = Color(0xFFFEF3F2); /** figma: onError #fef3f2 */
    static const colorFocus = Color(0xFF5143DB); /** focus indicator colour. Defaults to `ring`; override `--focus` to theme focus separately. */
    static const colorForeground = Color(0xFF17233D); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorInfo = Color(0xFF57778D); /** the informational status hue, 4.7419:1 on `background`. Synthesized (Figma exposes no info token). Its old description read "distinct from navy primary", which described the pre-Kinetic-Weave palette: primary is now `indigo.600`. The reason the status families stayed on the inherited slate-blue is the same one — an informational state must not read as the interactive colour — so the value is unchanged and only the wording was wrong. */
    static const colorInfoForeground = Color(0xFFF0F7FF); /** the near-white that pairs with a solid `info` fill, 4.3927:1 on it — below AA, and left as it is because no component draws this pair: Banner, Inform and ResultState use `bg-info/10` with `on-info-container`, which is what check-contrast.mjs measures. A consumer that wants solid-filled info text should pick its own foreground. */
    static const colorInput = Color(0xFF92B2C8); /** figma: outline #92b2c8 (same as border) */
    static const colorLink = Color(0xFF5143DB); /** inline link / Link-button text colour. Defaults to `primary`. */
    static const colorMuted = Color(0xFFF6F6F6); /** figma: surfaceContainer #f6f6f6 */
    static const colorMutedForeground = Color(0xFF6D6D6D); /** figma: onSurfaceVariant #6d6d6d */
    static const colorOnDestructiveContainer = Color(0xFFC60A0A); /** text and icons on a tinted error surface (`destructive` at 10%). Light: the same step as `destructive`, which clears AA at its worst case (4.71:1 over `muted`). Named for the `destructive` role it sits on, not `error` — the two names are reconciled separately. */
    static const colorOnInfoContainer = Color(0xFF395A70); /** text and icons on a tinted info surface (`info` at 10% over the page) — Banner and Inform information, on every platform. `info` itself is 4.19:1 on its own 10% tint; this is 6.47:1. Web exposes it as `text-info-on-container`; SwiftUI, Compose and Flutter as `onInfoContainer`. */
    static const colorOnSuccessContainer = Color(0xFF465245); /** text and icons on a tinted success surface (`success` at 15% over the page) — Banner, Inform and ResultState success, on every platform. `success` itself is 4.20:1 on its own 15% tint over `muted` (a notice inside a muted panel, the tightest surface it ships on) and fails AA there; this is 6.26:1 at the same worst case. Web exposes it as `text-success-on-container`; SwiftUI, Compose and Flutter as `onSuccessContainer`. The same hex as the Figma `semantic.on-success-container`, but this is the per-mode role — the Figma block is light-only, so it cannot be used directly. */
    static const colorOnWarningContainer = Color(0xFF7F5B21); /** text and icons on a tinted warning surface (`warning` at 15%). Light: the same step as `warning`, which already clears AA at its worst case (4.63:1 over `muted`). It exists as its own role so all four statuses are addressed the same way and a theme that moves `warning` cannot silently take the on-container text with it. */
    static const colorPopover = Color(0xFFFFFFFF); /** synth: no Figma popover token; = background */
    static const colorPopoverForeground = Color(0xFF17233D); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorPrimary = Color(0xFF5143DB); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorPrimaryForeground = Color(0xFFF6F7FC); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorRing = Color(0xFF5143DB); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorScrim = Color(0x66000000); /** the dimming layer behind a modal surface (Dialog, AlertDialog, Sheet, Drawer, Modal, Command, Tour, mobile Sidebar) on every platform: black at 40%. Black, not `foreground` — in dark `foreground` is near-white and would lift the page toward the dialog's own surface. The alpha is part of the role, so draw it as is (web `bg-scrim`, native `colors.scrim`) rather than adding opacity. */
    static const colorSecondary = Color(0xFFC7CFC7); /** figma secondaryContainer was green.50 #f1f3f1 (invisible on bg); deepened to green.200 #c7cfc7 so a secondary button/chip clearly stands off the white page — same sage hue */
    static const colorSecondaryForeground = Color(0xFF465245); /** green.700 #465245 on secondary green.200 #c7cfc7 clears ~5.2:1 */
    static const colorSemanticError = Color(0xFFEC5047); /** figma: error (NOT red.500 #c60a0a — Figma keeps error as its own value) */
    static const colorSemanticErrorContainer = Color(0xFFFEF3F2); /** figma: errorContainer */
    static const colorSemanticInfoContainer = Color(0xFFF0F7FF);
    static const colorSemanticMutedOnContainer = Color(0xFF616161); /** secondary text on a tinted container (bg-primary/10, bg-destructive/10 and their /5 variants) — IoT device, group and activity cards. --muted-foreground (neutral.600 #6d6d6d) is tuned against --background and --muted and clears AA there at 5.17:1, but a 10% tint eats the margin: 4.43:1 on bg-primary/10 and 4.33:1 on bg-destructive/10. This is one step darker and clears AA on every tint those surfaces use, worst case 4.79:1 on bg-destructive/10 over --muted, while staying visibly lighter than --foreground. Exposed as text-muted-on-container. */
    static const colorSemanticOnError = Color(0xFFFEF3F2); /** figma: onError */
    static const colorSemanticOnErrorContainer = Color(0xFFEC5047); /** figma: onErrorContainer */
    static const colorSemanticOnInfoContainer = Color(0xFF395A70); /** text on a tinted info surface (bg-info/10) — Banner/Inform information. --info itself is only 4.15:1 on its own 10% tint; this clears AA. Exposed as text-info-on-container. */
    static const colorSemanticOnSuccessContainer = Color(0xFF465245);
    static const colorSemanticOnWarningContainer = Color(0xFFF97907); /** figma: onWarningContainer */
    static const colorSemanticSuccessContainer = Color(0xFFF1F3F1);
    static const colorSemanticWarning = Color(0xFFF97907);
    static const colorSemanticWarningContainer = Color(0xFFFFF8EB); /** figma: warningContainer */
    static const colorSidebar = Color(0xFFFAFAFA);
    static const colorSidebarAccent = Color(0xFFF0EEFF); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorSidebarAccentForeground = Color(0xFF5143DB); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorSidebarBorder = Color(0xFFE0E0E0);
    static const colorSidebarForeground = Color(0xFF17233D); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorSidebarPrimary = Color(0xFF5143DB); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorSidebarPrimaryForeground = Color(0xFFF6F7FC); /** Kinetic Weave v1 semantic role; existing token name preserved. */
    static const colorSidebarRing = Color(0xFF5143DB);
    static const colorSuccess = Color(0xFF5D6D5C); /** synth: no Figma success token; green ramp step 6 (distinct from secondary) */
    static const colorSuccessForeground = Color(0xFFF1F3F1); /** synth */
    static const colorSurfaceGrouped = Color(0xFFF6F6F6); /** A grouped section that raised content (Card) sits on. Light: the grey of `muted`. Its own role because dark `muted` is lighter than `card`, which made a card on a group read as recessed. Surface model: TOKENS.md. */
    static const colorTertiary = Color(0xFFB0B0B0); /** figma: tertiary — switch off-track */
    static const colorTertiaryForeground = Color(0xFFF0F7FF);
    static const colorWarning = Color(0xFF7F5B21); /** a11y: Figma onWarningContainer #f97907 is 2.7:1 as text on the page / 2.6:1 in the Tag warning variant — fails WCAG AA. amber.800 #7f5b21 clears 6.1:1 / 5.8:1. Dark --warning stays bright (amber.400). See ACCESSIBILITY-AUDIT.md. */
    static const colorWarningForeground = Color(0xFFFFF8EB); /** figma: warningContainer #fff8eb */
}