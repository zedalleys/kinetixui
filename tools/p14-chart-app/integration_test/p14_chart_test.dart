import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

SemanticsHandle? _fixtureSemantics;

void main() {
  final b = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  // Owned synthetic app keeps semantics enabled until its process exits, so
  // post-test host inspection observes an intentional final scene, not stale PNG context.
  _fixtureSemantics = SemanticsBinding.instance.ensureSemantics();
  assert(_fixtureSemantics != null);
  for (final rtl in [false, true]) {
    testWidgets(
      'P14 native chart signed invalid empty ${rtl ? 'RTL' : 'LTR'}',
      (t) async {
        final sem = t.ensureSemantics();
        late StateSetter update;
        var points = [
          const KinetixChartPoint(label: 'Synthetic zero', value: 0),
          const KinetixChartPoint(label: 'Synthetic positive', value: 10),
          const KinetixChartPoint(label: 'Synthetic negative', value: -3),
        ];
        final brightness = rtl ? Brightness.dark : Brightness.light;
        await t.pumpWidget(
          MaterialApp(
            theme: ThemeData(brightness: brightness),
            home: Directionality(
              textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
              child: MediaQuery(
                data: MediaQueryData(
                  textScaler: TextScaler.linear(rtl ? 2 : 1),
                ),
                child: KinetixTheme(
                  brightness: brightness,
                  child: Scaffold(
                    appBar: AppBar(
                      title: Text(
                        rtl ? 'مخطط اصطناعي P14' : 'P14 synthetic chart',
                      ),
                    ),
                    body: StatefulBuilder(
                      builder: (c, s) {
                        update = s;
                        return Padding(
                          padding: const EdgeInsets.all(16),
                          child: KinetixChart(
                            points,
                            semanticLabel: rtl ? 'مخطط' : 'Chart',
                          ),
                        );
                      },
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        await t.pumpAndSettle();
        expect(
          find.bySemanticsLabel(RegExp('Synthetic negative: -3.0')),
          findsOneWidget,
        );
        expect(
          find.bySemanticsLabel(RegExp('Synthetic zero: 0.0')),
          findsOneWidget,
        );
        expect(t.takeException(), isNull);
        await b.convertFlutterSurfaceToImage();
        await t.pumpAndSettle();
        await b.takeScreenshot(
          rtl ? 'p14-chart-rtl-dark-large' : 'p14-chart-ltr-light',
        );
        update(
          () => points = [
            const KinetixChartPoint(
              label: 'Invalid supplied',
              value: double.nan,
            ),
          ],
        );
        await t.pumpAndSettle();
        expect(find.text('Invalid chart data'), findsOneWidget);
        expect(
          find.byType(CustomPaint).evaluate().where(
                (e) =>
                    e.widget is CustomPaint &&
                    (e.widget as CustomPaint).painter.runtimeType.toString() ==
                        '_BarChartPainter',
              ),
          isEmpty,
        );
        update(() => points = []);
        await t.pumpAndSettle();
        expect(find.text('No chart data'), findsOneWidget);
        expect(t.getSize(find.byType(KinetixChart)).height, 200);
        expect(t.takeException(), isNull);
        sem.dispose();
        update(() => points = [
              const KinetixChartPoint(label: 'Synthetic zero', value: 0),
              const KinetixChartPoint(label: 'Synthetic positive', value: 10),
              const KinetixChartPoint(label: 'Synthetic negative', value: -3)
            ]);
        await t.pumpAndSettle();
        expect(find.bySemanticsLabel(RegExp('Synthetic negative: -3.0')),
            findsOneWidget);
      },
    );
  }
}
