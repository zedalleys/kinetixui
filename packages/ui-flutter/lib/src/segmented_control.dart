import 'package:flutter/widgets.dart';
import 'package:flutter/services.dart';

import 'app_text.dart';
import 'kinetix_selection_indicator.dart';
import 'theme.dart';

/// Mirrors `packages/ui/src/components/segmented-control.tsx`: an
/// iOS-style single-select strip. Same visual treatment as
/// [KinetixTabsList]/[KinetixTabsTrigger] (filled track, raised selected
/// segment) and the same caller-owns-the-selected-value shape — no root
/// holds shared state, [KinetixSegmentedControlItem] takes `selected`/
/// `onTap` directly, same as `KinetixTabs`.
class KinetixSegmentedControl extends StatelessWidget {
  const KinetixSegmentedControl({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final c = KinetixTheme.of(context);
    final selected = <int>[];
    final builtIn =
        children.every((child) => child is KinetixSegmentedControlItem);
    if (builtIn) {
      for (var index = 0; index < children.length; index++) {
        if ((children[index] as KinetixSegmentedControlItem).selected) {
          selected.add(index);
        }
      }
    }
    final sharesSurface = builtIn && selected.length < 2;
    return Container(
      padding: const EdgeInsets.all(4), // spacing/1
      decoration: BoxDecoration(
          color: c.muted, borderRadius: BorderRadius.circular(12)), // radius/lg
      child: KinetixSelectionIndicator(
        selectedIndex:
            sharesSurface && selected.isNotEmpty ? selected.single : -1,
        sharesSurface: sharesSurface,
        children: [for (final child in children) Expanded(child: child)],
      ),
    );
  }
}

class KinetixSegmentedControlItem extends StatefulWidget {
  const KinetixSegmentedControlItem(this.text,
      {super.key, required this.selected, required this.onTap});
  final String text;
  final bool selected;

  /// A null callback disables activation; selected state remains caller owned.
  final VoidCallback? onTap;
  @override
  State<KinetixSegmentedControlItem> createState() =>
      _KinetixSegmentedControlItemState();
}

class _KinetixSegmentedControlItemState
    extends State<KinetixSegmentedControlItem> {
  final _focus = FocusNode();
  bool _showFocus = false;
  bool _hasFocus = false;

  @override
  void dispose() {
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = KinetixTheme.of(context);
    final paintSelection =
        widget.selected && !KinetixSelectionSurfaceScope.of(context);
    return FocusableActionDetector(
      focusNode: _focus,
      includeFocusSemantics: false,
      onFocusChange: (focused) {
        if (_hasFocus != focused) setState(() => _hasFocus = focused);
      },
      enabled: widget.onTap != null,
      onShowFocusHighlight: (visible) {
        if (_showFocus != visible) setState(() => _showFocus = visible);
      },
      shortcuts: const <ShortcutActivator, Intent>{
        SingleActivator(LogicalKeyboardKey.enter): ActivateIntent(),
        SingleActivator(LogicalKeyboardKey.space): ActivateIntent(),
      },
      actions: <Type, Action<Intent>>{
        ActivateIntent: CallbackAction<ActivateIntent>(onInvoke: (_) {
          widget.onTap?.call();
          return null;
        }),
      },
      child: Semantics(
        container: true,
        button: true,
        focusable: widget.onTap != null,
        focused: _hasFocus,
        selected: widget.selected,
        inMutuallyExclusiveGroup: true,
        enabled: widget.onTap != null,
        onTap: widget.onTap,
        child: GestureDetector(
          excludeFromSemantics: true,
          onTap: widget.onTap,
          behavior: HitTestBehavior.opaque,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            alignment: Alignment.center,
            foregroundDecoration: _showFocus && widget.onTap != null
                ? BoxDecoration(
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: c.focus, width: 2))
                : null,
            decoration: BoxDecoration(
              color: paintSelection ? c.background : const Color(0x00000000),
              borderRadius: BorderRadius.circular(8),
              boxShadow: paintSelection
                  ? const [
                      BoxShadow(
                          color: Color(0x14000000),
                          blurRadius: 2,
                          offset: Offset(0, 1))
                    ]
                  : null,
            ),
            child: Text(widget.text,
                textAlign: TextAlign.center,
                style: AppText.labelMd.copyWith(
                    color: widget.selected ? c.foreground : c.mutedForeground)),
          ),
        ),
      ),
    );
  }
}
