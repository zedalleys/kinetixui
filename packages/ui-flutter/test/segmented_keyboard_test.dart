import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget shell(Widget child) => MaterialApp(
    home: Scaffold(
        body: KinetixTheme(
            child: Center(child: SizedBox(width: 280, child: child)))));

void main() {
  testWidgets(
      'segmented keyboard activation and focus survive controlled updates',
      (tester) async {
    final selection = ValueNotifier(0);
    await tester.pumpWidget(shell(ValueListenableBuilder<int>(
        valueListenable: selection,
        builder: (context, v, child) => KinetixSegmentedControl(children: [
              KinetixSegmentedControlItem('One',
                  selected: v == 0, onTap: () => selection.value = 0),
              KinetixSegmentedControlItem('Two',
                  selected: v == 1, onTap: () => selection.value = 1),
              const KinetixSegmentedControlItem('Disabled',
                  selected: false, onTap: null)
            ]))));
    final node = Focus.of(tester.element(find.text('Two')));
    node.requestFocus();
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.space);
    await tester.pumpAndSettle();
    expect(selection.value, 1,
        reason: 'A button must activate from the keyboard');
    expect(node.hasFocus, isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowLeft);
    await tester.pumpAndSettle();
    expect(Focus.of(tester.element(find.text('One'))).hasFocus, isTrue);
    expect(selection.value, 1,
        reason:
            'Directional focus does not silently change caller-owned selection');
    node.requestFocus();
    await tester.pump();
    selection.value = 0;
    await tester.pumpAndSettle();
    expect(node.hasFocus, isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(selection.value, 1);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.pump();
    expect(Focus.of(tester.element(find.text('Disabled'))).hasFocus, isFalse);
    await tester.pumpWidget(const SizedBox());
    selection.dispose();
    expect(tester.takeException(), isNull);
  });
  testWidgets(
      'segmented disabled keyboard action and visible focus ring preserve layout',
      (tester) async {
    final strategy = FocusManager.instance.highlightStrategy;
    FocusManager.instance.highlightStrategy =
        FocusHighlightStrategy.alwaysTraditional;
    try {
      await tester.pumpWidget(shell(KinetixSegmentedControl(children: [
        KinetixSegmentedControlItem('Enabled', selected: true, onTap: () {}),
        const KinetixSegmentedControlItem('Disabled',
            selected: false, onTap: null)
      ])));
      final size = tester.getSize(find.byType(KinetixSegmentedControl));
      final focus = Focus.of(tester.element(find.text('Enabled')));
      focus.requestFocus();
      await tester.pumpAndSettle();
      final painted = find.descendant(
          of: find.byType(KinetixSegmentedControlItem).first,
          matching: find.byWidgetPredicate(
              (w) => w is Container && w.foregroundDecoration != null));
      expect(painted, findsOneWidget,
          reason: 'Keyboard focus needs a visible token ring');
      expect(tester.getSize(find.byType(KinetixSegmentedControl)), size);
      final disabled = Focus.of(tester.element(find.text('Disabled')));
      expect(disabled.canRequestFocus, isFalse);
      await tester.pumpWidget(const SizedBox());
      expect(tester.takeException(), isNull);
    } finally {
      FocusManager.instance.highlightStrategy = strategy;
    }
  });

  testWidgets(
      'segmented keyboard focus is exposed on the named semantic control',
      (tester) async {
    final handle = tester.ensureSemantics();
    try {
      await tester.pumpWidget(shell(KinetixSegmentedControl(children: [
        KinetixSegmentedControlItem('One', selected: true, onTap: () {}),
        KinetixSegmentedControlItem('Two', selected: false, onTap: () {})
      ])));
      Focus.of(tester.element(find.text('Two'))).requestFocus();
      await tester.pumpAndSettle();
      final data = tester.getSemantics(find.text('Two')).getSemanticsData();
      expect(data.label, 'Two');
      expect(data.flagsCollection.isFocused.toBoolOrNull(), isTrue,
          reason:
              'Focus must belong to the labeled actionable node, not an anonymous wrapper');
    } finally {
      handle.dispose();
    }
  });
}
