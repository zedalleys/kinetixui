import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

const boundaryKey = ValueKey('p8-native-ring');
Widget host(double value,
        {double size = 96,
        double stroke = 8,
        TextDirection direction = TextDirection.ltr,
        bool reduced = false,
        Brightness brightness = Brightness.light,
        double scale = 1,
        bool show = false,
        String context = 'Synthetic processing',
        String unavailable = 'Unavailable'}) =>
    MaterialApp(
        theme: ThemeData(
            brightness: brightness,
            scaffoldBackgroundColor: (brightness == Brightness.dark
                    ? KinetixColors.dark
                    : KinetixColors.light)
                .background),
        home: Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(
                    disableAnimations: reduced,
                    textScaler: TextScaler.linear(scale)),
                child: KinetixTheme(
                    brightness: brightness,
                    child: Scaffold(
                        body: Center(
                            child: RepaintBoundary(
                                key: boundaryKey,
                                child: KinetixCircularProgress(
                                    value: value,
                                    size: size,
                                    strokeWidth: stroke,
                                    showValue: show,
                                    semanticLabel: context,
                                    unavailableLabel: unavailable))))))));
Finder ring() => find.byType(KinetixCircularProgress);
dynamic painter(WidgetTester t) => t
    .widget<CustomPaint>(
        find.descendant(of: ring(), matching: find.byType(CustomPaint)))
    .painter;
Future<int> pixelAt(WidgetTester t, double angle) async {
  final b = t.renderObject<RenderRepaintBoundary>(find.byKey(boundaryKey));
  final image = await b.toImage(pixelRatio: 1);
  final data = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
  final x = (48 + 44 * math.cos(angle)).round(),
      y = (48 + 44 * math.sin(angle)).round();
  final i = (y * image.width + x) * 4;
  final color = Color.fromARGB(data!.getUint8(i + 3), data.getUint8(i),
          data.getUint8(i + 1), data.getUint8(i + 2))
      .toARGB32();
  image.dispose();
  return color;
}

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  final observations = <Map<String, dynamic>>[];
  testWidgets('finite exact semantic values and supplied bounds', (t) async {
    final handle = t.ensureSemantics();
    try {
      for (final e in <double, String>{
        -20: '0%',
        0: '0%',
        25: '25%',
        42.5: '42.5%',
        100: '100%',
        120: '100%'
      }.entries) {
        await t.pumpWidget(host(e.key));
        await t.pump();
        expect(
            t.getSemantics(ring()),
            matchesSemantics(
                label: 'Synthetic processing',
                value: e.value,
                textDirection: TextDirection.ltr),
            reason: 'P8-native-circular-semantic-value');
      }
    } finally {
      handle.dispose();
    }
  });
  testWidgets('invalid inputs stay unavailable and zero arc', (t) async {
    final handle = t.ensureSemantics();
    try {
      for (final v in [double.nan, double.infinity, double.negativeInfinity]) {
        await t.pumpWidget(host(v));
        await t.pump();
        expect(painter(t).fraction, 0,
            reason: 'P8-native-circular-invalid-not-complete');
        expect(find.text('Unavailable'), findsOneWidget);
        expect(
            t.getSemantics(ring()),
            matchesSemantics(
                label: 'Synthetic processing',
                value: 'Unavailable',
                textDirection: TextDirection.ltr));
      }
    } finally {
      handle.dispose();
    }
  });
  testWidgets(
      'actual rendered pixels agree with clockwise arc in both themes and RTL',
      (t) async {
    for (final dir in TextDirection.values) {
      for (final brightness in Brightness.values) {
        for (final value in [0.0, 25.0, 50.0, 75.0, 100.0]) {
          await t
              .pumpWidget(host(value, direction: dir, brightness: brightness));
          await t.pumpAndSettle();
          final colors = KinetixTheme.of(t.element(ring()));
          for (var q = 0; q < 4; q++) {
            final angle = -math.pi / 2 + math.pi / 4 + q * math.pi / 2;
            final expected =
                (value / 100 > (q + .5) / 4 ? colors.action : colors.muted)
                    .toARGB32();
            expect(await pixelAt(t, angle), expected,
                reason: 'P8-native-circular-rendered-arc-$value-$q');
          }
          expect(t.takeException(), isNull);
        }
      }
    }
  });
  testWidgets(
      'rapid forward reverse and repeated updates converge on supplied state',
      (t) async {
    final handle = t.ensureSemantics();
    try {
      for (final value in [
        0.0,
        90.0,
        10.0,
        75.0,
        25.0,
        25.0,
        100.0,
        0.0,
        42.5
      ]) {
        final watch = Stopwatch()..start();
        await t.pumpWidget(host(value));
        await t.pump(const Duration(milliseconds: 16));
        watch.stop();
        expect(painter(t).fraction, closeTo(value / 100, .000001));
        expect(t.getSemantics(ring()).value, '$value%'.replaceAll('.0%', '%'),
            reason: 'P8-native-circular-final-state');
        expect(t.binding.transientCallbackCount, 0,
            reason: 'P8-native-circular-static-no-owned-animation');
        observations.add({
          'value': value,
          'pumpAndFrameMicroseconds': watch.elapsedMicroseconds,
          'fraction': painter(t).fraction
        });
      }
    } finally {
      handle.dispose();
    }
  });
  testWidgets(
      'reduced preference and direction changes preserve exact fraction',
      (t) async {
    for (final reduced in [false, true, false]) {
      for (final dir in TextDirection.values) {
        await t.pumpWidget(host(37.5, reduced: reduced, direction: dir));
        await t.pump();
        expect(painter(t).fraction, .375);
        expect(t.binding.transientCallbackCount, 0);
        expect(t.takeException(), isNull);
      }
    }
  });
  testWidgets('stroke changes repaint actual native pixels', (t) async {
    await t.pumpWidget(host(25, stroke: 2));
    await t.pumpAndSettle();
    final dynamic old = painter(t);
    final b = t.renderObject<RenderRepaintBoundary>(find.byKey(boundaryKey));
    final first = await b.toImage(pixelRatio: 1);
    final a = await first.toByteData();
    first.dispose();
    await t.pumpWidget(host(25, stroke: 12));
    await t.pumpAndSettle();
    expect(painter(t).shouldRepaint(old), isTrue,
        reason: 'P8-native-circular-stroke-repaint');
    final second = await b.toImage(pixelRatio: 1);
    final z = await second.toByteData();
    second.dispose();
    expect(a!.buffer.asUint8List(), isNot(equals(z!.buffer.asUint8List())),
        reason: 'P8-native-circular-stroke-pixels');
  });
  testWidgets(
      'large localized context and unavailable presentation survive RTL',
      (t) async {
    final handle = t.ensureSemantics();
    try {
      for (final value in [42.5, double.nan]) {
        await t.pumpWidget(host(value,
            direction: TextDirection.rtl,
            scale: 2,
            show: true,
            brightness: Brightness.dark,
            context: 'تقدم المعالجة',
            unavailable: 'القيمة غير متاحة'));
        await t.pumpAndSettle();
        expect(
            t.getSemantics(ring()),
            matchesSemantics(
                label: 'تقدم المعالجة',
                value: value.isFinite ? '42.5%' : 'القيمة غير متاحة',
                textDirection: TextDirection.rtl));
        expect(t.takeException(), isNull,
            reason: 'P8-native-circular-large-text-layout');
      }
    } finally {
      handle.dispose();
    }
  });
  testWidgets('repeated mount and unmount leaves no callbacks or stale context',
      (t) async {
    for (var i = 0; i < 20; i++) {
      await t.pumpWidget(host(i.toDouble(), context: 'Synthetic $i'));
      await t.pump();
      await t.pumpWidget(const SizedBox.shrink());
      await t.pump(const Duration(milliseconds: 16));
      expect(find.byType(KinetixCircularProgress), findsNothing);
      expect(t.binding.transientCallbackCount, 0,
          reason: 'P8-native-circular-lifecycle-cleanup');
      expect(t.takeException(), isNull);
    }
  });
  testWidgets('read-only semantics has no tap or tick live-region authority',
      (t) async {
    await t.pumpWidget(host(50));
    await t.pump();
    final s = t.widget<Semantics>(find.descendant(
        of: ring(),
        matching: find.byWidgetPredicate((w) =>
            w is Semantics && w.properties.label == 'Synthetic processing')));
    expect(s.properties.onTap, isNull);
    expect(s.properties.liveRegion, isNot(true));
    expect(find.descendant(of: ring(), matching: find.byType(GestureDetector)),
        findsNothing);
  });
  testWidgets('native screenshots and diagnostic frame observations',
      (t) async {
    await binding.convertFlutterSurfaceToImage();
    for (final e in [
      ('light', Brightness.light, TextDirection.ltr, 1.0),
      ('dark-rtl-large', Brightness.dark, TextDirection.rtl, 2.0)
    ]) {
      await t.pumpWidget(host(42.5,
          brightness: e.$2, direction: e.$3, scale: e.$4, show: true));
      await t.pumpAndSettle();
      expect(Theme.of(t.element(ring())).scaffoldBackgroundColor,
          KinetixTheme.of(t.element(ring())).background,
          reason: 'P8-native-fixture-canonical-surface');
      await binding.takeScreenshot('p8-circular-${e.$1}');
    }
    binding.reportData ??= <String, dynamic>{};
    binding.reportData!['observations'] = observations;
    binding.reportData!['productionSource'] =
        'effa873502878d201cfba0311cfc70b1a216b520';
    binding.reportData!['scope'] =
        'Actual Android emulator rendered pixels/geometry and Flutter semantics; not AT speech or physical device';
  });
}
