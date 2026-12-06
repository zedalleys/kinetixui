import 'dart:ui' show Tristate;
import 'package:flutter/widgets.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  testWidgets(
      'selected and unselected semantic states follow tap and parent updates without duplicate labels',
      (tester) async {
    final handle = tester.ensureSemantics();
    final selected = ValueNotifier(0);
    try {
      await tester.pumpWidget(ValueListenableBuilder<int>(
          valueListenable: selected,
          builder: (context, value, child) => Directionality(
              textDirection: TextDirection.rtl,
              child: KinetixTheme(
                  child: Center(
                      child: SizedBox(
                          width: 360,
                          child: KinetixSegmentedControl(children: [
                            for (final (i, label)
                                in ['الأول', 'الثاني'].indexed)
                              KinetixSegmentedControlItem(label,
                                  selected: value == i,
                                  onTap: () => selected.value = i),
                          ])))))));
      SemanticsNode node(String text) => tester.getSemantics(find.text(text));
      expect(
          node('الأول')
              .getSemanticsData()
              .flagsCollection
              .isSelected
              .toBoolOrNull(),
          isTrue);
      expect(
          node('الثاني').getSemanticsData().flagsCollection.isSelected !=
              Tristate.none,
          isTrue);
      expect(
          node('الثاني')
              .getSemanticsData()
              .flagsCollection
              .isSelected
              .toBoolOrNull(),
          isFalse);
      expect(node('الأول').getSemanticsData().flagsCollection.isButton, isTrue);
      expect(find.bySemanticsLabel('الأول'), findsOneWidget);
      await tester.tap(find.text('الثاني'));
      await tester.pumpAndSettle();
      expect(
          node('الثاني')
              .getSemanticsData()
              .flagsCollection
              .isSelected
              .toBoolOrNull(),
          isTrue);
      expect(
          node('الأول')
              .getSemanticsData()
              .flagsCollection
              .isSelected
              .toBoolOrNull(),
          isFalse);
      selected.value = 0;
      await tester.pumpAndSettle();
      expect(
          node('الأول')
              .getSemanticsData()
              .flagsCollection
              .isSelected
              .toBoolOrNull(),
          isTrue);
      expect(tester.takeException(), isNull);
    } finally {
      handle.dispose();
      selected.dispose();
    }
  });
  testWidgets(
      'disabled item has no activation action and keeps selected semantics',
      (tester) async {
    final handle = tester.ensureSemantics();
    try {
      await tester.pumpWidget(const Directionality(
          textDirection: TextDirection.ltr,
          child: KinetixTheme(
              child: Center(
                  child: SizedBox(
                      width: 240,
                      child: KinetixSegmentedControl(children: [
                        KinetixSegmentedControlItem('Disabled selected',
                            selected: true, onTap: null)
                      ]))))));
      final node = tester.getSemantics(find.text('Disabled selected'));
      expect(node.getSemanticsData().flagsCollection.isSelected.toBoolOrNull(),
          isTrue);
      expect(node.getSemanticsData().flagsCollection.isEnabled != Tristate.none,
          isTrue);
      expect(node.getSemanticsData().flagsCollection.isEnabled.toBoolOrNull(),
          isFalse);
      expect(node.getSemanticsData().hasAction(SemanticsAction.tap), isFalse);
      expect(tester.takeException(), isNull);
    } finally {
      handle.dispose();
    }
  });
  testWidgets(
      'consumer focus survives selection and direction changes and disposal',
      (tester) async {
    final focus = FocusNode();
    final selected = ValueNotifier(0);
    final rtl = ValueNotifier(false);
    try {
      await tester.pumpWidget(ListenableBuilder(
          listenable: Listenable.merge([selected, rtl]),
          builder: (context, child) => Directionality(
              textDirection: rtl.value ? TextDirection.rtl : TextDirection.ltr,
              child: KinetixTheme(
                  child: Center(
                      child: SizedBox(
                          width: 320,
                          child: KinetixSegmentedControl(children: [
                            Focus(
                                focusNode: focus,
                                child: KinetixSegmentedControlItem('First',
                                    selected: selected.value == 0,
                                    onTap: () => selected.value = 0)),
                            KinetixSegmentedControlItem('Second',
                                selected: selected.value == 1,
                                onTap: () => selected.value = 1)
                          ])))))));
      focus.requestFocus();
      await tester.pump();
      expect(focus.hasFocus, isTrue);
      selected.value = 1;
      await tester.pump(const Duration(milliseconds: 50));
      expect(focus.hasFocus, isTrue);
      rtl.value = true;
      await tester.pumpAndSettle();
      expect(focus.hasFocus, isTrue);
      await tester.pumpWidget(const SizedBox());
      await tester.pump();
      expect(tester.takeException(), isNull);
    } finally {
      focus.dispose();
      selected.dispose();
      rtl.dispose();
    }
  });
}
