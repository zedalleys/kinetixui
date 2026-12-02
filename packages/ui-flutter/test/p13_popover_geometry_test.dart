import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  for (final direction in [TextDirection.ltr, TextDirection.rtl]) {
    testWidgets(
      'P13 open anchor movement content resize focus ${direction.name}',
      (t) async {
        await t.binding.setSurfaceSize(const Size(800, 600));
        addTearDown(() => t.binding.setSurfaceSize(null));
        late StateSetter update;
        double x = 100, y = 80, height = 80;
        bool reduce = false;
        final focus = FocusNode();
        final controller = TextEditingController(
          text: 'Supplied synthetic value',
        );
        await t.pumpWidget(
          MaterialApp(
            home: StatefulBuilder(
              builder: (c, set) {
                update = set;
                return Directionality(
                  textDirection: direction,
                  child: MediaQuery(
                    data: MediaQueryData(disableAnimations: reduce),
                    child: KinetixTheme(
                      brightness: Brightness.light,
                      child: Scaffold(
                        body: Stack(
                          children: [
                            Positioned(
                              left: x,
                              top: y,
                              child: KinetixPopover(
                                visible: true,
                                onDismiss: () {},
                                anchor: TextButton(
                                  key: const ValueKey('anchor'),
                                  onPressed: () {},
                                  child: const Text('Open'),
                                ),
                                child: SizedBox(
                                  key: const ValueKey('content'),
                                  width: 288,
                                  height: height,
                                  child: TextField(
                                    focusNode: focus,
                                    controller: controller,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        );
        await t.pumpAndSettle();
        focus.requestFocus();
        await t.pump();
        final before = t.getRect(find.byKey(const ValueKey('content')));
        final ab = t.getRect(find.byKey(const ValueKey('anchor')));
        expect(before.width, 288, reason: 'P13 canonical panel minimum width');
        expect(before.left, greaterThanOrEqualTo(0));
        expect(before.right, lessThanOrEqualTo(800));
        update(() {
          x += 40;
          y += 25;
        });
        await t.pumpAndSettle();
        final moved = t.getRect(find.byKey(const ValueKey('content')));
        final am = t.getRect(find.byKey(const ValueKey('anchor')));
        expect(am.left - ab.left, 40);
        expect(
          moved.left - before.left,
          closeTo(40, 1),
          reason: 'P13 open content follows moved anchor inline',
        );
        expect(
          moved.top - before.top,
          closeTo(25, 1),
          reason: 'P13 open content follows moved anchor block',
        );
        expect(focus.hasFocus, isTrue);
        update(() {
          height += 60;
          reduce = true;
        });
        await t.pumpAndSettle();
        final resized = t.getRect(find.byKey(const ValueKey('content')));
        expect(resized.height - moved.height, closeTo(60, 1));
        expect(resized.right, lessThanOrEqualTo(800));
        expect(resized.left, greaterThanOrEqualTo(0));
        expect(focus.hasFocus, isTrue);
        expect(controller.text, 'Supplied synthetic value');
        debugPrint(
          'P13_GEOMETRY ${direction.name} before=$before moved=$moved resized=$resized focus=${focus.hasFocus} reduce=$reduce',
        );
        await t.pumpWidget(const SizedBox());
        focus.dispose();
        controller.dispose();
        expect(t.takeException(), isNull);
      },
    );
  }
}
