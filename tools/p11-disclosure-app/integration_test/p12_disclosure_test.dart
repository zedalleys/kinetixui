import 'package:integration_test/integration_test.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(Widget child, {bool reduce = false}) => MaterialApp(
    home: MediaQuery(
        data: MediaQueryData(disableAnimations: reduce),
        child: KinetixTheme(
            brightness: Brightness.dark,
            child: Scaffold(
                body: Directionality(
                    textDirection: TextDirection.rtl, child: child)))));
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('P12 disclosure caller-owned keyboard toggle and surviving focus',
      (t) async {
    final trigger = FocusNode();
    var expanded = false;
    late StateSetter update;
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(Column(children: [
        TextButton(
            focusNode: trigger,
            onPressed: () => set(() => expanded = !expanded),
            child: const Text('Toggle supplied details')),
        KinetixCollapsible(
            expanded: expanded, child: const Text('Supplied details'))
      ]));
    }));
    trigger.requestFocus();
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pumpAndSettle();
    expect(find.text('Supplied details'), findsOneWidget);
    expect(trigger.hasFocus, isTrue);
    await t.sendKeyEvent(LogicalKeyboardKey.escape);
    await t.pump();
    expect(expanded, isTrue,
        reason: 'P12-disclosure-no-invented-Escape-contract');
    for (var i = 0; i < 12; i++) {
      update(() => expanded = !expanded);
      await t.pump(const Duration(milliseconds: 12));
    }
    update(() => expanded = false);
    await t.pumpAndSettle();
    expect(find.text('Supplied details'), findsNothing);
    expect(trigger.hasFocus, isTrue,
        reason: 'P12-disclosure-surviving-trigger-focus');
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull);
    trigger.dispose();
  });
  testWidgets(
      'P12 disclosure disposal during interruption leaves no live callbacks',
      (t) async {
    var expanded = false, reduce = false;
    late StateSetter update;
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(
          KinetixCollapsible(
              expanded: expanded,
              child: const SizedBox(
                  height: 240, width: 200, child: Text('Synthetic'))),
          reduce: reduce);
    }));
    update(() => expanded = true);
    await t.pump();
    await t.pump(const Duration(milliseconds: 37));
    update(() => reduce = true);
    await t.pump();
    await t.pumpWidget(const SizedBox());
    await t.pump(const Duration(seconds: 1));
    expect(t.takeException(), isNull,
        reason: 'P12-disclosure-disposed-interruption-safe');
  });
  testWidgets('P12 native rendered evidence capture', (t) async {
    await t.pumpWidget(MaterialApp(
        theme: KinetixMaterialTheme.dark(),
        home: KinetixTheme(
            brightness: Brightness.dark,
            child: Scaffold(
                body: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Directionality(
                        textDirection: TextDirection.rtl,
                        child: MediaQuery(
                            data: const MediaQueryData(
                                textScaler: TextScaler.linear(2)),
                            child: const KinetixCollapsible(
                                expanded: true,
                                child: SizedBox(
                                    width: 220,
                                    child: Text(
                                        'Supplied مرفق LATIN native disclosure'))))))))));
    final material = Theme.of(t.element(find.byType(Scaffold)));
    expect(material.brightness, Brightness.dark,
        reason: 'P12-capture-requires-real-dark-Material-context');
    expect(material.colorScheme.surface, KinetixColors.dark.background,
        reason: 'P12-capture-Material-surface-matches-Kinetix');
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p12-disclosure');
  });
}
