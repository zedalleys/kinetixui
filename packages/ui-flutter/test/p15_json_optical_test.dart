import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

Future<Map<String, double>> sample(
  WidgetTester t,
  GlobalKey boundary,
  String name,
  Directory out,
) async {
  final box =
      boundary.currentContext!.findRenderObject()! as RenderRepaintBoundary;
  final rect = t
      .getRect(find.byIcon(Icons.chevron_right))
      .shift(-box.localToGlobal(Offset.zero))
      .deflate(1 / 3);
  final image = await t.runAsync(() => box.toImage(pixelRatio: 3));
  final bytes = await t.runAsync(
    () => image!.toByteData(format: ui.ImageByteFormat.rawRgba),
  );
  final png = await t.runAsync(
    () => image!.toByteData(format: ui.ImageByteFormat.png),
  );
  final file = File('${out.path}/$name.png');
  expect(file.existsSync(), isFalse);
  file.writeAsBytesSync(png!.buffer.asUint8List());
  final points = <Offset>[];
  for (var y = (rect.top * 3).floor(); y < (rect.bottom * 3).ceil(); y++) {
    for (var x = (rect.left * 3).floor(); x < (rect.right * 3).ceil(); x++) {
      if (x >= 0 &&
          y >= 0 &&
          x < image!.width &&
          y < image.height &&
          bytes!.getUint8((y * image.width + x) * 4 + 3) > 32) {
        points.add(Offset(x.toDouble(), y.toDouble()));
      }
    }
  }
  expect(
    points.length,
    greaterThan(30),
    reason: 'P15 actual glyph ink nonvacuity',
  );
  final minX = points.map((p) => p.dx).reduce((a, b) => a < b ? a : b),
      maxX = points.map((p) => p.dx).reduce((a, b) => a > b ? a : b),
      minY = points.map((p) => p.dy).reduce((a, b) => a < b ? a : b),
      maxY = points.map((p) => p.dy).reduce((a, b) => a > b ? a : b);
  expect(maxX - minX, greaterThan(4));
  expect(maxY - minY, greaterThan(4));
  double variance(List<double> values) {
    final mean = values.reduce((a, b) => a + b) / values.length;
    return values.map((v) => (v - mean) * (v - mean)).reduce((a, b) => a + b) /
        values.length;
  }

  final midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
  final result = {
    'pixels': points.length.toDouble(),
    'leftYVariance': variance(
      points.where((p) => p.dx <= midX).map((p) => p.dy).toList(),
    ),
    'rightYVariance': variance(
      points.where((p) => p.dx > midX).map((p) => p.dy).toList(),
    ),
    'topXVariance': variance(
      points.where((p) => p.dy <= midY).map((p) => p.dx).toList(),
    ),
    'bottomXVariance': variance(
      points.where((p) => p.dy > midY).map((p) => p.dx).toList(),
    ),
  };
  image!.dispose();
  debugPrint('P15_OPTICAL $name $result');
  return result;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    File? font;
    final explicit = Platform.environment['P15_MATERIAL_ICONS_FONT'];
    if (explicit != null) {
      font = File(explicit);
    } else {
      var directory = File(Platform.resolvedExecutable).parent;
      while (true) {
        final candidate = File.fromUri(directory.uri.resolve(
            'bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf'));
        if (candidate.existsSync()) {
          font = candidate;
          break;
        }
        final parent = directory.parent;
        if (parent.path == directory.path) {
          break;
        }
        directory = parent;
      }
    }
    if (font == null || !font.existsSync()) {
      throw StateError(
          'Installed SDK MaterialIcons missing; supply P15_MATERIAL_ICONS_FONT, no acquisition performed');
    }
    debugPrint('P15_FONT ${font.path}');
    final data = font.readAsBytesSync();
    final loader = FontLoader('MaterialIcons')
      ..addFont(Future.value(ByteData.sublistView(data)));
    await loader.load();
  });
  for (final direction in [TextDirection.ltr, TextDirection.rtl]) {
    testWidgets('P15 actual optical chevron ${direction.name}', (t) async {
      final out = Directory(
        Platform.environment['P15_ARTIFACTS'] ??
            Directory.systemTemp.createTempSync('p15-json-optical-').path,
      );
      out.createSync(recursive: true);
      final key = GlobalKey();
      final handle = t.ensureSemantics();
      await t.pumpWidget(
        MaterialApp(
          home: Directionality(
            textDirection: direction,
            child: KinetixTheme(
              brightness: Brightness.light,
              child: Center(
                child: SizedBox(
                  width: 260,
                  child: RepaintBoundary(
                    key: key,
                    child: const DefaultTextStyle(
                        style: TextStyle(decoration: TextDecoration.none),
                        child: KinetixJsonViewer(
                          data: {'Value': 1},
                          expandDepth: 0,
                        )),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await t.pumpAndSettle();
      expect(find.bySemanticsLabel(RegExp('Value')), findsNothing);
      final closed = await sample(t, key, '${direction.name}-collapsed', out);
      if (direction == TextDirection.ltr) {
        expect(
          closed['leftYVariance']! - closed['rightYVariance']!,
          greaterThan(.5),
          reason: 'P15 optical collapsed LTR points right',
        );
      } else {
        expect(
          closed['rightYVariance']! - closed['leftYVariance']!,
          greaterThan(.5),
          reason: 'P15 optical collapsed RTL points left',
        );
      }
      await t.tap(find.byIcon(Icons.chevron_right));
      await t.pumpAndSettle();
      expect(find.text('1'), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp('Value')), findsOneWidget);
      final open = await sample(t, key, '${direction.name}-expanded', out);
      expect(
        open['topXVariance']! - open['bottomXVariance']!,
        greaterThan(.5),
        reason:
            'P15 actual expanded chevron must paint DOWN in ${direction.name}',
      );
      await t.pumpWidget(const SizedBox());
      handle.dispose();
      expect(t.takeException(), isNull);
    });
  }
}
