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
      debugPrint('P14_MARQUEE prior50ms=$old');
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
  testWidgets(
      'P14 Marquee internal child resize and RTL reduced fallback remain reachable',
      (t) async {
    double width = 100;
    var reduce = false;
    StateSetter? inner;
    late StateSetter outer;
    await t.pumpWidget(Directionality(
        textDirection: TextDirection.rtl,
        child: StatefulBuilder(builder: (c, set) {
          outer = set;
          return MediaQuery(
              data: MediaQueryData(
                  disableAnimations: reduce,
                  textScaler: const TextScaler.linear(2)),
              child: Center(
                  child: SizedBox(
                      width: 400,
                      height: 80,
                      child: KinetixMarquee(
                          duration: const Duration(milliseconds: 400),
                          child: StatefulBuilder(builder: (c, s) {
                            inner ??= s;
                            return SizedBox(
                                width: width,
                                height: 60,
                                child: const Text('Synthetic content'));
                          })))));
        })));
    await t.pump();
    await t.pump(const Duration(milliseconds: 100));
    double dx() => t
        .widget<Transform>(find.byType(Transform).first)
        .transform
        .getTranslation()
        .x;
    expect(dx(), closeTo(-25, .1));
    inner!(() => width = 160);
    await t.pump();
    await t.pump();
    expect(dx(), closeTo(-40, .1));
    outer(() => reduce = true);
    await t.pump();
    await t.pump(const Duration(milliseconds: 100));
    expect(find.byType(Transform), findsNothing);
    expect(find.text('Synthetic content'), findsOneWidget);
    expect(find.byType(SingleChildScrollView), findsOneWidget);
    outer(() => reduce = false);
    await t.pump();
    await t.pump();
    await t.pump(const Duration(milliseconds: 40));
    expect(dx().abs(), greaterThan(0));
    await t.pumpWidget(const SizedBox());
    expect(t.takeException(), isNull);
  });
}
