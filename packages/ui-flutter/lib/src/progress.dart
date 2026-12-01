import 'package:flutter/widgets.dart';

import 'app_text.dart';
import 'theme.dart';

/// A read-only supplied percentage, not an upload acknowledgement. Finite values
/// retain the existing 0–100 clamp; nonfinite input is explicitly unavailable.
class KinetixProgress extends StatelessWidget {
  const KinetixProgress({
    super.key,
    required this.value,
    this.semanticLabel = 'Progress',
    this.unavailableLabel = 'Unavailable',
  });

  final double value;

  /// Supply a contextual, localized name when the percentage needs one.
  final String semanticLabel;

  /// Visible and semantic recovery from invalid/nonfinite input; never 0% or 100%.
  final String unavailableLabel;

  @override
  Widget build(BuildContext context) {
    final c = KinetixTheme.of(context);
    final available = value.isFinite;
    final double percentage = available ? value.clamp(0.0, 100.0) : 0;
    final fraction = percentage / 100;
    final percentageText = percentage == percentage.roundToDouble()
        ? percentage.toInt().toString()
        : percentage.toString();
    final track = ClipRRect(
      borderRadius: BorderRadius.circular(9999),
      child: SizedBox(
        height: 8,
        child: Stack(
          children: [
            Positioned.fill(child: ColoredBox(color: c.muted)),
            Positioned.fill(
              child: Align(
                alignment: AlignmentDirectional.centerStart,
                child: FractionallySizedBox(
                  widthFactor: fraction,
                  heightFactor: 1,
                  child: ColoredBox(color: c.action),
                ),
              ),
            ),
          ],
        ),
      ),
    );
    return Semantics(
      container: true,
      label: semanticLabel,
      value: available ? '$percentageText%' : unavailableLabel,
      excludeSemantics: true,
      child: available
          ? track
          : Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(unavailableLabel,
                    style: AppText.labelSm.copyWith(color: c.mutedForeground)),
                const SizedBox(height: 4),
                track,
              ],
            ),
    );
  }
}
