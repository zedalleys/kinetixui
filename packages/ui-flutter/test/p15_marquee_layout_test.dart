import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  for (final direction in TextDirection.values) {
    testWidgets(
        'P15 long moving marquee covers viewport without overflow $direction',
        (t) async {
      final content = Row(mainAxisSize: MainAxisSize.min, children: const [
        SizedBox(width: 300, height: 40, child: Text('First')),
        SizedBox(width: 300, height: 40, child: Text('Last')),
      ]);
      await t.pumpWidget(MaterialApp(
          home: Directionality(
              textDirection: direction,
              child: Center(
                  child: SizedBox(
                      width: 200,
                      height: 50,
                      child: KinetixMarquee(
                          duration: const Duration(seconds: 1),
                          child: content))))));
      await t.pump();
      expect(t.takeException(), isNull,
          reason: 'P15 ordinary long moving content must not overflow');
      final viewport = t.getRect(find.byType(ClipRect));
      expect(viewport.width, 200);
      final first = find.text('First').first;
      expect(Directionality.of(t.element(first)), direction,
          reason: 'Child reading direction remains ambient');
      final track = find
          .descendant(of: find.byType(Transform), matching: find.byType(Row))
          .first;
      expect(t.getSize(track).width, 1200,
          reason: 'P15 natural-width duplicated track');
      Rect primary() => t.getRect(find.byType(SizeChangedLayoutNotifier));
      expect(primary().width, 600);
      final origin = primary().left;
      var elapsed = 0;
      for (final delta in [250, 250, 250, 249, 2, 249, 750, 1001]) {
        await t.pump(Duration(milliseconds: delta));
        elapsed += delta;
        expect(t.takeException(), isNull);
        final a = primary();
        expect(a.left - origin, closeTo(-(elapsed % 1000) * .6, .01),
            reason:
                'P15 actual physical phase follows negative content-width loop');
        final b = a.shift(const Offset(600, 0));
        expect(a.left, lessThanOrEqualTo(viewport.left + .01),
            reason:
                'P15 moving track anchored to physical viewport left in either locale');
        expect(b.right, greaterThanOrEqualTo(viewport.right - .01),
            reason: 'P15 loop has no uncovered viewport gap');
        expect(a.left, greaterThan(origin - 600.01));
        expect(a.left, lessThanOrEqualTo(origin + .01));
      }
      // Crossing one whole loop lands on the same repeated visual sequence.
      final before = primary().left;
      await t.pump(const Duration(seconds: 1));
      expect(primary().left, closeTo(before, .01));
      await t.pumpWidget(const SizedBox());
      expect(t.takeException(), isNull);
    });
  }
}
