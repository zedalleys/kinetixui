import 'dart:convert';
import 'dart:ui' show FrameTiming;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(Widget child,
        {bool reduce = false,
        double scale = 1,
        Brightness brightness = Brightness.light,
        TextDirection direction = TextDirection.ltr}) =>
    MaterialApp(
        theme: ThemeData(brightness: brightness),
        home: Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(
                    disableAnimations: reduce,
                    textScaler: TextScaler.linear(scale)),
                child: KinetixTheme(
                    brightness: brightness,
                    child: Scaffold(
                        body: Align(
                            alignment: Alignment.topLeft, child: child))))));
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  final engineFrames = <FrameTiming>[];
  void observer(List<FrameTiming> values) => engineFrames.addAll(values);
  binding.addTimingsCallback(observer);
  tearDownAll(() async {
    await Future<void>.delayed(const Duration(seconds: 2));
    binding.removeTimingsCallback(observer);
    binding.reportData ??= <String, dynamic>{};
    binding.reportData!['nativeMotionFrameDiagnostics'] = {
      'available': engineFrames.isNotEmpty,
      'count': engineFrames.length,
      'scope':
          'Whole debug Android motion suite, not per-widget/per-case attribution or universaldevice budget',
      'raw': engineFrames
          .map((f) => {
                'buildMicros': f.buildDuration.inMicroseconds,
                'rasterMicros': f.rasterDuration.inMicroseconds,
                'totalMicros': f.totalSpan.inMicroseconds
              })
          .toList()
    };
  });
  testWidgets('P11 disclosure interrupt retarget and live reduced preference',
      (t) async {
    var expanded = false;
    var reduce = false;
    var height = 160.0;
    late StateSetter update;
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(
          KinetixCollapsible(
              expanded: expanded,
              child: SizedBox(
                  width: 200,
                  height: height,
                  child: const Text('Supplied content'))),
          reduce: reduce);
    }));
    double measured() => t.getSize(find.byType(KinetixCollapsible)).height;
    expect(measured(), 0);
    update(() => expanded = true);
    await t.pump();
    await t.pump(const Duration(milliseconds: 50));
    final forward = measured();
    debugPrint('P11_NATIVE_GEOMETRY ${jsonEncode({
          'phase': 'forward',
          'height': forward
        })}');
    expect(forward, greaterThan(0));
    expect(forward, lessThan(160));
    update(() => expanded = false);
    await t.pump();
    final interruption = measured();
    debugPrint('P11_NATIVE_GEOMETRY ${jsonEncode({
          'phase': 'interrupt',
          'height': interruption
        })}');
    expect((interruption - forward).abs(), lessThan(1.0),
        reason: 'P11-disclosure-continuous-interruption');
    await t.pump(const Duration(milliseconds: 40));
    expect(measured(), lessThan(interruption));
    update(() {
      expanded = true;
      height = 240;
    });
    await t.pump();
    await t.pump(const Duration(milliseconds: 20));
    update(() => reduce = true);
    await t.pump();
    await t.pump(const Duration(milliseconds: 1));
    debugPrint('P11_NATIVE_GEOMETRY ${jsonEncode({
          'phase': 'reduced',
          'height': measured()
        })}');
    expect(measured(), 240, reason: 'P11-disclosure-live-reduce-converges');
    update(() => expanded = false);
    await t.pump();
    await t.pump(const Duration(milliseconds: 1));
    expect(measured(), 0);
    update(() => reduce = false);
    await t.pump();
    update(() => expanded = true);
    await t.pump();
    await t.pump(const Duration(milliseconds: 100));
    expect(measured(), greaterThan(0));
    expect(measured(), lessThan(240));
    await t.pumpAndSettle();
    expect(measured(), 240);
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull);
  });
  testWidgets(
      'P11 disclosure live preference re-enable never rebounds or remounts focus',
      (t) async {
    var reduce = false;
    var expanded = true;
    var height = 180.0;
    late StateSetter update;
    final focus = FocusNode();
    final text = TextEditingController(text: 'Supplied text');
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(
          KinetixCollapsible(
              expanded: expanded,
              child: SizedBox(
                  width: 250,
                  height: height,
                  child: TextField(focusNode: focus, controller: text))),
          reduce: reduce,
          direction: TextDirection.rtl);
    }));
    focus.requestFocus();
    await t.pump();
    height = 260;
    update(() {});
    await t.pump();
    await t.pump(const Duration(milliseconds: 40));
    update(() => reduce = true);
    await t.pump();
    await t.pump(const Duration(milliseconds: 1));
    expect(t.getSize(find.byType(KinetixCollapsible)).height, 260);
    expect(focus.hasFocus, isTrue);
    update(() => reduce = false);
    await t.pump();
    await t.pump(const Duration(milliseconds: 20));
    expect(t.getSize(find.byType(KinetixCollapsible)).height, 260,
        reason: 'P11-disclosure-reenable-no-obsolete-rebound');
    expect(focus.hasFocus, isTrue);
    expect(text.text, 'Supplied text');
    await t.pumpAndSettle();
    height = 300;
    update(() {});
    await t.pump();
    await t.pump(const Duration(milliseconds: 80));
    final mid = t.getSize(find.byType(KinetixCollapsible)).height;
    expect(mid, greaterThan(260));
    expect(mid, lessThan(300));
    await t.pumpAndSettle();
    expect(t.getSize(find.byType(KinetixCollapsible)).height, 300);
    await t.pumpWidget(const SizedBox());
    await t.pump();
    focus.dispose();
    text.dispose();
  });

  testWidgets(
      'P11 disclosure reenable after settled reduced mount animates next resize',
      (t) async {
    var reduce = true;
    var height = 120.0;
    late StateSetter update;
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(
          KinetixCollapsible(
              expanded: true, child: SizedBox(width: 200, height: height)),
          reduce: reduce);
    }));
    await t.pumpAndSettle();
    update(() => reduce = false);
    await t.pump();
    update(() => height = 240);
    await t.pump();
    await t.pump(const Duration(milliseconds: 80));
    final mid = t.getSize(find.byType(KinetixCollapsible)).height;
    expect(mid, greaterThan(120));
    expect(mid, lessThan(240),
        reason: 'P11-disclosure-settled-reenable-not-latched');
    await t.pumpAndSettle();
    expect(t.getSize(find.byType(KinetixCollapsible)).height, 240);
  });

  testWidgets(
      'P11 disclosure RTL dark large text exposes complete supplied content',
      (t) async {
    const label =
        'Supplied مرفق LATIN-000 long content remains available through natural measured height';
    final semantics = t.ensureSemantics();
    await t.pumpWidget(host(
        const KinetixCollapsible(
            expanded: true, child: SizedBox(width: 250, child: Text(label))),
        reduce: true,
        scale: 2,
        direction: TextDirection.rtl,
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.getSemantics(find.text(label)).label, label);
    expect(t.getSize(find.byType(KinetixCollapsible)).height,
        greaterThanOrEqualTo(t.getSize(find.text(label)).height));
    expect(t.takeException(), isNull);
    semantics.dispose();
  });

  testWidgets('P11 native disclosure RTL dark200 screenshot', (t) async {
    await t.pumpWidget(host(
        KinetixCollapsible(
            expanded: true,
            child: const SizedBox(
                width: 250,
                child: Text(
                    'Supplied مرفق long content remains available through natural measured height'))),
        direction: TextDirection.rtl,
        scale: 2,
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p11-disclosure-rtl-dark-200');
  });
}
