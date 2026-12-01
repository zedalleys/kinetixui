import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(Widget child,
        {TextDirection direction = TextDirection.ltr,
        double scale = 1,
        Brightness brightness = Brightness.light}) =>
    MaterialApp(
        theme: ThemeData(brightness: brightness),
        home: Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(textScaler: TextScaler.linear(scale)),
                child: KinetixTheme(
                    brightness: brightness,
                    child: Scaffold(
                        backgroundColor: (brightness == Brightness.dark
                                ? KinetixColors.dark
                                : KinetixColors.light)
                            .background,
                        body: SizedBox(
                            width: 300, height: 500, child: child))))));
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('P10 FileUpload browse is named button and keyboard operable',
      (t) async {
    final semantics = t.ensureSemantics();
    var calls = 0;
    await t.pumpWidget(host(KinetixFileUpload(
        onBrowse: () => calls++, prompt: 'Choose synthetic files')));
    final s = t.getSemantics(find.text('Choose synthetic files'));
    expect(s.getSemanticsData().flagsCollection.isButton, isTrue,
        reason: 'P10-file-browse-button-role');
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(calls, 1, reason: 'P10-file-browse-keyboard');
    await t.sendKeyEvent(LogicalKeyboardKey.space);
    await t.pump();
    expect(calls, 2);
    semantics.dispose();
  });
  testWidgets(
      'P10 FileUpload removal emits exact supplied item and parent rejection remains visible',
      (t) async {
    const first =
        KinetixFileItem(name: 'duplicate.txt', detail: 'First supplied record');
    const second = KinetixFileItem(
        name: 'duplicate.txt', detail: 'Second supplied record');
    KinetixFileItem? removed;
    await t.pumpWidget(host(KinetixFileUpload(
        files: const [first, second],
        onBrowse: () {},
        onRemove: (v) => removed = v)));
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(identical(removed, second), isTrue,
        reason: 'P10-file-remove-keyboard-exact-record');
    expect(find.text('duplicate.txt'), findsNWidgets(2),
        reason: 'P10-file-parent-rejection-authority');
  });
  testWidgets(
      'P10 FileUpload narrow RTL large text and no invented file outcome',
      (t) async {
    await t.pumpWidget(host(
        KinetixFileUpload(files: const [
          KinetixFileItem(
              name: 'مرفق-LATIN-000.txt',
              detail: 'Supplied error remains',
              status: KinetixFileStatus.error)
        ], prompt: 'اختر ملفات synthetic', onBrowse: () {}, onRemove: (_) {}),
        direction: TextDirection.rtl,
        scale: 2,
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    expect(find.text('Supplied error remains'), findsOneWidget);
    expect(find.text('مرفق-LATIN-000.txt'), findsOneWidget);
    expect(find.byTooltip('Remove مرفق-LATIN-000.txt'), findsOneWidget);
  });
  testWidgets(
      'P10 native FileUpload actual focus survives parent reorder and external departure',
      (t) async {
    final list = ValueNotifier<List<KinetixFileItem>>(const [
      KinetixFileItem(name: 'first.txt'),
      KinetixFileItem(name: 'second.txt')
    ]);
    final outside = FocusNode();
    await t.pumpWidget(host(Column(children: [
      TextButton(
          focusNode: outside,
          onPressed: () {},
          child: const Text('Outside action')),
      ValueListenableBuilder<List<KinetixFileItem>>(
          valueListenable: list,
          builder: (c, v, _) =>
              KinetixFileUpload(files: v, onBrowse: () {}, onRemove: (_) {}))
    ])));
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    final focused = FocusManager.instance.primaryFocus;
    expect(focused, isNot(outside));
    list.value = const [
      KinetixFileItem(name: 'second.txt'),
      KinetixFileItem(name: 'first.txt')
    ];
    await t.pump();
    expect(FocusManager.instance.primaryFocus, same(focused),
        reason: 'P10-file-browse-focus-parentupdate');
    outside.requestFocus();
    await t.pump();
    list.value = [];
    await t.pump();
    expect(outside.hasFocus, isTrue, reason: 'P10-file-no-focus-theft');
    await t.pumpWidget(const SizedBox());
    outside.dispose();
    list.dispose();
  });
  testWidgets('P10 native FileUpload RTL dark 200 screenshot', (t) async {
    await t.pumpWidget(host(
        KinetixFileUpload(files: const [
          KinetixFileItem(
              name: 'مرفق-LATIN-000.txt',
              detail: 'Supplied error remains',
              status: KinetixFileStatus.error)
        ], prompt: 'اختر ملفات synthetic', onBrowse: () {}, onRemove: (_) {}),
        direction: TextDirection.rtl,
        scale: 2,
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p10-file-rtl-dark-200');
  });
}
