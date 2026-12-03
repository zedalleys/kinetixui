import 'dart:io';
import 'dart:convert';
import 'package:integration_test/integration_test_driver.dart';

Future<void> main() async {
  await integrationDriver(responseDataCallback: (data) async {
    final out = Platform.environment['P14_RUN_DIR']!;
    await Directory(out).create(recursive: true);
    final f = File('$out/response.json');
    if (await f.exists()) throw StateError('Refuse overwrite');
    await f.writeAsString(jsonEncode(data));
    for (final raw in (data?['screenshots'] as List<dynamic>? ?? <dynamic>[])) {
      final shot = raw as Map<String, dynamic>;
      final p = File('$out/${shot['screenshotName']}.png');
      if (await p.exists()) throw StateError('Refuse overwrite');
      await p.writeAsBytes((shot['bytes'] as List<dynamic>).cast<int>());
    }
  });
}
