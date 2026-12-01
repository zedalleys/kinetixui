import 'dart:io';
import 'package:integration_test/integration_test_driver.dart';

Future<void> main() async {
  await integrationDriver(responseDataCallback: (data) async {
    final dir = Directory(Platform.environment['P10_SCREENSHOT_DIR']!);
    await dir.create(recursive: true);
    for (final raw in (data?['screenshots'] as List<dynamic>? ?? <dynamic>[])) {
      final shot = raw as Map<String, dynamic>;
      await File('${dir.path}/${shot['screenshotName']}.png')
          .writeAsBytes((shot['bytes'] as List<dynamic>).cast<int>());
    }
    await writeResponseData(data);
  });
}
