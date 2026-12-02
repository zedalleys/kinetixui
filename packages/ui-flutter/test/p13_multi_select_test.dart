import 'dart:ui' show Tristate;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

const a = KinetixMultiSelectOption('a', 'Same label');
const b = KinetixMultiSelectOption('b', 'Same label');
Widget host(List<KinetixMultiSelectOption> options, Set<String> selected,
        ValueChanged<Set<String>> changed,
        {bool rtl = false, double scale = 1}) =>
    MaterialApp(
        home: KinetixTheme(
            child: Builder(
                builder: (context) => MediaQuery(
                    data: MediaQuery.of(context)
                        .copyWith(textScaler: TextScaler.linear(scale)),
                    child: Directionality(
                        textDirection:
                            rtl ? TextDirection.rtl : TextDirection.ltr,
                        child: Scaffold(
                            body: KinetixMultiSelect(
                                options: options,
                                selected: selected,
                                onSelectedChange: changed)))))));
Future<void> open(WidgetTester t) async {
  await t.tap(find.byType(KinetixMultiSelect));
  await t.pumpAndSettle();
}

void main() {
  testWidgets(
      'supplied selection has distinct accessible selected option, no check glyph',
      (t) async {
    final semantics = t.ensureSemantics();
    await t.pumpWidget(host([a, b], {'a'}, (_) {}));
    await open(t);
    expect(find.byKey(const ValueKey('a')), findsOneWidget);
    final n =
        t.getSemantics(find.byKey(const ValueKey('a'))).getSemanticsData();
    expect(n.flagsCollection.isSelected, Tristate.isTrue);
    expect(n.flagsCollection.isButton, isTrue);
    expect(n.label, 'Same label');
    semantics.dispose();
  });
  testWidgets(
      'keyboard emits exact ID intent; rejected parent remains authoritative',
      (t) async {
    Set<String>? intent;
    await t.pumpWidget(host([a, b], {}, (v) => intent = v));
    await open(t);
    final context = t.element(find
        .descendant(
            of: find.byKey(const ValueKey('b')), matching: find.byType(Text))
        .last);
    Focus.of(context).requestFocus();
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pumpAndSettle();
    expect(intent, {'b'});
    expect(
        t
            .getSemantics(find.byKey(const ValueKey('b')))
            .getSemanticsData()
            .flagsCollection
            .isSelected,
        Tristate.isFalse);
  });
  testWidgets('duplicate labels preserve focused option during parent reorder',
      (t) async {
    Set<String>? intent;
    await t.pumpWidget(host([a, b], {}, (v) => intent = v));
    await open(t);
    final e = t.element(find
        .descendant(
            of: find.widgetWithText(TextButton, 'Same label').first,
            matching: find.byType(Text))
        .last);
    Focus.of(e).requestFocus();
    await t.pump();
    final f = FocusManager.instance.primaryFocus;
    await t.pumpWidget(host([b, a], {}, (v) => intent = v));
    await t.pumpAndSettle();
    expect(FocusManager.instance.primaryFocus, same(f));
    await t.sendKeyEvent(LogicalKeyboardKey.space);
    await t.pumpAndSettle();
    expect(intent, {'a'});
  });
  testWidgets('long mixed-direction labels remain untruncated at large text',
      (t) async {
    t.view.physicalSize = const Size(320, 640);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    final label = "معرّف ABC-123 ${List.filled(12, 'long value').join(' ')}";
    await t.pumpWidget(host(
        [KinetixMultiSelectOption('long', label)], {}, (_) {},
        rtl: true, scale: 2));
    await open(t);
    expect(find.text(label), findsOneWidget);
    final rect = t.getRect(find.text(label));
    expect(rect.left, greaterThanOrEqualTo(0),
        reason: 'label stays within viewport');
    expect(rect.right, lessThanOrEqualTo(320),
        reason: 'label stays within viewport');
    expect(t.takeException(), isNull);
  });
}
