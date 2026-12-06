import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget shell(Widget child) => MaterialApp(home: Material(child: child));
void main() {
  for (final rtl in [false, true]) {
    testWidgets(
        'native continuous drag, parent update and value semantics rtl=$rtl',
        (tester) async {
      final handle = tester.ensureSemantics();
      final value = ValueNotifier(0.2);
      final samples = <double>[];
      try {
        await tester.pumpWidget(shell(Directionality(
            textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
            child: KinetixTheme(
                child: Center(
                    child: SizedBox(
                        width: 300,
                        child: ValueListenableBuilder<double>(
                            valueListenable: value,
                            builder: (context, v, child) => KinetixSlider(
                                value: v,
                                onChanged: (v) {
                                  samples.add(v);
                                  value.value = v;
                                }))))))));
        final rect = tester.getRect(find.byType(Slider));
        final start = Offset(
            rect.left + 24 + (rect.width - 48) * (rtl ? 0.8 : 0.2),
            rect.center.dy);
        final gesture = await tester.startGesture(start);
        for (var i = 1; i <= 8; i++) {
          await gesture.moveTo(start + Offset((rtl ? -1 : 1) * i * 15, 0));
          await tester.pump(const Duration(milliseconds: 16));
        }
        await gesture.up();
        await tester.pumpAndSettle();
        expect(samples.length, greaterThanOrEqualTo(5));
        expect(value.value, greaterThan(0.5));
        expect(samples.every((v) => v >= 0 && v <= 1), isTrue);
        expect(samples.last, greaterThan(samples.first));
        debugPrint('M616_SLIDER_VALUES ${jsonEncode({
              'rtl': rtl,
              'values': samples
            })}');
        value.value = 0.1;
        await tester.pumpAndSettle();
        expect(tester.widget<Slider>(find.byType(Slider)).value, 0.1);
        final nodes = <SemanticsNode>[];
        void collect(SemanticsNode node) {
          nodes.add(node);
          node.visitChildren((child) {
            collect(child);
            return true;
          });
        }

        collect(tester.binding.renderViews.single.owner!.semanticsOwner!
            .rootSemanticsNode!);
        final values = nodes
            .where((node) => node.getSemanticsData().value == '10%')
            .toList();
        expect(values, hasLength(1),
            reason: 'Native Slider value is a leaf, not its focus container');
        final node = values.single;
        expect(node.getSemanticsData().hasAction(SemanticsAction.increase),
            isTrue);
        await tester.pumpWidget(const SizedBox());
        await tester.pump();
        expect(tester.takeException(), isNull);
      } finally {
        handle.dispose();
        value.dispose();
      }
    });
  }
  testWidgets(
      'native keyboard activation updates numeric value and disabled slider cannot change',
      (tester) async {
    final value = ValueNotifier(0.5);
    await tester.pumpWidget(shell(KinetixTheme(
        child: Center(
            child: ValueListenableBuilder<double>(
                valueListenable: value,
                builder: (context, v, child) => KinetixSlider(
                    value: v, onChanged: (v) => value.value = v))))));
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowRight);
    await tester.pumpAndSettle();
    expect(value.value, greaterThan(0.5));
    await tester.pumpWidget(
        shell(KinetixTheme(child: KinetixSlider(value: 0.4, onChanged: null))));
    expect(tester.widget<Slider>(find.byType(Slider)).onChanged, isNull);
    await tester.pumpWidget(const SizedBox());
    value.dispose();
  });
}
