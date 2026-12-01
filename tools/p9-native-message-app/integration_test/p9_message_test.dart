import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/services.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(
  Widget child, {
  TextDirection direction = TextDirection.ltr,
  double scale = 1,
  Brightness brightness = Brightness.light,
  bool reduced = false,
  double width = 280,
}) =>
    MaterialApp(
      home: Directionality(
        textDirection: direction,
        child: MediaQuery(
          data: MediaQueryData(
            textScaler: TextScaler.linear(scale),
            disableAnimations: reduced,
          ),
          child: KinetixTheme(
            brightness: brightness,
            child: Builder(
              builder: (context) => Scaffold(
                backgroundColor: KinetixTheme.of(context).background,
                body: SingleChildScrollView(
                  child: Center(
                    child: SizedBox(width: width, child: child),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );

Finder bubble() => find.descendant(
      of: find.byType(KinetixMessageBubble),
      matching: find.byWidgetPredicate(
        (w) =>
            w is Container &&
            w.decoration is BoxDecoration &&
            (w.decoration as BoxDecoration).borderRadius != null,
      ),
    );
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets(
    'P9 status has distinct supplied semantic words, not only tick color',
    (tester) async {
      final h = tester.ensureSemantics();
      try {
        for (final status in KinetixMessageStatus.values) {
          final word = switch (status) {
            KinetixMessageStatus.sent => 'Sent',
            KinetixMessageStatus.delivered => 'Delivered',
            KinetixMessageStatus.read => 'Read',
          };
          await tester.pumpWidget(
            host(
              KinetixMessageBubble(
                'Synthetic message',
                variant: KinetixMessageVariant.sent,
                status: status,
              ),
            ),
          );
          expect(
            find.text(word),
            findsOneWidget,
            reason: 'P9-message-status-words',
          );
          expect(
            tester.getSemantics(find.text(word)).label,
            word,
            reason: 'P9-message-status-semantic',
          );
          expect(find.bySemanticsLabel(RegExp(r'^✓{1,2}$')), findsNothing,
              reason: 'P9-message-ticks-decorative');
        }
      } finally {
        h.dispose();
      }
    },
  );
  testWidgets('P9 grouped corner follows logical RTL leading and trailing', (
    tester,
  ) async {
    for (final direction in TextDirection.values) {
      for (final variant in KinetixMessageVariant.values) {
        await tester.pumpWidget(
          host(
            KinetixMessageBubble('Synthetic', variant: variant, grouped: true),
            direction: direction,
          ),
        );
        final w = tester.widget<Container>(bubble().first);
        final radius = (w.decoration as BoxDecoration).borderRadius!.resolve(
              direction,
            );
        final smallLeft = variant == KinetixMessageVariant.received
            ? direction == TextDirection.ltr
            : direction == TextDirection.rtl;
        expect(
          radius.topLeft.x,
          smallLeft ? 8 : 16,
          reason: 'P9-message-rtl-corner',
        );
        expect(
          radius.topRight.x,
          smallLeft ? 16 : 8,
          reason: 'P9-message-rtl-corner',
        );
      }
    }
  });
  testWidgets('P9 long timestamp and supplied text survive narrow 200percent', (
    tester,
  ) async {
    await tester.pumpWidget(
      host(
        KinetixMessageBubble(
          'سطر أول\nLong synthetic message https://synthetic.invalid/averylongunbrokenreference0000000000000000000000',
          variant: KinetixMessageVariant.sent,
          status: KinetixMessageStatus.read,
          timestamp: 'Supplied timestamp 2026-12-01 12:34 synthetic only',
        ),
        direction: TextDirection.rtl,
        scale: 2,
        width: 180,
        brightness: Brightness.dark,
      ),
    );
    await tester.pumpAndSettle();
    expect(
      tester.takeException(),
      isNull,
      reason: 'P9-message-metadata-no-overflow',
    );
    expect(find.textContaining('Supplied timestamp'), findsOneWidget);
  });
  testWidgets(
    'P9 supplied Arabic status and exact text preserve caller facts',
    (tester) async {
      const text = '  000 / مختلط LATIN-01  ';
      await tester.pumpWidget(
        host(
          const KinetixMessageBubble(
            text,
            variant: KinetixMessageVariant.sent,
            status: KinetixMessageStatus.delivered,
            statusLabels: {KinetixMessageStatus.delivered: 'تم التسليم'},
          ),
          direction: TextDirection.rtl,
        ),
      );
      expect(find.text(text), findsOneWidget);
      expect(find.text('تم التسليم'), findsOneWidget);
      expect(find.text('Delivered'), findsNothing);
    },
  );
  testWidgets(
    'P9 received status remains absent and no live region is invented',
    (tester) async {
      final h = tester.ensureSemantics();
      try {
        await tester.pumpWidget(
          host(
            const KinetixMessageBubble(
              'Received',
              status: KinetixMessageStatus.read,
              timestamp: '12:34',
            ),
          ),
        );
        expect(find.text('Read'), findsNothing);
        expect(find.text('✓✓'), findsNothing);
        expect(
          find.byWidgetPredicate(
            (w) => w is Semantics && w.properties.liveRegion == true,
          ),
          findsNothing,
        );
      } finally {
        h.dispose();
      }
    },
  );
  testWidgets(
    'P9 rapid supplied updates and mount lifecycle keep final status',
    (tester) async {
      for (var i = 0; i < 20; i++) {
        await tester.pumpWidget(
          host(
            KinetixMessageBubble(
              'Synthetic $i',
              variant: KinetixMessageVariant.sent,
              status: i % 2 == 0
                  ? KinetixMessageStatus.sent
                  : KinetixMessageStatus.read,
            ),
            reduced: i % 2 == 1,
          ),
        );
        expect(find.text(i % 2 == 0 ? 'Sent' : 'Read'), findsOneWidget);
        expect(tester.binding.transientCallbackCount, 0);
        await tester.pumpWidget(const SizedBox.shrink());
        expect(tester.takeException(), isNull);
      }
      await tester.pumpWidget(
        host(
          const KinetixMessageBubble(
            'Final',
            variant: KinetixMessageVariant.sent,
            status: KinetixMessageStatus.delivered,
          ),
        ),
      );
      expect(find.text('Delivered'), findsOneWidget);
    },
  );
  testWidgets(
    'P9 native focus remains with existing action on supplied updates',
    (tester) async {
      final node = FocusNode();
      try {
        Widget content(String text) => host(
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextButton(
                    focusNode: node,
                    onPressed: () {},
                    child: const Text('Existing action'),
                  ),
                  KinetixMessageBubble(
                    text,
                    variant: KinetixMessageVariant.sent,
                    status: KinetixMessageStatus.read,
                  ),
                ],
              ),
            );
        await tester.pumpWidget(content('First'));
        await tester.pumpAndSettle();
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pump();
        expect(
          node.hasFocus,
          isTrue,
          reason: 'P9-native-keyboard-existing-action',
        );
        for (var i = 0; i < 8; i++) {
          await tester.pumpWidget(content('Supplied update $i'));
          await tester.pump();
          expect(
            node.hasFocus,
            isTrue,
            reason: 'P9-native-update-no-focus-theft',
          );
        }
        expect(tester.takeException(), isNull);
      } finally {
        await tester.pumpWidget(const SizedBox.shrink());
        node.dispose();
      }
    },
  );
  testWidgets('P9 actual native RTL dark large-text rendered screenshot', (
    tester,
  ) async {
    final h = tester.ensureSemantics();
    try {
      await tester.pumpWidget(
        host(
          const KinetixMessageBubble(
            'Synthetic LATIN-000 / رسالة إدارية\nNo network or messaging authority.',
            variant: KinetixMessageVariant.sent,
            status: KinetixMessageStatus.read,
            timestamp: 'Supplied 2026-12-01 12:34',
            grouped: true,
            statusLabels: {KinetixMessageStatus.read: 'تمت القراءة'},
          ),
          direction: TextDirection.rtl,
          brightness: Brightness.dark,
          scale: 2,
          reduced: true,
          width: 260,
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.text('تمت القراءة'),
        findsOneWidget,
        reason: 'P9-native-localized-status',
      );
      expect(
        tester.getSemantics(find.text('تمت القراءة')).label,
        'تمت القراءة',
      );
      expect(tester.takeException(), isNull);
      await binding.convertFlutterSurfaceToImage();
      await tester.pumpAndSettle();
      await binding.takeScreenshot('p9-message-rtl-dark-200');
      binding.reportData ??= <String, dynamic>{};
      binding.reportData!['scope'] =
          'Actual Android emulator rendered MessageBubble/semantics and tester keyboard injection, not ATspeech/physicaldevice';
    } finally {
      h.dispose();
    }
  });
}
