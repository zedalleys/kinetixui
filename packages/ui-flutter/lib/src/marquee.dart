import 'package:flutter/material.dart';

import 'kinetix_loop_motion.dart';

/// Mirrors `packages/ui/src/components/marquee.tsx`: an auto-scrolling
/// horizontal ticker (logo strip, testimonials). Measures `child`'s width
/// after the first frame, then drives a repeating [AnimationController]
/// translating a duplicated row by exactly `-width` per loop — the same
/// "duplicate + shift by one content-width" technique as the web version,
/// since Flutter has no CSS keyframe to lean on. The duplicate copy is
/// wrapped in `Semantics(excludeSemantics: true)`, same accessibility fix
/// as the web port. `pauseOnHover` isn't ported — hover isn't a primary
/// mobile interaction, unlike the web (and desktop-pointer) case it's
/// built for.
///
/// With animations removed it does not scroll by itself ([KinetixLoopMotion]):
/// it renders one copy of [child], unmasked, in a row the reader scrolls by
/// hand. Stopping the ticker in place would leave whatever sat past the edge
/// unreachable.
class KinetixMarquee extends StatefulWidget {
  const KinetixMarquee(
      {super.key,
      required this.child,
      this.duration = const Duration(seconds: 32),
      this.autoScroll = true});

  final Widget child;
  final Duration duration;

  /// Caller-owned automatic-motion choice. False presents one unmasked,
  /// manually scrollable copy. Compose a reachable Stop/Start control.
  final bool autoScroll;

  @override
  State<KinetixMarquee> createState() => _KinetixMarqueeState();
}

class _KinetixMarqueeState extends State<KinetixMarquee>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  final GlobalKey _contentKey = GlobalKey();
  double _contentWidth = 0;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: widget.duration);
  }

  void _measure() {
    final box = _contentKey.currentContext?.findRenderObject() as RenderBox?;
    if (box != null && mounted && box.size.width != _contentWidth) {
      setState(() => _contentWidth = box.size.width);
    }
  }

  bool _runs = true;
  bool _measureScheduled = false;

  void _scheduleMeasure() {
    if (!_runs || _measureScheduled) return;
    _measureScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _measureScheduled = false;
      if (mounted && _runs) _measure();
    });
  }

  @override
  void didUpdateWidget(covariant KinetixMarquee oldWidget) {
    super.didUpdateWidget(oldWidget);
    final changedDuration = oldWidget.duration != widget.duration;
    if (changedDuration) _controller.duration = widget.duration;
    final nextRuns = KinetixLoopMotion.runsOf(context) && widget.autoScroll;
    if (nextRuns != _runs) {
      _runs = nextRuns;
      KinetixLoopMotion.sync(_controller, runs: _runs);
    } else if (_runs && changedDuration) {
      // Retarget from the current phase, not an obsolete zero.
      _controller.repeat();
    }
    _scheduleMeasure();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _runs = KinetixLoopMotion.runsOf(context) && widget.autoScroll;
    KinetixLoopMotion.sync(_controller, runs: _runs);
    // The moving row is only built while running, so it is measured then.
    _scheduleMeasure();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!_runs) {
      return SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: KeyedSubtree(key: _contentKey, child: widget.child));
    }
    return ClipRect(
      child: ShaderMask(
        shaderCallback: (bounds) => const LinearGradient(
          colors: [
            Colors.transparent,
            Colors.black,
            Colors.black,
            Colors.transparent
          ],
          stops: [0, 0.08, 0.92, 1],
        ).createShader(bounds),
        blendMode: BlendMode.dstIn,
        // The viewport stays bounded for clipping/masking. Only the track
        // receives natural horizontal constraints, so long content is not
        // reported as a RenderFlex overflow. Physical left anchoring and track
        // order preserve the documented negative-width loop in either locale;
        // descendants still inherit their ambient text reading direction.
        child: OverflowBox(
          alignment: Alignment.topLeft,
          minWidth: 0,
          maxWidth: double.infinity,
          child: AnimatedBuilder(
            animation: _controller,
            builder: (context, _) {
              final dx =
                  _contentWidth == 0 ? 0.0 : -_controller.value * _contentWidth;
              return Transform.translate(
                offset: Offset(dx, 0),
                child: Row(
                  textDirection: TextDirection.ltr,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    NotificationListener<SizeChangedLayoutNotification>(
                      onNotification: (_) {
                        _scheduleMeasure();
                        return false;
                      },
                      child: SizeChangedLayoutNotifier(
                          child: KeyedSubtree(
                              key: _contentKey, child: widget.child)),
                    ),
                    Semantics(
                      excludeSemantics: true,
                      child: IgnorePointer(
                        child: ExcludeFocus(child: widget.child),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
