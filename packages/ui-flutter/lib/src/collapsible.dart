import 'package:flutter/widgets.dart';
import 'package:flutter/rendering.dart' show RenderAnimatedSize;

import 'kinetix_disclosure_motion.dart';

/// Mirrors `packages/ui/src/components/collapsible.tsx` — a bare re-export
/// of Radix's Collapsible whose only contribution is the show/hide
/// animation. The caller owns its toggle control and passes state through
/// as `expanded`.
class KinetixCollapsible extends StatefulWidget {
  const KinetixCollapsible(
      {super.key, required this.expanded, required this.child});

  final bool expanded;
  final Widget child;

  @override
  State<KinetixCollapsible> createState() => _KinetixCollapsibleState();
}

class _KinetixCollapsibleState extends State<KinetixCollapsible> {
  final _sizeKey = GlobalKey();
  bool _reduce = false;
  bool _suppressUntilEnd = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final wasReduced = _reduce;
    _reduce = KinetixDisclosureMotion.reduceMotionOf(context);
    if (_reduce) {
      _suppressUntilEnd = true;
    } else if (wasReduced) {
      final rendered = _sizeKey.currentContext?.findRenderObject();
      _suppressUntilEnd =
          rendered is RenderAnimatedSize && rendered.isAnimating;
    }
  }

  @override
  void didUpdateWidget(covariant KinetixCollapsible oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!_reduce && widget.expanded != oldWidget.expanded) {
      _suppressUntilEnd = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    // Changing AnimationController.duration does not retime an active simulation.
    // Suppress its evaluated curve too, without remounting focused child state.
    // Hold suppression until settlement/new intent, so re-enabling cannot rebound.
    return AnimatedSize(
      key: _sizeKey,
      duration: KinetixDisclosureMotion.durationOf(context),
      curve: _suppressUntilEnd
          ? const Threshold(0)
          : widget.expanded
              ? KinetixDisclosureMotion.enterCurve
              : KinetixDisclosureMotion.exitCurve,
      alignment: Alignment.topCenter,
      onEnd: () {
        if (mounted && !_reduce && _suppressUntilEnd) {
          setState(() => _suppressUntilEnd = false);
        }
      },
      child: widget.expanded
          ? widget.child
          : const SizedBox(width: double.infinity, height: 0),
    );
  }
}
