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
}
