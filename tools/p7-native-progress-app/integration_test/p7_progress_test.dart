import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(double value,
        {TextDirection direction = TextDirection.ltr,
        bool reduced = false,
        Brightness brightness = Brightness.light}) =>
    MaterialApp(
        home: Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(disableAnimations: reduced),
                child: KinetixTheme(
                    brightness: brightness,
                    child: Scaffold(
                        body: Center(
                            child: SizedBox(
                                width: 200,
                                child: KinetixProgress(value: value))))))));
Finder progress() => find.byType(KinetixProgress);
Finder fill() =>
    find.descendant(of: progress(), matching: find.byType(ColoredBox)).last;
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('known progress exposes one labelled percentage node',
      (tester) async {
    final handle = tester.ensureSemantics();
    try {
      await tester.pumpWidget(host(25));
      final semantics = find.descendant(
          of: progress(),
          matching: find.byWidgetPredicate((w) =>
              w is Semantics &&
              w.properties.label == 'Progress' &&
              w.properties.value == '25%'));
      expect(semantics, findsOneWidget, reason: 'P6-progress-known-semantics');
      expect(tester.getSemantics(semantics),
          isSemantics(label: 'Progress', value: '25%'));
    } finally {
      handle.dispose();
    }
  });
  testWidgets('RTL fills from the logical leading edge', (tester) async {
    await tester.pumpWidget(host(25, direction: TextDirection.rtl));
    final track = tester.getRect(progress());
    final indicator = tester.getRect(fill());
    expect(indicator.width, closeTo(50, .01));
    expect(indicator.right, closeTo(track.right, .01),
        reason: 'P6-progress-rtl-leading-edge');
  });
  testWidgets('nonfinite progress cannot silently become complete',
      (tester) async {
    for (final value in [
      double.nan,
      double.infinity,
      double.negativeInfinity
    ]) {
      await tester.pumpWidget(host(value));
      final fraction = tester.widget<FractionallySizedBox>(find.descendant(
          of: progress(), matching: find.byType(FractionallySizedBox)));
      expect(fraction.widthFactor, 0,
          reason: 'P6-progress-invalid-not-complete');
      expect(find.text('Unavailable'), findsOneWidget);
      final nodes = find.descendant(
          of: progress(),
          matching: find.byWidgetPredicate(
              (w) => w is Semantics && w.properties.value == 'Unavailable'));
      expect(nodes, findsOneWidget);
    }
  });
  testWidgets(
      'finite bounds preserve clamping and fractional semantic precision',
      (tester) async {
    for (final entry in <double, String>{
      -20: '0%',
      120: '100%',
      42.5: '42.5%',
      0: '0%',
      100: '100%'
    }.entries) {
      await tester.pumpWidget(host(entry.key));
      expect(
          find.descendant(
              of: progress(),
              matching: find.byWidgetPredicate(
                  (w) => w is Semantics && w.properties.value == entry.value)),
          findsOneWidget);
    }
  });
  testWidgets(
      'forward reverse and repeated updates preserve exact supplied state',
      (tester) async {
    for (final value in [25.0, 75.0, 10.0, 10.0, 0.0, 100.0, 25.0]) {
      await tester.pumpWidget(host(value));
      expect(
          tester
              .widget<FractionallySizedBox>(find.descendant(
                  of: progress(), matching: find.byType(FractionallySizedBox)))
              .widthFactor,
          closeTo(value / 100, .0001));
      expect(tester.getSize(fill()).width, closeTo(200 * value / 100, .01));
    }
  });
  testWidgets(
      'direction and reduced-motion preference changes do not change value',
      (tester) async {
    for (final reduced in [false, true, false])
      for (final dir in TextDirection.values) {
        await tester.pumpWidget(host(75, direction: dir, reduced: reduced));
        expect(tester.getRect(fill()).width, closeTo(150, .01));
        final area = tester.getRect(progress()),
            indicator = tester.getRect(fill());
        expect(dir == TextDirection.rtl ? indicator.right : indicator.left,
            closeTo(dir == TextDirection.rtl ? area.right : area.left, .01));
        expect(tester.binding.transientCallbackCount, 0);
      }
  });
  testWidgets(
      'caller labels are localized and unavailable text wraps at200percent',
      (tester) async {
    await tester.pumpWidget(MaterialApp(
        home: Directionality(
            textDirection: TextDirection.rtl,
            child: MediaQuery(
                data: const MediaQueryData(textScaler: TextScaler.linear(2)),
                child: KinetixTheme(
                    brightness: Brightness.dark,
                    child: const Center(
                        child: SizedBox(
                            width: 200,
                            child: KinetixProgress(
                                value: double.nan,
                                semanticLabel: 'تقدم الطلب',
                                unavailableLabel: 'القيمة غير متاحة'))))))));
    expect(find.text('القيمة غير متاحة'), findsOneWidget);
    expect(
        find.descendant(
            of: progress(),
            matching: find.byWidgetPredicate((w) =>
                w is Semantics &&
                w.properties.label == 'تقدم الطلب' &&
                w.properties.value == 'القيمة غير متاحة')),
        findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('progress is read-only with no gesture or per-tick live region',
      (tester) async {
    await tester.pumpWidget(host(50));
    final semantics = tester.widget<Semantics>(find.descendant(
        of: progress(),
        matching: find.byWidgetPredicate(
            (w) => w is Semantics && w.properties.label == 'Progress')));
    expect(semantics.properties.liveRegion, isNot(true));
    expect(semantics.properties.onTap, isNull);
    expect(
        find.descendant(of: progress(), matching: find.byType(GestureDetector)),
        findsNothing);
  });
  testWidgets('actual native screenshot and stable zero full width',
      (tester) async {
    final handle = tester.ensureSemantics();
    try {
      for (final width in [0.0, 200.0]) {
        for (final value in [0.0, 100.0]) {
          await tester.pumpWidget(MaterialApp(
              home: KinetixTheme(
                  child: Center(
                      child: SizedBox(
                          width: width,
                          child: KinetixProgress(
                              value: value,
                              semanticLabel: 'Synthetic upload'))))));
          await tester.pumpAndSettle();
          expect(
              tester.getSize(fill()).width, closeTo(width * value / 100, .01),
              reason: 'P7-native-width-bounds');
          expect(tester.takeException(), isNull);
        }
      }
      await tester.pumpWidget(host(42.5,
          direction: TextDirection.rtl,
          reduced: true,
          brightness: Brightness.dark));
      await tester.pumpAndSettle();
      await binding.convertFlutterSurfaceToImage();
      await tester.pumpAndSettle();
      await binding.takeScreenshot('p7-progress-rtl-dark');
      binding.reportData ??= <String, dynamic>{};
      binding.reportData!['source'] =
          '2fd34e1e93a0b69317b4a396bcd66d3dea2db8ba';
      binding.reportData!['scope'] =
          'Actual Android emulator Flutter rendered tree and semantics, not AT speech';
    } finally {
      handle.dispose();
    }
  });
}
