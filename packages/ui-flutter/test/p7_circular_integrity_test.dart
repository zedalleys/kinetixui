import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(double value,
        {double stroke = 4,
        TextDirection direction = TextDirection.ltr,
        bool reduced = false,
        Brightness brightness = Brightness.light,
        double scale = 1}) =>
    MaterialApp(
        home: Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(
                    disableAnimations: reduced,
                    textScaler: TextScaler.linear(scale)),
                child: KinetixTheme(
                    brightness: brightness,
                    child: Center(
                        child: KinetixCircularProgress(
                            value: value, strokeWidth: stroke))))));
Finder ring() => find.byType(KinetixCircularProgress);
dynamic painter(WidgetTester t) => t
    .widget<CustomPaint>(
        find.descendant(of: ring(), matching: find.byType(CustomPaint)))
    .painter;
void main() {
  testWidgets('known value has labelled exact semantic percentage', (t) async {
    final h = t.ensureSemantics();
    try {
      await t.pumpWidget(host(42.5));
      expect(
          t.getSemantics(ring()),
          matchesSemantics(
              label: 'Progress',
              value: '42.5%',
              textDirection: TextDirection.ltr),
          reason: 'P7-circular-known-semantics');
    } finally {
      h.dispose();
    }
  });
  testWidgets('nonfinite ring does not render false completion', (t) async {
    for (final v in [double.nan, double.infinity, double.negativeInfinity]) {
      await t.pumpWidget(host(v));
      expect(painter(t).fraction, 0, reason: 'P7-circular-invalid-fill');
      expect(find.text('Unavailable'), findsOneWidget,
          reason: 'P7-circular-invalid-visible');
    }
  });
  testWidgets('changed stroke width repaints the ring', (t) async {
    await t.pumpWidget(host(25, stroke: 2));
    final dynamic old = painter(t);
    await t.pumpWidget(host(25, stroke: 8));
    expect(painter(t).shouldRepaint(old), isTrue,
        reason: 'P7-circular-stroke-repaint');
  });
  testWidgets('finite bounds and fractional supply stay exact', (t) async {
    for (final e
        in <double, double>{-20: 0, 0: 0, 42.5: .425, 100: 1, 120: 1}.entries) {
      await t.pumpWidget(host(e.key));
      expect(painter(t).fraction, closeTo(e.value, .000001),
          reason: 'P7-circular-finite-fraction');
    }
  });
  testWidgets('static updates and reduced motion do not invent animation',
      (t) async {
    for (final reduced in [false, true, false]) {
      for (final v in [25.0, 75.0, 10.0, 10.0]) {
        await t.pumpWidget(host(v, reduced: reduced));
        expect(painter(t).fraction, v / 100);
        expect(t.binding.transientCallbackCount, 0,
            reason: 'P7-circular-static-motion');
      }
    }
  });
  testWidgets('RTL and theme changes preserve numeric meaning', (t) async {
    for (final dir in TextDirection.values) {
      for (final theme in Brightness.values) {
        await t.pumpWidget(host(37.5, direction: dir, brightness: theme));
        expect(painter(t).fraction, .375);
        expect(t.takeException(), isNull);
      }
    }
  });
  testWidgets('localized unavailable context survives large text', (t) async {
    final h = t.ensureSemantics();
    try {
      await t.pumpWidget(MaterialApp(
          home: MediaQuery(
              data: const MediaQueryData(textScaler: TextScaler.linear(2)),
              child: KinetixTheme(
                  child: const Center(
                      child: KinetixCircularProgress(
                          value: double.nan,
                          semanticLabel: 'تقدم الطلب',
                          unavailableLabel: 'القيمة غير متاحة'))))));
      expect(find.text('القيمة غير متاحة'), findsOneWidget);
      expect(
          t.getSemantics(ring()),
          matchesSemantics(
              label: 'تقدم الطلب',
              value: 'القيمة غير متاحة',
              textDirection: TextDirection.ltr));
      expect(t.takeException(), isNull);
    } finally {
      h.dispose();
    }
  });
}
