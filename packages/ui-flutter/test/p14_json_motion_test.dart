import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  testWidgets(
    'P14 JsonViewer reduced preference settles rendered chevron immediately',
    (t) async {
      var reduce = false;
      late StateSetter update;
      await t.pumpWidget(
        MaterialApp(
          home: StatefulBuilder(
            builder: (c, s) {
              update = s;
              return MediaQuery(
                data: MediaQueryData(disableAnimations: reduce),
                child: KinetixTheme(
                  brightness: Brightness.light,
                  child: const KinetixJsonViewer(
                    data: {'Value': 1},
                    expandDepth: 0,
                  ),
                ),
              );
            },
          ),
        ),
      );
      double turn() => t
          .widget<RotationTransition>(find.byType(RotationTransition))
          .turns
          .value;
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pump();
      await t.pump(const Duration(milliseconds: 30));
      final midway = turn();
      debugPrint('P14_JSON normal30ms=$midway');
      expect(midway, greaterThan(0));
      expect(midway, lessThan(.25));
      update(() => reduce = true);
      await t.pump();
      await t.pump(const Duration(milliseconds: 1));
      expect(
        turn(),
        .25,
        reason: 'P14 live ReduceMotion must settle actual rendered angle',
      );
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pump();
      await t.pump(const Duration(milliseconds: 1));
      expect(turn(), 0, reason: 'P14 reduced reverse must be final');
      update(() => reduce = false);
      await t.pump();
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pump();
      await t.pump(const Duration(milliseconds: 30));
      expect(turn(), greaterThan(0));
      expect(turn(), lessThan(.25));
      await t.pumpAndSettle();
      expect(turn(), .25);
      await t.pumpWidget(const SizedBox());
      expect(t.takeException(), isNull);
    },
  );
  testWidgets(
    'P14 JsonViewer normal rapid reverse starts from current rendered angle',
    (t) async {
      await t.pumpWidget(
        MaterialApp(
          home: KinetixTheme(
            brightness: Brightness.dark,
            child: const Directionality(
              textDirection: TextDirection.rtl,
              child: KinetixJsonViewer(data: {'Value': 1}, expandDepth: 0),
            ),
          ),
        ),
      );
      double turn() => t
          .widget<RotationTransition>(find.byType(RotationTransition))
          .turns
          .value;
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pump();
      await t.pump(const Duration(milliseconds: 40));
      final first = turn();
      debugPrint('P14_JSON reverseStart40ms=$first');
      expect(first, greaterThan(0));
      expect(first, lessThan(.25));
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pump();
      expect(
        turn(),
        closeTo(first, .0001),
        reason: 'P14 no obsolete reverse restart',
      );
      await t.pump(const Duration(milliseconds: 20));
      expect(turn(), lessThan(first));
      await t.pumpAndSettle();
      expect(turn(), 0);
      await t.pumpWidget(const SizedBox());
      expect(t.takeException(), isNull);
    },
  );
  for (final direction in [TextDirection.ltr, TextDirection.rtl]) {
    testWidgets(
        'P14 JsonViewer semantics and surviving focus ${direction.name}',
        (t) async {
      final handle = t.ensureSemantics();
      final focus = FocusNode();
      var reduce = false;
      late StateSetter update;
      await t.pumpWidget(MaterialApp(home: StatefulBuilder(builder: (c, set) {
        update = set;
        return Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(disableAnimations: reduce),
                child: KinetixTheme(
                    brightness: Brightness.light,
                    child: Focus(
                        focusNode: focus,
                        child: const KinetixJsonViewer(
                            data: {'Value': 1}, expandDepth: 0)))));
      })));
      focus.requestFocus();
      await t.pump();
      final f = find.descendant(
          of: find.byType(KinetixJsonViewer),
          matching: find.byWidgetPredicate(
              (w) => w is Semantics && w.properties.expanded != null));
      expect(
          t.getSemantics(f),
          containsSemantics(
              isButton: true, hasExpandedState: true, isExpanded: false));
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pump();
      await t.pump(const Duration(milliseconds: 30));
      expect(t.getSemantics(f),
          containsSemantics(hasExpandedState: true, isExpanded: true));
      update(() => reduce = true);
      await t.pump();
      expect(focus.hasFocus, isTrue);
      expect(t.getSemantics(f), containsSemantics(isExpanded: true));
      expect(find.text('1'), findsOneWidget);
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pump();
      expect(t.getSemantics(f), containsSemantics(isExpanded: false));
      expect(focus.hasFocus, isTrue);
      await t.pumpWidget(const SizedBox());
      focus.dispose();
      handle.dispose();
      expect(t.takeException(), isNull);
    });
  }
}
