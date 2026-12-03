import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(Widget w) => Directionality(
      textDirection: TextDirection.ltr,
      child: KinetixTheme(
        brightness: Brightness.light,
        child: Center(child: SizedBox(width: 300, child: w)),
      ),
    );
void main() {
  testWidgets('P14 empty and mixed nonfinite chart truthful feedback', (
    t,
  ) async {
    await t.pumpWidget(host(const KinetixChart([])));
    expect(find.text('No chart data'), findsOneWidget);
    await t.pumpWidget(
      host(
        const KinetixChart([
          KinetixChartPoint(label: 'Known', value: 10),
          KinetixChartPoint(label: 'Unknown', value: double.nan),
        ]),
      ),
    );
    expect(find.text('Invalid chart data'), findsOneWidget);
  });
  testWidgets('P14 chart signed raw values accessible and geometry bounded', (
    t,
  ) async {
    final semantics = t.ensureSemantics();
    await t.pumpWidget(
      host(
        const KinetixChart([
          KinetixChartPoint(label: 'Zero', value: 0),
          KinetixChartPoint(label: 'Positive', value: 10),
          KinetixChartPoint(label: 'Negative', value: -3),
        ]),
      ),
    );
    expect(
      find.bySemanticsLabel(RegExp('Negative: -3')),
      findsOneWidget,
      reason: 'P14 fullsigneddata available in semantics',
    );
    final painter = t
        .widget<CustomPaint>(
          find.descendant(
            of: find.byType(KinetixChart),
            matching: find.byType(CustomPaint),
          ),
        )
        .painter!;
    final canvas = TestRecordingCanvas();
    painter.paint(canvas, const Size(300, 200));
    final rects = canvas.invocations
        .where((x) => x.invocation.memberName == #drawRRect)
        .map((x) => (x.invocation.positionalArguments.first as RRect).outerRect)
        .toList();
    expect(rects.length, 3);
    for (final r in rects) {
      expect(r.height, isNonNegative);
      expect(r.top, greaterThanOrEqualTo(0));
      expect(r.bottom, lessThanOrEqualTo(182));
    }
    expect(rects[2].height, greaterThan(0));
    semantics.dispose();
  });
  testWidgets('P14 signed Canvas rects never have negative height', (t) async {
    await t.pumpWidget(host(const KinetixChart([
      KinetixChartPoint(label: 'Positive', value: 10),
      KinetixChartPoint(label: 'Negative', value: -3)
    ])));
    final p = t
        .widget<CustomPaint>(find.descendant(
            of: find.byType(KinetixChart), matching: find.byType(CustomPaint)))
        .painter!;
    final c = TestRecordingCanvas();
    p.paint(c, const Size(300, 200));
    final rects = c.invocations
        .where((x) => x.invocation.memberName == #drawRRect)
        .map((x) => (x.invocation.positionalArguments.first as RRect).outerRect)
        .toList();
    expect(rects.length, 2);
    expect(rects[1].height, greaterThan(0),
        reason: 'P14 signed negative bar must paint bounded positive extent');
    expect(rects[1].bottom, lessThanOrEqualTo(182));
  });
}
