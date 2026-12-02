import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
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
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('P11 Popover initially visible opens supplied content',
      (t) async {
    await t.pumpWidget(host(KinetixPopover(
        visible: true,
        onDismiss: () {},
        anchor: const Text('Anchor'),
        child: const Text('Supplied popover content'))));
    await t.pumpAndSettle();
    expect(find.text('Supplied popover content'), findsOneWidget,
        reason: 'P11-popover-initial-visible');
  });
  testWidgets(
      'P11 popover rapid replacement and disposal converge latest intent',
      (t) async {
    var visible = false;
    var label = 'A';
    late StateSetter update;
    var dismissed = 0;
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(KinetixPopover(
          visible: visible,
          onDismiss: () => dismissed++,
          anchor:
              TextButton(onPressed: () {}, child: const Text('Anchor action')),
          child: Text('Popover $label')));
    }));
    update(() => visible = true);
    await t.pump();
    update(() {
      visible = false;
      label = 'B';
    });
    await t.pump();
    update(() => visible = true);
    await t.pumpAndSettle();
    expect(find.text('Popover B'), findsOneWidget);
    expect(find.text('Popover A'), findsNothing);
    update(() => visible = false);
    await t.pumpAndSettle();
    expect(find.text('Popover B'), findsNothing);
    expect(dismissed, greaterThanOrEqualTo(1));
    update(() => visible = true);
    await t.pumpWidget(const SizedBox());
    await t.pumpAndSettle();
    expect(t.takeException(), isNull,
        reason: 'P11-popover-no-late-disposed-callback');
  });

  testWidgets(
      'P11 popover RTL dark large text and unrelated updates preserve external focus',
      (t) async {
    final external = FocusNode();
    var label = 'Supplied مرفق LATIN';
    late StateSetter update;
    await t.pumpWidget(StatefulBuilder(builder: (c, set) {
      update = set;
      return host(
          Column(children: [
            TextButton(
                focusNode: external,
                onPressed: () {},
                child: const Text('External action')),
            KinetixPopover(
                visible: true,
                onDismiss: () {},
                anchor:
                    TextButton(onPressed: () {}, child: const Text('Anchor')),
                child: SizedBox(width: 250, child: Text(label)))
          ]),
          scale: 2,
          direction: TextDirection.rtl,
          brightness: Brightness.dark);
    }));
    await t.pumpAndSettle();
    external.requestFocus();
    await t.pump();
    update(() => label = 'Updated مرفق LATIN');
    await t.pumpAndSettle();
    expect(external.hasFocus, isTrue,
        reason: 'P11-popover-no-unrelated-focus-theft');
    expect(find.text(label), findsOneWidget);
    expect(t.takeException(), isNull);
    await t.pumpWidget(const SizedBox());
    await t.pump();
    external.dispose();
  });

  testWidgets('P11 native popover RTL dark200 screenshot', (t) async {
    await t.pumpWidget(host(
        KinetixPopover(
            visible: true,
            onDismiss: () {},
            anchor: TextButton(onPressed: () {}, child: const Text('Anchor')),
            child: const Text('Supplied مرفق popover')),
        direction: TextDirection.rtl,
        scale: 2,
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p11-popover-rtl-dark-200');
  });
}
