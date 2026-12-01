import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(KinetixToast? toast, VoidCallback callback, {bool reduced = false, Duration duration = const Duration(milliseconds: 400), TextDirection direction = TextDirection.ltr, Brightness brightness = Brightness.light}) => MaterialApp(theme: ThemeData(brightness: brightness), home: MediaQuery(data: MediaQueryData(disableAnimations: reduced, textScaler: const TextScaler.linear(2)), child: Directionality(textDirection: direction, child: KinetixTheme(child: Scaffold(body: Stack(children: [KinetixToaster(toast: toast, onDismiss: callback, duration: duration)]))))));

void main() {
  testWidgets('rapid identical presentations retarget without stale expiry or animation destination', (tester) async {
    final callbacks = <int>[];
    final observations = <Map<String, Object>>[];
    for (var i = 0; i < 12; i++) {
      final toast = KinetixToast('Synthetic repeated feedback');
      await tester.pumpWidget(host(toast, () => callbacks.add(i)));
      final fade = find.descendant(of: find.byType(KinetixToaster), matching: find.byType(FadeTransition));
      for (var frame = 0; frame < 4; frame++) {
        await tester.pump(const Duration(milliseconds: 16));
        final opacity = tester.widget<FadeTransition>(fade).opacity.value;
        observations.add({'presentation': i, 'frame': frame, 'opacity': opacity});
        expect(opacity, inInclusiveRange(0.7, 1.0));
        expect(callbacks, isEmpty, reason: 'stale presentation must not expire a replacement');
      }
    }
    await tester.pump(const Duration(milliseconds: 280));
    expect(callbacks, isEmpty);
    await tester.pump(const Duration(milliseconds: 56));
    expect(callbacks, [11]);
    await tester.pump(const Duration(milliseconds: 500));
    expect(callbacks, [11]);
    debugPrint('P10_TOAST_SAMPLES $observations');
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('live reduced motion during rapid replacements converges without replay after reenable', (tester) async {
    var callbacks = 0;
    final toast = KinetixToast('Synthetic RTL معلومات');
    void callback() => callbacks++;
    final fade = find.descendant(of: find.byType(KinetixToaster), matching: find.byType(FadeTransition));
    await tester.pumpWidget(host(toast, callback, direction: TextDirection.rtl));
    await tester.pump(const Duration(milliseconds: 20));
    expect(tester.widget<FadeTransition>(fade).opacity.value, allOf(greaterThan(0.7), lessThan(1.0)));
    await tester.pumpWidget(host(toast, callback, reduced: true, direction: TextDirection.rtl, brightness: Brightness.dark));
    expect(tester.widget<FadeTransition>(fade).opacity.value, 1.0);
    await tester.pumpWidget(host(toast, callback, direction: TextDirection.rtl));
    await tester.pump(const Duration(milliseconds: 20));
    expect(tester.widget<FadeTransition>(fade).opacity.value, 1.0, reason: 'same presentation must not replay after reenable');
    await tester.pumpWidget(host(null, callback));
    await tester.pump(const Duration(seconds: 1));
    expect(callbacks, 0);
    expect(tester.takeException(), isNull);
  });

  testWidgets('duration replacement and unmount cancel pending callbacks with current callback authority', (tester) async {
    final outcomes = <String>[];
    final toast = KinetixToast('Synthetic timer authority');
    await tester.pumpWidget(host(toast, () => outcomes.add('old'), duration: const Duration(milliseconds: 300)));
    await tester.pump(const Duration(milliseconds: 150));
    await tester.pumpWidget(host(toast, () => outcomes.add('current'), duration: const Duration(milliseconds: 500)));
    await tester.pump(const Duration(milliseconds: 300));
    expect(outcomes, isEmpty);
    await tester.pump(const Duration(milliseconds: 200));
    expect(outcomes, ['current']);
    await tester.pumpWidget(host(KinetixToast('Another'), () => outcomes.add('disposed')));
    await tester.pump(const Duration(milliseconds: 25));
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 1));
    expect(outcomes, ['current']);
    expect(tester.takeException(), isNull);
  });
}
