import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget shell(Widget child) => MaterialApp(
    home: Scaffold(
        body: KinetixTheme(
            child: Center(child: SizedBox(width: 280, child: child)))));

const texts = [
  'First long English appointment supporting documents',
  'المستندات الداعمة للرعاية الصحية والمواعيد',
  'Last enterprise record Mixed مختلط'
];
void main() {
  for (final rtl in [false, true]) {
    testWidgets('parent-selected offscreen tab is revealed rtl=$rtl',
        (tester) async {
      final selection = ValueNotifier(0);
      await tester.pumpWidget(shell(Directionality(
          textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
          child: ValueListenableBuilder<int>(
              valueListenable: selection,
              builder: (context, v, child) => KinetixTabsList(children: [
                    for (final (i, text) in texts.indexed)
                      KinetixTabsTrigger(text,
                          selected: i == v, onTap: () => selection.value = i)
                  ])))));
      selection.value = 2;
      await tester.pumpAndSettle();
      final viewport = tester.getRect(find.byType(KinetixTabsList));
      final item = tester.getRect(find.text(texts.last));
      expect(
          item.intersect(viewport).width,
          greaterThanOrEqualTo((item.width < viewport.width - 8
                  ? item.width
                  : viewport.width - 8) -
              0.1),
          reason: 'Parent selection must not leave its active tab offscreen');
      await tester.pumpWidget(const SizedBox());
      selection.dispose();
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('tabs keyboard activation does not require pointer input',
      (tester) async {
    final selection = ValueNotifier(0);
    await tester.pumpWidget(shell(ValueListenableBuilder<int>(
        valueListenable: selection,
        builder: (context, v, child) => KinetixTabsList(children: [
              KinetixTabsTrigger('One',
                  selected: v == 0, onTap: () => selection.value = 0),
              KinetixTabsTrigger('Two',
                  selected: v == 1, onTap: () => selection.value = 1)
            ]))));
    final focus = Focus.of(tester.element(find.text('Two')));
    focus.requestFocus();
    await tester.pump();
    await tester.sendKeyEvent(LogicalKeyboardKey.enter);
    await tester.pumpAndSettle();
    expect(selection.value, 1);
    expect(focus.hasFocus, isTrue);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowLeft);
    await tester.pumpAndSettle();
    expect(Focus.of(tester.element(find.text('One'))).hasFocus, isTrue);
    expect(selection.value, 1,
        reason:
            'Directional focus does not silently change caller-owned selection');
    await tester.pumpWidget(const SizedBox());
    selection.dispose();
  });
  for (final rtl in [false, true]) {
    for (final scale in [1.0, 1.3, 1.5, 2.0]) {
      for (final width in [280.0, 640.0, 960.0]) {
        testWidgets('layout width=$width scale=$scale rtl=$rtl',
            (tester) async {
          await tester.binding.setSurfaceSize(Size(width + 40, 1000));
          addTearDown(() => tester.binding.setSurfaceSize(null));
          await tester.pumpWidget(MaterialApp(
              home: Scaffold(
                  body: MediaQuery(
                      data:
                          MediaQueryData(textScaler: TextScaler.linear(scale)),
                      child: Directionality(
                          textDirection:
                              rtl ? TextDirection.rtl : TextDirection.ltr,
                          child: KinetixTheme(
                              child: Center(
                                  child: SizedBox(
                                      width: width,
                                      child: KinetixTabsList(children: [
                                        for (final text in texts)
                                          KinetixTabsTrigger(text,
                                              selected: false, onTap: () {})
                                      ])))))))));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          expect(find.byType(KinetixTabsTrigger), findsNWidgets(3));
        });
      }
    }
  }

  testWidgets(
      'tabs disabled keyboard action and visible focus ring preserve layout',
      (tester) async {
    final strategy = FocusManager.instance.highlightStrategy;
    FocusManager.instance.highlightStrategy =
        FocusHighlightStrategy.alwaysTraditional;
    try {
      await tester.pumpWidget(shell(KinetixTabsList(children: [
        KinetixTabsTrigger('Enabled', selected: true, onTap: () {}),
        const KinetixTabsTrigger('Disabled', selected: false, onTap: null)
      ])));
      final size = tester.getSize(find.byType(KinetixTabsList));
      final focus = Focus.of(tester.element(find.text('Enabled')));
      focus.requestFocus();
      await tester.pumpAndSettle();
      final painted = find.descendant(
          of: find.byType(KinetixTabsTrigger).first,
          matching: find.byWidgetPredicate(
              (w) => w is Container && w.foregroundDecoration != null));
      expect(painted, findsOneWidget,
          reason: 'Keyboard focus needs a visible token ring');
      expect(tester.getSize(find.byType(KinetixTabsList)), size);
      final disabled = Focus.of(tester.element(find.text('Disabled')));
      expect(disabled.canRequestFocus, isFalse);
      await tester.pumpWidget(const SizedBox());
      expect(tester.takeException(), isNull);
    } finally {
      FocusManager.instance.highlightStrategy = strategy;
    }
  });

  testWidgets(
      'stable tab keys retain focus after insertion and discard stale reveal after removal',
      (tester) async {
    final items = ValueNotifier(['a', 'b']);
    final selection = ValueNotifier('b');
    await tester.pumpWidget(shell(ListenableBuilder(
        listenable: Listenable.merge([items, selection]),
        builder: (context, child) => KinetixTabsList(children: [
              for (final id in items.value)
                KinetixTabsTrigger(id,
                    key: ValueKey(id),
                    selected: id == selection.value,
                    onTap: () => selection.value = id)
            ]))));
    final focus = Focus.of(tester.element(find.text('b')));
    focus.requestFocus();
    await tester.pumpAndSettle();
    items.value = ['x', 'a', 'b'];
    await tester.pumpAndSettle();
    expect(Focus.of(tester.element(find.text('b'))), same(focus));
    expect(focus.hasFocus, isTrue);
    selection.value = 'a';
    await tester.pump();
    items.value = ['x', 'b'];
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    items.dispose();
    selection.dispose();
  });

  testWidgets('tabs keyboard focus is exposed on the named semantic control',
      (tester) async {
    final handle = tester.ensureSemantics();
    try {
      await tester.pumpWidget(shell(KinetixTabsList(children: [
        KinetixTabsTrigger('One', selected: true, onTap: () {}),
        KinetixTabsTrigger('Two', selected: false, onTap: () {})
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
