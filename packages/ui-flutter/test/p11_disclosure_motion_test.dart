import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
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
    expect(forward, greaterThan(0));
    expect(forward, lessThan(160));
    update(() => expanded = false);
    await t.pump();
    final interruption = measured();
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

  testWidgets('P11 disclosure rendered token curve samples in both directions',
      (t) async {
    var expanded = false;
    late StateSetter update;
    final samples = <Map<String, Object>>[];
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(KinetixCollapsible(
          expanded: expanded, child: const SizedBox(width: 200, height: 160)));
    }));
    for (final opening in [true, false]) {
      update(() => expanded = opening);
      await t.pump();
      var elapsed = 0;
      for (var step = 0; step < 13; step++) {
        final height = t.getSize(find.byType(KinetixCollapsible)).height;
        final progress = (elapsed / 200).clamp(0.0, 1.0);
        final curved = (opening ? KinetixEasing.enter : KinetixEasing.exit)
            .transform(progress);
        final expected = opening ? 160 * curved : 160 * (1 - curved);
        samples.add({
          'direction': opening ? 'enter' : 'exit',
          'elapsedMicros': elapsed * 1000,
          'renderedHeight': height,
          'expectedTokenHeight': expected
        });
        expect((height - expected).abs(), lessThan(.05),
            reason: 'P11-disclosure-rendered-token-curve');
        await t.pump(const Duration(milliseconds: 20));
        elapsed += 20;
      }
      await t.pumpAndSettle();
    }
    debugPrint('P11_MOTION ' +
        jsonEncode({
          'environment':
              'Headless evaluated Flutter render geometry; controlled frame clock, notnativeframetime',
          'tokenDurationMillis': KinetixDuration.fast.inMilliseconds,
          'samples': samples
        }));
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
}
