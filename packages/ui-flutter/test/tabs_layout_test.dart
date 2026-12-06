import 'dart:io';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

const labels = [
  'Long English appointment and supporting documents',
  'مواعيد الرعاية الصحية والمستندات الداعمة',
  'مختلط Mixed enterprise records 2026'
];
void main() {
  // Optional installed font, never bundled or downloaded by the package.
  final fontPath = Platform.environment['KINETIX_TEST_FONT'];
  for (final realFont in [false, true]) {
    for (final rtl in [false, true]) {
      for (final scale in [1.0, 2.0]) {
        testWidgets(
            'complete labels reachable, no overflow font=$realFont rtl=$rtl scale=$scale',
            (tester) async {
          if (realFont) {
            final font = FontLoader('Montserrat')
              ..addFont(Future.value(
                  ByteData.sublistView(File(fontPath!).readAsBytesSync())));
            await font.load();
          }
          await tester.binding.setSurfaceSize(const Size(320, 800));
          addTearDown(() => tester.binding.setSurfaceSize(null));
          await tester.pumpWidget(MediaQuery(
              data: MediaQueryData(textScaler: TextScaler.linear(scale)),
              child: Directionality(
                  textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
                  child: KinetixTheme(
                      child: Center(
                          child: SizedBox(
                              width: 280,
                              child: KinetixTabsList(children: [
                                for (final (i, label) in labels.indexed)
                                  KinetixTabsTrigger(label,
                                      selected: i == 0, onTap: () {})
                              ])))))));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull,
              reason: 'No horizontal or vertical RenderFlex overflow');
          for (final label in labels) {
            expect(find.text(label), findsOneWidget);
            final text = tester.widget<Text>(find.text(label));
            expect(text.maxLines, isNull);
            expect(text.overflow, isNull);
          }
          final firstText = tester.widget<Text>(find.text(labels.first));
          final painter = TextPainter(
            text: TextSpan(text: labels.first, style: firstText.style),
            textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
            textScaler: TextScaler.linear(scale),
          )..layout();
          expect(tester.getSize(find.byType(KinetixTabsList)).height,
              greaterThanOrEqualTo(painter.height + 16 - 0.1),
              reason:
                  'Track must contain full scaled glyph metrics and padding');
          painter.dispose();
          final scroll = find.byType(Scrollable);
          expect(scroll, findsOneWidget);
          final state = tester.state<ScrollableState>(scroll);
          expect(state.position.maxScrollExtent, greaterThan(0));
          state.position.jumpTo(state.position.maxScrollExtent);
          await tester.pump();
          final last = tester.getRect(find.text(labels.last));
          final viewport = tester.getRect(find.byType(KinetixTabsList));
          expect(last.overlaps(viewport), isTrue,
              reason: 'Last full label remains reachable by scrolling');
          expect(tester.takeException(), isNull);
        }, skip: realFont && fontPath == null);
      }
    }
  }
}
