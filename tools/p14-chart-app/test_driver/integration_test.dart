import 'dart:io';
import 'dart:convert';
import 'package:integration_test/integration_test_driver.dart';

Future<void> main() async {
  await integrationDriver(responseDataCallback: (data) async {
    final dir = Directory(Platform.environment['P11_RUN_DIR']!);
    await dir.create(recursive: true);
    final response = File('${dir.path}/response.json');
    if (await response.exists()) throw StateError('Refuse overwrite');
    await response.writeAsString(jsonEncode(data));
    for (final raw in (data?['screenshots'] as List<dynamic>? ?? <dynamic>[])) {
      final shot = raw as Map<String, dynamic>;
      await File('${dir.path}/${shot['screenshotName']}.png')
          .writeAsBytes((shot['bytes'] as List<dynamic>).cast<int>());
    }
  });
}
