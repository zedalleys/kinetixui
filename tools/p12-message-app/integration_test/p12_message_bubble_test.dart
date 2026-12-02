import 'package:integration_test/integration_test.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(Widget child) => MaterialApp(
    home: KinetixTheme(
        brightness: Brightness.light, child: Scaffold(body: child)));
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets(
      'P12 every supplied sent message delivery status has distinct semantic words',
      (t) async {
    final semantics = t.ensureSemantics();
    for (final status in KinetixMessageStatus.values) {
      await t.pumpWidget(host(KinetixMessageBubble('Synthetic message',
          variant: KinetixMessageVariant.sent, status: status)));
      final word = switch (status) {
        KinetixMessageStatus.sent => 'Sent',
        KinetixMessageStatus.delivered => 'Delivered',
        KinetixMessageStatus.read => 'Read'
      };
      expect(find.bySemanticsLabel(word), findsOneWidget,
          reason: 'P12-message-distinct-delivery-words');
    }
    semantics.dispose();
  });
  testWidgets('P12 localized delivery and parent updates stay truthful',
      (t) async {
    final semantics = t.ensureSemantics();
    await t.pumpWidget(host(const KinetixMessageBubble('Synthetic',
        variant: KinetixMessageVariant.sent,
        status: KinetixMessageStatus.delivered,
        statusLabel: 'تم التسليم')));
    expect(find.bySemanticsLabel('تم التسليم'), findsOneWidget);
    expect(find.bySemanticsLabel('✓✓'), findsNothing,
        reason: 'P12-no-decorative-delivery-speech');
    await t.pumpWidget(host(const KinetixMessageBubble('Synthetic',
        variant: KinetixMessageVariant.sent,
        status: KinetixMessageStatus.read)));
    expect(find.bySemanticsLabel('Read'), findsOneWidget);
    expect(find.bySemanticsLabel('تم التسليم'), findsNothing);
    await t.pumpWidget(host(const KinetixMessageBubble('Synthetic',
        variant: KinetixMessageVariant.sent,
        statusLabel: 'Must not fabricate')));
    expect(find.bySemanticsLabel('Must not fabricate'), findsNothing,
        reason: 'P12-no-unsupplied-status');
    await t.pumpWidget(host(const KinetixMessageBubble('Synthetic',
        variant: KinetixMessageVariant.received,
        status: KinetixMessageStatus.read,
        statusLabel: 'Not an incoming status')));
    expect(find.bySemanticsLabel('Not an incoming status'), findsNothing);
    semantics.dispose();
  });
  testWidgets('P12 delivery words remain visible narrow RTL dark large text',
      (t) async {
    final semantics = t.ensureSemantics();
    const words = 'تم التسليم إلى المستلم';
    await t.pumpWidget(MaterialApp(
        home: KinetixTheme(
            brightness: Brightness.dark,
            child: Scaffold(
                body: Directionality(
                    textDirection: TextDirection.rtl,
                    child: MediaQuery(
                        data: const MediaQueryData(
                            textScaler: TextScaler.linear(2)),
                        child: const SizedBox(
                            width: 180,
                            child: KinetixMessageBubble(
                                'Synthetic مرفق LATIN long text',
                                variant: KinetixMessageVariant.sent,
                                timestamp: '10:00',
                                status: KinetixMessageStatus.delivered,
                                statusLabel: words))))))));
    expect(find.text('✓✓ $words'), findsOneWidget,
        reason: 'P12-visible-non-color-delivery-words');
    expect(find.bySemanticsLabel(words), findsOneWidget);
    expect(t.takeException(), isNull,
        reason: 'P12-status-metadata-wraps-narrow-large');
    semantics.dispose();
  });
  testWidgets('P12 native rendered evidence capture', (t) async {
    await t.pumpWidget(MaterialApp(
        theme: KinetixMaterialTheme.dark(),
        home: KinetixTheme(
            brightness: Brightness.dark,
            child: Scaffold(
                body: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Directionality(
                        textDirection: TextDirection.rtl,
                        child: MediaQuery(
                            data: const MediaQueryData(
                                textScaler: TextScaler.linear(2)),
                            child: const SizedBox(
                                width: 230,
                                child: KinetixMessageBubble(
                                    'Synthetic مرفق LATIN message',
                                    variant: KinetixMessageVariant.sent,
                                    status: KinetixMessageStatus.delivered,
                                    statusLabel: 'تم التسليم',
                                    timestamp: '10:00')))))))));
    final material = Theme.of(t.element(find.byType(Scaffold)));
    expect(material.brightness, Brightness.dark,
        reason: 'P12-capture-requires-real-dark-Material-context');
    expect(material.colorScheme.surface, KinetixColors.dark.background,
        reason: 'P12-capture-Material-surface-matches-Kinetix');
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p12-message-bubble');
  });
}
