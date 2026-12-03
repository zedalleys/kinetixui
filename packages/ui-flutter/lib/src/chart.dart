import 'dart:math' as math;
import 'package:flutter/widgets.dart';

import 'theme.dart';

class KinetixChartPoint {
  const KinetixChartPoint(
      {required this.label, required this.value, this.seriesIndex = 0});

  final String label;
  final double value;
  final int seriesIndex;
}

/// Mirrors `packages/ui/src/components/chart.tsx` (a recharts theming
/// shell). Flutter has no system charting framework and this package
/// takes no charting dependency, so `KinetixChart` hand-draws a **bar
/// chart** with `CustomPaint` — bars scaled to the max value, coloured
/// from the `--chart-1…5` token palette (`KinetixColors.chart`). Line /
/// area kinds are a follow-up (a real charting library is the call there,
/// same as the Compose port deferred).
class KinetixChart extends StatelessWidget {
  const KinetixChart(this.points,
      {super.key,
      this.height = 200,
      this.semanticLabel = 'Chart',
      this.emptyLabel = 'No chart data',
      this.invalidLabel = 'Invalid chart data'});

  final List<KinetixChartPoint> points;
  final double height;

  /// Caller-localizable presentation words. Supply meaningful nonempty labels.
  /// Values remain raw caller-supplied doubles; this is not business precision.
  final String semanticLabel;
  final String emptyLabel;
  final String invalidLabel;

  @override
  Widget build(BuildContext context) {
    final c = KinetixTheme.of(context);
    final snapshot = List<KinetixChartPoint>.of(points);
    if (snapshot.isEmpty) {
      return SizedBox(
          height: height,
          width: double.infinity,
          child: Center(child: Text(emptyLabel)));
    }
    // A nonfinite reading invalidates the whole plot, rather than silently
    // manufacturing zero or presenting a plausible partial dataset.
    if (snapshot.any((p) => !p.value.isFinite)) {
      return SizedBox(
          height: height,
          width: double.infinity,
          child: Center(child: Text(invalidLabel)));
    }
    final direction = Directionality.of(context);
    final scaler = MediaQuery.textScalerOf(context);
    return Semantics(
      container: true,
      label:
          '$semanticLabel. ${snapshot.map((p) => '${p.label}: ${p.value}').join('; ')}',
      textDirection: direction,
      child: ExcludeSemantics(
          child: SizedBox(
        height: height,
        width: double.infinity,
        child: CustomPaint(
            painter: _BarChartPainter(
          points: snapshot,
          palette: c.chart,
          axis: c.border,
          labelColor: c.mutedForeground,
          direction: direction,
          scaler: scaler,
        )),
      )),
    );
  }
}

class _BarChartPainter extends CustomPainter {
  _BarChartPainter({
    required this.points,
    required this.palette,
    required this.axis,
    required this.labelColor,
    required this.direction,
    required this.scaler,
  });

  final List<KinetixChartPoint> points;
  final List<Color> palette;
  final Color axis;
  final Color labelColor;
  final TextDirection direction;
  final TextScaler scaler;

  @override
  void paint(Canvas canvas, Size size) {
    if (points.isEmpty) return;

    final labelHeight = math.max(18.0, scaler.scale(10) * 1.2 + 4);
    final chartHeight = size.height - labelHeight;
    if (!size.width.isFinite ||
        !size.height.isFinite ||
        size.width <= 0 ||
        chartHeight <= 4 ||
        palette.isEmpty) {
      return;
    }
    // Normalize before subtracting to avoid overflow of max - min for
    // finite values near opposite IEEE754 extremes.
    final maxAbs = points.fold<double>(0, (m, p) => math.max(m, p.value.abs()));
    double normalized(KinetixChartPoint p) =>
        maxAbs == 0 ? 0 : p.value / maxAbs;
    final high = points.fold<double>(0, (m, p) => math.max(m, normalized(p)));
    final low = points.fold<double>(0, (m, p) => math.min(m, normalized(p)));
    final span = high == low ? 1.0 : high - low;
    final usable = chartHeight - 4;
    final zeroY = 4 + high / span * usable;

    // baseline
    final axisPaint = Paint()
      ..color = axis
      ..strokeWidth = 1;
    canvas.drawLine(Offset(0, zeroY), Offset(size.width, zeroY), axisPaint);

    final double slot = size.width / points.length;
    final double barWidth = slot * 0.6;

    for (var i = 0; i < points.length; i++) {
      final p = points[i];
      final double h = normalized(p).abs() / span * usable;
      final double left = i * slot + (slot - barWidth) / 2;
      final rect =
          Rect.fromLTWH(left, p.value >= 0 ? zeroY - h : zeroY, barWidth, h);
      final barPaint = Paint()..color = palette[p.seriesIndex % palette.length];
      canvas.drawRRect(
        RRect.fromRectAndCorners(rect,
            topLeft: const Radius.circular(3),
            topRight: const Radius.circular(3)),
        barPaint,
      );

      final tp = TextPainter(
        text: TextSpan(
            text: p.label, style: TextStyle(fontSize: 10, color: labelColor)),
        textDirection: direction,
        textScaler: scaler,
        maxLines: 1,
        ellipsis: '…',
      )..layout(maxWidth: slot);
      tp.paint(
          canvas, Offset(i * slot + (slot - tp.width) / 2, chartHeight + 4));
    }
  }

  @override
  bool shouldRepaint(_BarChartPainter oldDelegate) =>
      oldDelegate.points != points ||
      oldDelegate.palette != palette ||
      oldDelegate.axis != axis ||
      oldDelegate.labelColor != labelColor ||
      oldDelegate.direction != direction ||
      oldDelegate.scaler != scaler;
}
