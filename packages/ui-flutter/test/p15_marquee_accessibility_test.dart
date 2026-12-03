import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  testWidgets('P15 decorative marquee copy never invokes hidden pointer action',
      (t) async {
    final sem = t.ensureSemantics();
    var calls = 0;
    await t.pumpWidget(MaterialApp(
        home: Scaffold(
            body: Center(
                child: SizedBox(
      width: 400,
      height: 80,
      child: KinetixMarquee(
          child: SizedBox(
              width: 120,
              height: 48,
              child: TextButton(
                  onPressed: () => calls++,
                  child: const Text('Synthetic link')))),
    )))));
    await t.pump();
    expect(find.text('Synthetic link'), findsNWidgets(2));
    expect(find.bySemanticsLabel('Synthetic link'), findsOneWidget);
    await t.tap(find.text('Synthetic link').last, warnIfMissed: false);
    await t.pump();
    expect(calls, 0,
        reason: 'P15 decorative copy must not invoke an AX-hidden action');
    await t.pumpWidget(const SizedBox());
    sem.dispose();
  });
  testWidgets('P15 keyboard skips AX-hidden marquee duplicate', (t) async {
    final before = FocusNode(), after = FocusNode();
    await t.pumpWidget(MaterialApp(
        home: Scaffold(
            body: Column(children: [
      TextButton(
          focusNode: before, onPressed: () {}, child: const Text('Before')),
      SizedBox(
          width: 400,
          height: 80,
          child: KinetixMarquee(
              child: SizedBox(
                  width: 120,
                  height: 48,
                  child: TextButton(
                      onPressed: () {}, child: const Text('Synthetic link'))))),
      TextButton(
          focusNode: after, onPressed: () {}, child: const Text('After')),
    ]))));
    await t.pump();
    before.requestFocus();
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    expect(after.hasFocus, isFalse);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    expect(after.hasFocus, isTrue,
        reason: 'P15 Tab must skip decorative AX-hidden clone');
    await t.pumpWidget(const SizedBox());
    before.dispose();
    after.dispose();
  });
  testWidgets('P15 static fallback preserves primary input state and focus',
      (t) async {
    var reduce = false;
    late StateSetter update;
    await t.pumpWidget(
        MaterialApp(home: Scaffold(body: StatefulBuilder(builder: (c, s) {
      update = s;
      return MediaQuery(
          data: MediaQueryData(disableAnimations: reduce),
          child: Center(
              child: SizedBox(
            width: 400,
            height: 80,
            child: KinetixMarquee(
                child: SizedBox(
                    width: 160,
                    height: 60,
                    child: const TextField(
                        decoration:
                            InputDecoration(labelText: 'Synthetic input')))),
          )));
    }))));
    await t.pump();
    await t.enterText(find.byType(TextField).first, 'Primary retained');
    await t.pump();
    final old = FocusManager.instance.primaryFocus;
    update(() => reduce = true);
    await t.pump();
    debugPrint(
        'P15_MARQUEE fallback focusSame=${identical(old, FocusManager.instance.primaryFocus)} text=${find.text('Primary retained').evaluate().length}');
    expect(find.text('Primary retained'), findsOneWidget,
        reason: 'P15 primary input state must survive static fallback');
    expect(identical(old, FocusManager.instance.primaryFocus), isTrue,
        reason: 'P15 focused primary survives fallback');
    await t.pumpWidget(const SizedBox());
    expect(t.takeException(), isNull);
  });
  testWidgets(
      'P15 user Stop Start respects parent rejection and preference changes',
      (t) async {
    var automatic = true, accept = false, reduce = false;
    var intents = 0;
    late StateSetter update;
    final control = FocusNode(), other = FocusNode();
    await t.pumpWidget(
        MaterialApp(home: Scaffold(body: StatefulBuilder(builder: (c, set) {
      update = set;
      return MediaQuery(
          data: MediaQueryData(disableAnimations: reduce),
          child: Column(children: [
            TextButton(
                focusNode: control,
                onPressed: () {
                  intents++;
                  if (accept) set(() => automatic = !automatic);
                },
                child: Text(automatic
                    ? 'Stop automatic scrolling'
                    : 'Start automatic scrolling')),
            SizedBox(
                width: 300,
                height: 80,
                child: KinetixMarquee(
                    autoScroll: automatic,
                    duration: const Duration(seconds: 4),
                    child: const SizedBox(
                        width: 100,
                        height: 40,
                        child: Text('Synthetic content')))),
            TextButton(
                focusNode: other,
                onPressed: () {},
                child: const Text('Other content'))
          ]));
    }))));
    await t.pump();
    control.requestFocus();
    await t.pump();
    double dx() => t
        .widget<Transform>(find
            .descendant(
                of: find.byType(KinetixMarquee),
                matching: find.byType(Transform))
            .first)
        .transform
        .getTranslation()
        .x;
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(intents, 1);
    expect(find.text('Stop automatic scrolling'), findsOneWidget);
    final prior = dx();
    await t.pump(const Duration(milliseconds: 100));
    expect(dx(), isNot(prior),
        reason:
            'P15 rejected Stop cannot falsely stop accepted automatic state');
    update(() => accept = true);
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.space);
    await t.pump();
    expect(find.byType(SingleChildScrollView), findsOneWidget,
        reason:
            'P15 accepted Stop must present static inspection before settling');
    await t.pumpAndSettle();
    expect(intents, 2);
    expect(find.text('Start automatic scrolling'), findsOneWidget);
    expect(find.byType(SingleChildScrollView), findsOneWidget);
    expect(find.text('Synthetic content'), findsOneWidget);
    expect(control.hasFocus, isTrue);
    final origin = t.getTopLeft(find.text('Synthetic content'));
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    expect(other.hasFocus, isTrue,
        reason: 'P15 accepted Stop lets the user leave its control');
    update(() => reduce = true);
    await t.pump();
    update(() => reduce = false);
    await t.pump();
    expect(find.byType(SingleChildScrollView), findsOneWidget,
        reason: 'P15 caller Stop must survive preference restoration');
    await t.pump(const Duration(seconds: 2));
    expect(t.getTopLeft(find.text('Synthetic content')), origin,
        reason: 'P15 explicit Stop survives live reduced preference roundtrip');
    expect(find.byType(SingleChildScrollView), findsOneWidget);
    expect(t.binding.hasScheduledFrame, isFalse);
    expect(other.hasFocus, isTrue);
    await t.sendKeyDownEvent(LogicalKeyboardKey.shiftLeft);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.sendKeyUpEvent(LogicalKeyboardKey.shiftLeft);
    await t.pump();
    expect(control.hasFocus, isTrue);
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(find.text('Stop automatic scrolling'), findsOneWidget);
    expect(find.byType(SingleChildScrollView), findsNothing);
    await t.pump(const Duration(milliseconds: 100));
    expect(dx().abs(), greaterThan(0));
    expect(control.hasFocus, isTrue);
    await t.pumpWidget(const SizedBox());
    control.dispose();
    other.dispose();
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull);
  });
  testWidgets('P15 stopped RTL full content manually reachable at 2x text',
      (t) async {
    var calls = 0;
    final items = Row(mainAxisSize: MainAxisSize.min, children: [
      for (final name in ['First', 'Middle', 'Last'])
        SizedBox(
            width: 150,
            child: TextButton(onPressed: () => calls++, child: Text(name)))
    ]);
    final ticker = KinetixMarquee(autoScroll: false, child: items);
    final body = Directionality(
        textDirection: TextDirection.rtl,
        child: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(2)),
            child: Center(
                child: SizedBox(width: 240, height: 100, child: ticker))));
    await t.pumpWidget(
        MaterialApp(theme: ThemeData.dark(), home: Scaffold(body: body)));
    await t.pumpAndSettle();
    final scroll = find.byType(SingleChildScrollView);
    expect(scroll, findsOneWidget);
    expect(find.text('Last'), findsOneWidget);
    final position = t.state<ScrollableState>(find.byType(Scrollable)).position;
    expect(position.maxScrollExtent, greaterThan(0));
    await t.drag(scroll, const Offset(350, 0));
    await t.pumpAndSettle();
    final viewport = t.getRect(scroll), last = t.getRect(find.text('Last'));
    expect(last.left, greaterThanOrEqualTo(viewport.left - 1));
    expect(last.right, lessThanOrEqualTo(viewport.right + 1));
    await t.tap(find.text('Last'));
    await t.pumpAndSettle();
    expect(calls, 1);
    final stable = t.getTopLeft(find.text('Last'));
    await t.pump(const Duration(seconds: 2));
    expect(t.getTopLeft(find.text('Last')), stable);
    await t.pumpWidget(const SizedBox());
    expect(t.takeException(), isNull);
  });
}
