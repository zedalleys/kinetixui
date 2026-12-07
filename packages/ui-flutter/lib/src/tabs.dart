import 'package:flutter/widgets.dart';
import 'package:flutter/services.dart';

import 'app_text.dart';
import 'kinetix_selection_indicator.dart';
import 'theme.dart';

/// Mirrors `packages/ui/src/components/tabs.tsx`. No root — the caller
/// owns the selected value; `KinetixTabsTrigger` takes `selected` /
/// `onTap` directly. The 36 logical-pixel track is a minimum: large text may
/// grow vertically, and long labels remain reachable in a horizontal viewport.
class KinetixTabsList extends StatelessWidget {
  const KinetixTabsList({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final c = KinetixTheme.of(context);
    final selected = <int>[];
    final builtIn = children.every((child) => child is KinetixTabsTrigger);
    if (builtIn) {
      for (var index = 0; index < children.length; index++) {
        if ((children[index] as KinetixTabsTrigger).selected) {
          selected.add(index);
        }
      }
    }
    final sharesSurface = builtIn && selected.length < 2;
    return Container(
      constraints: const BoxConstraints(minHeight: 36),
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
          color: c.muted, borderRadius: BorderRadius.circular(12)),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: KinetixSelectionIndicator(
          selectedIndex:
              sharesSurface && selected.isNotEmpty ? selected.single : -1,
          sharesSurface: sharesSurface,
          children: children,
        ),
      ),
    );
  }
}

class KinetixTabsTrigger extends StatefulWidget {
  const KinetixTabsTrigger(this.text,
      {super.key, required this.selected, required this.onTap});
  final String text;
  final bool selected;

  /// A null callback disables activation; selected state remains caller owned.
  final VoidCallback? onTap;
  @override
  State<KinetixTabsTrigger> createState() => _KinetixTabsTriggerState();
}

class _KinetixTabsTriggerState extends State<KinetixTabsTrigger> {
  final _focus = FocusNode();
  bool _showFocus = false;
  bool _hasFocus = false;

  int _revealEpoch = 0;
  void _reveal({bool forSelection = true}) {
    final epoch = ++_revealEpoch;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || epoch != _revealEpoch) return;
      if (forSelection ? !widget.selected : !_focus.hasFocus) return;
      final scrollable = Scrollable.maybeOf(context);
      final render = context.findRenderObject();
      // Reveal only in the tab strip, without moving an enclosing page.
      if (scrollable != null &&
          scrollable.position.axis == Axis.horizontal &&
          render != null) {
        scrollable.position
            .ensureVisible(render, alignment: 0.5, duration: Duration.zero);
      }
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    MediaQuery.maybeOf(context);
    Directionality.maybeOf(context);
    if (widget.selected) _reveal();
  }

  @override
  void didUpdateWidget(covariant KinetixTabsTrigger oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.selected &&
        (!oldWidget.selected || oldWidget.text != widget.text)) {
      _reveal();
    }
  }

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
      enabled: widget.onTap != null,
      onFocusChange: (focused) {
        if (_hasFocus != focused) setState(() => _hasFocus = focused);
        if (focused) _reveal(forSelection: false);
      },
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
                style: AppText.labelLg.copyWith(
                    color: widget.selected ? c.foreground : c.mutedForeground)),
          ),
        ),
      ),
    );
  }
}

class KinetixTabsContent extends StatelessWidget {
  const KinetixTabsContent({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Padding(
        padding: const EdgeInsets.only(top: 8), child: child); // mt-2
  }
}
