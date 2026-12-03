import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  testWidgets('P14 Marquee measures updated child width without stale travel', (
    t,
  ) async {
    double width = 100;
    late StateSetter update;
    await t.pumpWidget(
      Directionality(
        textDirection: TextDirection.ltr,
        child: StatefulBuilder(
          builder: (c, s) {
            update = s;
            return Center(
              child: SizedBox(
                width: 400,
                height: 60,
                child: KinetixMarquee(
                  duration: const Duration(milliseconds: 400),
                  child: SizedBox(
                    width: width,
                    height: 40,
                    child: const Text('Synthetic'),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
    await t.pump();
    await t.pump(const Duration(milliseconds: 100));
    double dx() => t
        .widget<Transform>(find.byType(Transform).first)
        .transform
        .getTranslation()
        .x;
    expect(dx(), closeTo(-25, .1));
    update(() => width = 160);
    await t.pump();
    await t.pump();
    expect(
      dx(),
      closeTo(-40, .1),
      reason: 'P14 updated content width controls current-phase distance',
    );
    await t.pump(const Duration(milliseconds: 40));
    expect(dx(), closeTo(-56, .1));
    await t.pumpWidget(const SizedBox());
    expect(t.takeException(), isNull);
  });
  testWidgets(
    'P14 Marquee new duration retains phase and changes rendered speed',
    (t) async {
      var duration = const Duration(milliseconds: 200);
      late StateSetter update;
      await t.pumpWidget(
        Directionality(
          textDirection: TextDirection.ltr,
          child: StatefulBuilder(
            builder: (c, s) {
              update = s;
              return Center(
                child: SizedBox(
                  width: 400,
                  height: 60,
                  child: KinetixMarquee(
                    duration: duration,
                    child: const SizedBox(width: 100, height: 40),
                  ),
                ),
              );
            },
          ),
        ),
      );
      await t.pump();
      await t.pump(const Duration(milliseconds: 50));
      double dx() => t
          .widget<Transform>(find.byType(Transform).first)
          .transform
          .getTranslation()
          .x;
      final old = dx();
      expect(old, closeTo(-25, .1));
      update(() => duration = const Duration(milliseconds: 400));
      await t.pump();
      expect(
        dx(),
        closeTo(old, .1),
        reason: 'P14 duration retarget preserves rendered phase',
      );
      await t.pump(const Duration(milliseconds: 50));
      expect(
        dx(),
        closeTo(-37.5, .1),
        reason: 'P14 new period actually changes rendered speed',
      );
      await t.pumpWidget(const SizedBox());
      expect(t.takeException(), isNull);
    },
  );
}
