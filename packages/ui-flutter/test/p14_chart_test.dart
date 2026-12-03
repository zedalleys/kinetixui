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
  testWidgets('P14 finite extreme and allnegative geometry stays finite',
      (t) async {
    for (final values in [
      [double.maxFinite, -double.maxFinite],
      [0.0, 0.0],
      [-3.0, -1.0],
      [double.minPositive, -double.minPositive]
    ]) {
      await t.pumpWidget(host(KinetixChart([
        for (var i = 0; i < values.length; i++)
          KinetixChartPoint(label: 'Sample $i', value: values[i])
      ])));
      final p = t
          .widget<CustomPaint>(find.descendant(
              of: find.byType(KinetixChart),
              matching: find.byType(CustomPaint)))
          .painter!;
      final c = TestRecordingCanvas();
      p.paint(c, const Size(300, 200));
      final r = c.invocations
          .where((x) => x.invocation.memberName == #drawRRect)
          .map((x) =>
              (x.invocation.positionalArguments.first as RRect).outerRect)
          .toList();
      expect(r.length, values.length);
      for (final b in r) {
        expect([b.left, b.top, b.width, b.height].every((x) => x.isFinite),
            isTrue);
        expect(b.height, isNonNegative);
        expect(b.top, greaterThanOrEqualTo(0));
        expect(b.bottom, lessThanOrEqualTo(182));
      }
      expect(t.takeException(), isNull);
    }
  });
  testWidgets('P14 positive default Canvas geometry remains exact', (t) async {
    await t.pumpWidget(host(const KinetixChart([
      KinetixChartPoint(label: 'Ten', value: 10),
      KinetixChartPoint(label: 'Five', value: 5)
    ])));
    final p = t
        .widget<CustomPaint>(find.descendant(
            of: find.byType(KinetixChart), matching: find.byType(CustomPaint)))
        .painter!;
    final c = TestRecordingCanvas();
    p.paint(c, const Size(300, 200));
    final r = c.invocations
        .where((x) => x.invocation.memberName == #drawRRect)
        .map((x) => (x.invocation.positionalArguments.first as RRect).outerRect)
        .toList();
    expect(r, [
      const Rect.fromLTWH(30, 4, 90, 178),
      const Rect.fromLTWH(180, 93, 90, 89)
    ]);
  });
  testWidgets('P14 caller labels RTL dark textscale and sameList parent update',
      (t) async {
    final sem = t.ensureSemantics();
    final values = [const KinetixChartPoint(label: 'ملف A-1', value: 0)];
    Widget scene() => Directionality(
        textDirection: TextDirection.rtl,
        child: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(2)),
            child: KinetixTheme(
                brightness: Brightness.dark,
                child: Center(
                    child: SizedBox(
                        width: 280,
                        child: KinetixChart(values,
                            semanticLabel: 'مخطط',
                            emptyLabel: 'لا بيانات',
                            invalidLabel: 'قيم غير صالحة'))))));
    await t.pumpWidget(scene());
    expect(find.bySemanticsLabel(RegExp('ملف A-1: 0.0')), findsOneWidget);
    final before = t
        .widget<CustomPaint>(find.descendant(
            of: find.byType(KinetixChart), matching: find.byType(CustomPaint)))
        .painter!;
    values[0] = const KinetixChartPoint(label: 'ملف A-1', value: -3);
    await t.pumpWidget(scene());
    final after = t
        .widget<CustomPaint>(find.descendant(
            of: find.byType(KinetixChart), matching: find.byType(CustomPaint)))
        .painter!;
    expect(after.shouldRepaint(before), isTrue);
    expect(find.bySemanticsLabel(RegExp('ملف A-1: -3.0')), findsOneWidget);
    expect(t.takeException(), isNull);
    values.clear();
    await t.pumpWidget(scene());
    expect(find.text('لا بيانات'), findsOneWidget);
    expect(t.getSize(find.byType(KinetixChart)).height, 200);
    values.add(
        const KinetixChartPoint(label: 'غير معروف', value: double.infinity));
    await t.pumpWidget(scene());
    expect(find.text('قيم غير صالحة'), findsOneWidget);
    expect(t.takeException(), isNull);
    sem.dispose();
  });
}
