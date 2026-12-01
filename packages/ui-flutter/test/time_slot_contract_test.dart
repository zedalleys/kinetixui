import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  testWidgets('controlled selection, unavailable reason, RTL and text scaling',
      (tester) async {
    final semantics = tester.ensureSemantics();
    String? value;
    var calls = 0;
    final slots = [
      const KinetixTimeSlot(value: 'a', label: '09:00'),
      const KinetixTimeSlot(
          value: 'b',
          label: '10:00',
          unavailable: true,
          unavailableReason: 'Taken')
    ];
    await tester.pumpWidget(MaterialApp(
        home: KinetixTheme(
            child: MediaQuery(
                data: const MediaQueryData(textScaler: TextScaler.linear(2)),
                child: Directionality(
                    textDirection: TextDirection.rtl,
                    child: StatefulBuilder(
                        builder: (context, setState) => KinetixTimeSlotPicker(
                            label: 'Visit',
                            timeZoneLabel: 'UTC supplied',
                            slots: slots,
                            value: value,
                            onChanged: (x) => setState(() {
                                  value = x;
                                  calls++;
                                }))))))));
    await tester.tap(find.textContaining('09:00'));
    await tester.pump();
    expect(value, 'a');
    expect(calls, 1);
    expect(find.textContaining('Taken'), findsOneWidget);
    expect(tester.takeException(), isNull);
    semantics.dispose();
  });
  testWidgets('timeline status is visible independent of color',
      (tester) async {
    await tester.pumpWidget(const MaterialApp(
        home: KinetixTheme(
            child: KinetixTimeline(items: [
      KinetixTimelineItem('Review', status: KinetixTimelineStatus.current),
      KinetixTimelineItem('Optional', status: KinetixTimelineStatus.skipped)
    ]))));
    expect(find.text('Current'), findsOneWidget);
    expect(find.text('Skipped'), findsOneWidget);
  });
}
