import 'dart:io';
import 'dart:ui' show FrameTiming;
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(Widget child,
        {double scale = 1, TextDirection direction = TextDirection.ltr}) =>
    MaterialApp(
        home: Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(textScaler: TextScaler.linear(scale)),
                child: KinetixTheme(
                    brightness: Brightness.light,
                    child: Scaffold(
                        body: SizedBox(
                            width: 320, height: 480, child: child))))));
void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  for (final n in [100, 1000, 10000, 50000]) {
    testWidgets('P11 VirtualList bounded population and timings $n', (t) async {
      final measuredFrames = <FrameTiming>[];
      void observer(List<FrameTiming> values) => measuredFrames.addAll(values);
      await Future<void>.delayed(const Duration(seconds: 2));
      binding.addTimingsCallback(observer);
      addTearDown(() async {
        await Future<void>.delayed(const Duration(seconds: 2));
        binding.removeTimingsCallback(observer);
        binding.reportData ??= <String, dynamic>{};
        binding.reportData!['frames-$n'] = {
          'count': measuredFrames.length,
          'raw': measuredFrames
              .map((f) => {
                    'buildMicros': f.buildDuration.inMicroseconds,
                    'rasterMicros': f.rasterDuration.inMicroseconds,
                    'totalMicros': f.totalSpan.inMicroseconds
                  })
              .toList(),
          'scope':
              'Debug Android emulator whole diagnostic window after2s old-frame flush; no universaldevice guarantee'
        };
        expect(measuredFrames, isNotEmpty,
            reason: 'P11-native-frame-timings-required-$n');
      });
      final observations = <Map<String, Object>>[];
      for (var run = 0; run < 6; run++) {
        await t.pumpWidget(const SizedBox());
        await t.pump();
        final items = List.generate(n, (i) => i);
        var builtRows = 0;
        final before = ProcessInfo.currentRss;
        final timer = Stopwatch()..start();
        Widget list(List<int> values) => KinetixVirtualList<int>(
            items: values,
            itemKey: ValueKey.new,
            itemExtent: 48,
            itemBuilder: (c, id, i) {
              builtRows++;
              return Text('Synthetic row $id', key: ValueKey('row-$id'));
            });
        await t.pumpWidget(host(list(items)));
        timer.stop();
        final initial = timer.elapsedMicroseconds;
        final population = find.byType(Text).evaluate().length;
        final initialBuiltRows = builtRows;
        expect(initialBuiltRows, lessThan(100),
            reason: 'P11-bounded-initial-builder-population-$n');
        expect(population, lessThan(100),
            reason: 'P11-bounded-rendered-population-$n');
        expect(find.text('Synthetic row 0'), findsOneWidget);
        final scroll = t.state<ScrollableState>(find.byType(Scrollable));
        timer.reset();
        timer.start();
        scroll.position.jumpTo(scroll.position.maxScrollExtent);
        await t.pump();
        timer.stop();
        final last = timer.elapsedMicroseconds;
        expect(find.text('Synthetic row ${n - 1}'), findsOneWidget,
            reason: 'P11-last-item-reachable-$n');
        timer.reset();
        timer.start();
        await t.pumpWidget(host(list(items.reversed.toList())));
        timer.stop();
        final update = timer.elapsedMicroseconds;
        final repeated = <int>[];
        for (var cycle = 0; cycle < 4; cycle++) {
          timer.reset();
          timer.start();
          scroll.position
              .jumpTo(cycle.isEven ? 0 : scroll.position.maxScrollExtent);
          await t.pump();
          timer.stop();
          repeated.add(timer.elapsedMicroseconds);
        }
        expect(t.widget<ListView>(find.byType(ListView)).semanticChildCount, n);
        observations.add({
          'run': run,
          'isWarmup': run == 0,
          'initialMicros': initial,
          'lastJumpMicros': last,
          'replaceMicros': update,
          'scrollMicros': repeated,
          'renderedPopulation': population,
          'initialBuiltRows': initialBuiltRows,
          'processRssBefore': before,
          'processRssAfter': ProcessInfo.currentRss,
          'processMaxRss': ProcessInfo.maxRss
        });
      }
      binding.reportData ??= <String, dynamic>{};
      binding.reportData!['performance-$n'] = {
        'environment':
            'Actual debug Android emulator, wall stopwatch and whole-process RSS; no universal device guarantee',
        'count': n,
        'warmup': 1,
        'measuredRuns': 5,
        'viewport': '320x480',
        'itemExtent': 48,
        'keyedMapping': 'O(n) parent rebuild',
        'observations': observations
      };
      expect(observations.length, 6,
          reason: 'P11-complete-raw-performance-series-$n');
      expect(observations.where((x) => x['isWarmup'] == true).length, 1);
    });
  }
  testWidgets(
      'P11 VirtualList empty replacement narrow RTL large text and variable extent',
      (t) async {
    var items = <String>[];
    late StateSetter update;
    await t.pumpWidget(host(StatefulBuilder(builder: (c, set) {
      update = set;
      return KinetixVirtualList<String>(
          items: items,
          itemKey: ValueKey.new,
          itemBuilder: (c, id, i) =>
              Padding(padding: const EdgeInsets.all(8), child: Text(id)));
    }), scale: 2, direction: TextDirection.rtl));
    expect(find.byType(Text), findsNothing);
    update(() => items = [
          'Arabic مرفق LATIN',
          'Long synthetic content wraps within the naturally measured row height'
        ]);
    await t.pumpAndSettle();
    expect(find.text(items.first), findsOneWidget);
    expect(t.takeException(), isNull);
    update(() => items = []);
    await t.pumpAndSettle();
    expect(find.byType(Text), findsNothing);
  });

  testWidgets('P11 native screenshot and scoped rendered content', (t) async {
    await t.pumpWidget(host(
        KinetixVirtualList<int>(
            items: List.generate(1000, (i) => i),
            itemKey: ValueKey.new,
            itemExtent: 48,
            itemBuilder: (c, id, i) => Text('Synthetic $id')),
        direction: TextDirection.rtl));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p11-virtual-rtl');
  });
}
