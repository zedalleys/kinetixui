import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Widget host(Widget child,
        {TextDirection direction = TextDirection.ltr,
        double scale = 1,
        Brightness brightness = Brightness.light}) =>
    MaterialApp(
        theme: ThemeData(brightness: brightness),
        home: Directionality(
            textDirection: direction,
            child: MediaQuery(
                data: MediaQueryData(textScaler: TextScaler.linear(scale)),
                child: KinetixTheme(
                    brightness: brightness,
                    child: Scaffold(
                        backgroundColor: (brightness == Brightness.dark
                                ? KinetixColors.dark
                                : KinetixColors.light)
                            .background,
                        body: SizedBox(
                            width: 300, height: 500, child: child))))));

class RowProbe extends StatefulWidget {
  const RowProbe(this.id, {super.key});
  final String id;
  @override
  State<RowProbe> createState() => _RowProbeState();
}

class _RowProbeState extends State<RowProbe> {
  int count = 0;
  final node = FocusNode();
  @override
  void dispose() {
    node.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext c) => TextButton(
        focusNode: node,
        onPressed: () => setState(() => count++),
        child: Text('${widget.id}:$count'),
      );
}

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('P10 VirtualList keyed row state survives parent reorder', (
    t,
  ) async {
    final items = ValueNotifier<List<String>>(['a', 'b', 'c']);
    await t.pumpWidget(
      host(
        ValueListenableBuilder<List<String>>(
          valueListenable: items,
          builder: (c, v, _) => KinetixVirtualList<String>(
            items: v,
            itemKey: (id) => ValueKey(id),
            itemExtent: 60,
            itemBuilder: (c, id, i) => RowProbe(id, key: ValueKey(id)),
          ),
        ),
      ),
    );
    await t.tap(find.text('b:0'));
    await t.pump();
    expect(find.text('b:1'), findsOneWidget);
    items.value = ['b', 'a', 'c'];
    await t.pumpAndSettle();
    expect(find.text('b:1'), findsOneWidget, reason: 'P10-virtual-keyed-state');
    items.dispose();
  });
  testWidgets('P10 VirtualList rejects duplicate stable identities', (t) async {
    await t.pumpWidget(
      host(
        KinetixVirtualList<String>(
          items: const ['same', 'same'],
          itemKey: (v) => ValueKey(v),
          itemBuilder: (c, id, i) => Text(id),
        ),
      ),
    );
    expect(
      t.takeException(),
      isArgumentError,
      reason: 'P10-virtual-duplicate-key',
    );
  });
  testWidgets(
    'P10 VirtualList stable focus and updated content after insert remove',
    (t) async {
      final items = ValueNotifier<List<String>>(['a', 'b', 'c']);
      await t.pumpWidget(
        host(
          ValueListenableBuilder<List<String>>(
            valueListenable: items,
            builder: (c, v, _) => KinetixVirtualList<String>(
              items: v,
              itemKey: ValueKey.new,
              itemExtent: 60,
              itemBuilder: (c, id, i) => RowProbe(id),
            ),
          ),
        ),
      );
      final node = t.state<_RowProbeState>(find.byType(RowProbe).at(1)).node;
      node.requestFocus();
      await t.pump();
      items.value = ['new', 'c', 'b', 'a'];
      await t.pumpAndSettle();
      expect(node.hasFocus, isTrue, reason: 'P10-virtual-reorder-focus');
      expect(find.text('new:0'), findsOneWidget);
      items.value = ['b'];
      await t.pumpAndSettle();
      expect(node.hasFocus, isTrue);
      items.value = [];
      await t.pumpAndSettle();
      expect(find.byType(RowProbe), findsNothing);
      expect(t.takeException(), isNull);
      items.dispose();
    },
  );
  testWidgets(
    'P10 VirtualList positional API and indexed semantics remain compatible',
    (t) async {
      await t.pumpWidget(
        host(
          KinetixVirtualList<int>(
            items: const [0, 1, 2],
            itemExtent: 60,
            itemBuilder: (c, id, i) => Text('Record $id'),
          ),
        ),
      );
      expect(find.text('Record 0'), findsOneWidget);
      final list = t.widget<ListView>(find.byType(ListView));
      expect(list.semanticChildCount, 3);
      expect(list.itemExtent, 60);
    },
  );
  testWidgets(
      'P10 native VirtualList reaches first and last items and collection positions',
      (t) async {
    await t.pumpWidget(host(KinetixVirtualList<int>(
        items: List.generate(1000, (i) => i),
        itemKey: ValueKey.new,
        itemExtent: 60,
        itemBuilder: (c, id, i) => Text('Synthetic row $id'))));
    expect(find.text('Synthetic row 0'), findsOneWidget);
    expect(find.text('Synthetic row 999'), findsNothing);
    await t.scrollUntilVisible(find.text('Synthetic row 999'), 3000,
        maxScrolls: 30);
    await t.pumpAndSettle();
    expect(find.text('Synthetic row 999'), findsOneWidget,
        reason: 'P10-virtual-last-reachable');
    final list = t.widget<ListView>(find.byType(ListView));
    expect(list.semanticChildCount, 1000,
        reason: 'P10-virtual-collection-size');
    await t.drag(find.byType(ListView), const Offset(0, 65000));
    await t.pumpAndSettle();
    expect(find.text('Synthetic row 0'), findsOneWidget,
        reason: 'P10-virtual-first-reachable');
  });
  testWidgets('P10 native VirtualList RTL dark 200 screenshot', (t) async {
    await t.pumpWidget(host(
        KinetixVirtualList<String>(
            items: const [
              'إجراء LATIN-000',
              'Long synthetic supplied content',
              'Record 0'
            ],
            itemKey: ValueKey.new,
            itemBuilder: (c, id, i) =>
                Padding(padding: const EdgeInsets.all(8), child: Text(id))),
        direction: TextDirection.rtl,
        scale: 2,
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await binding.convertFlutterSurfaceToImage();
    await t.pumpAndSettle();
    await binding.takeScreenshot('p10-virtual-rtl-dark-200');
  });
}
