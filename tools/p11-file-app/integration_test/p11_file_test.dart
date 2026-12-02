import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter/rendering.dart' show RenderParagraph;
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
import 'p10_parity_test.dart' as p10;

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('P11 accepted record focus follows exact record through reorder',
      (t) async {
    const first =
        KinetixFileItem(name: 'duplicate.txt', detail: 'First record');
    const second =
        KinetixFileItem(name: 'duplicate.txt', detail: 'Second record');
    var files = <KinetixFileItem>[first, second];
    KinetixFileItem? removed;
    late StateSetter update;
    await t.pumpWidget(p10.host(StatefulBuilder(builder: (context, set) {
      update = set;
      return KinetixFileUpload(
          files: files, onBrowse: () {}, onRemove: (item) => removed = item);
    })));
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    update(() => files = [second, first]);
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(identical(removed, first), isTrue,
        reason: 'P11-file-focused-record-must-survive-parent-reorder');
    expect(find.text('duplicate.txt'), findsNWidgets(2),
        reason: 'parent rejection remains authoritative');
  });

  test('P11 size keeps zero, missing, invalid and safe range distinct', () {
    expect(const KinetixFileItem(name: 'zero', sizeBytes: 0).sizeLabel, '0 B');
    expect(const KinetixFileItem(name: 'one', sizeBytes: 1).sizeLabel, '1 B');
    expect(const KinetixFileItem(name: 'unknown').sizeLabel, isNull);
    expect(const KinetixFileItem(name: 'invalid', sizeBytes: -1).sizeLabel,
        'Invalid size');
    expect(
        const KinetixFileItem(name: 'unsafe', sizeBytes: 9007199254740992)
            .sizeLabel,
        'Invalid size');
    expect(const KinetixFileItem(name: 'boundary', sizeBytes: 1024).sizeLabel,
        '1.0 KB');
    expect(const KinetixFileItem(name: 'ten', sizeBytes: 10240).sizeLabel,
        '10 KB');
  });
  testWidgets('P11 explicit IDs retain focused record through reconstruction',
      (t) async {
    var files = <KinetixFileItem>[
      const KinetixFileItem(id: 'A', name: 'duplicate.txt', sizeBytes: 0),
      const KinetixFileItem(id: 'B', name: 'duplicate.txt')
    ];
    late StateSetter update;
    KinetixFileItem? removed;
    await t.pumpWidget(p10.host(StatefulBuilder(builder: (context, set) {
      update = set;
      return KinetixFileUpload(
          files: files, onBrowse: () {}, onRemove: (item) => removed = item);
    })));
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    update(() => files = [
          const KinetixFileItem(id: 'B', name: 'duplicate.txt'),
          const KinetixFileItem(id: 'A', name: 'duplicate.txt', sizeBytes: 0)
        ]);
    await t.pump();
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pump();
    expect(removed?.id, 'A', reason: 'P11-file-product-ID-focus');
    expect(find.text('0 B'), findsOneWidget, reason: 'P11-zero-byte-visible');
    expect(find.byTooltip('Remove duplicate.txt (A)'), findsOneWidget);
    expect(find.byTooltip('Remove duplicate.txt (B)'), findsOneWidget);
  });
  testWidgets(
      'P11 invalid metadata truthful and errors survive unrelated update',
      (t) async {
    var files = <KinetixFileItem>[
      const KinetixFileItem(
          id: 'a',
          name: 'مرفق-LATIN.txt',
          sizeBytes: -1,
          status: KinetixFileStatus.error,
          detail: 'Supplied rejection remains')
    ];
    late StateSetter update;
    await t.pumpWidget(p10.host(StatefulBuilder(builder: (context, set) {
      update = set;
      return SingleChildScrollView(
          child: KinetixFileUpload(
              files: files, onBrowse: () {}, onRemove: (_) {}));
    }), scale: 2, direction: TextDirection.rtl, brightness: Brightness.dark));
    expect(find.text('Invalid size'), findsOneWidget);
    expect(find.text('0 B'), findsNothing);
    update(() =>
        files = [...files, const KinetixFileItem(id: 'b', name: 'new.txt')]);
    await t.pump();
    expect(find.text('Supplied rejection remains'), findsOneWidget);
    expect(t.takeException(), isNull);
  });
  testWidgets('P11 duplicate supplied IDs reject deterministically', (t) async {
    await t.pumpWidget(p10.host(KinetixFileUpload(files: const [
      KinetixFileItem(id: 'same', name: 'a'),
      KinetixFileItem(id: 'same', name: 'b')
    ], onBrowse: () {})));
    expect(t.takeException(), isArgumentError, reason: 'P11-duplicate-file-ID');
  });

  testWidgets('P11 known size numeric and unit order stays isolated in RTL',
      (t) async {
    await t.pumpWidget(p10.host(
        KinetixFileUpload(files: const [
          KinetixFileItem(id: 'a', name: 'مرفق-LATIN.txt', sizeBytes: 0)
        ], onBrowse: () {}),
        direction: TextDirection.rtl,
        scale: 2));
    final paragraph = t.renderObject<RenderParagraph>(find.text('0 B'));
    final number = paragraph
        .getBoxesForSelection(
            const TextSelection(baseOffset: 0, extentOffset: 1))
        .single
        .toRect();
    final unit = paragraph
        .getBoxesForSelection(
            const TextSelection(baseOffset: 2, extentOffset: 3))
        .single
        .toRect();
    expect(number.center.dx, lessThan(unit.center.dx),
        reason: 'P11-file-RTL-number-before-unit');
  });
  testWidgets('P11 native screenshot and scoped rendered content', (t) async {
    await t.pumpWidget(p10.host(
        SingleChildScrollView(
            child: KinetixFileUpload(files: const [
          KinetixFileItem(
              id: 'record-A',
              name: 'مرفق-LATIN.txt',
              sizeBytes: 0,
              detail: 'Supplied error remains',
              status: KinetixFileStatus.error)
        ], onBrowse: () {}, onRemove: (_) {})),
        direction: TextDirection.rtl,
        scale: 2,
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p11-file-rtl');
  });
}
