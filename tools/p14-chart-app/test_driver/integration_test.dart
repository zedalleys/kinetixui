import 'dart:io';
import 'dart:convert';
import 'package:integration_test/integration_test_driver_extended.dart';

Future<void> main() async {
  final out = Platform.environment['P14_RUN_DIR']!;
  await Directory(out).create(recursive: true);
  await integrationDriver(onScreenshot: (name, bytes, [args]) async {
    final f = File('$out/$name.png');
    if (await f.exists()) throw StateError('Refuse overwrite');
    await f.writeAsBytes(bytes);
    if (name.endsWith('rtl-dark-large')) {
      final result = await Process.run('python3', [
        Platform.environment['P14_OS_CAPTURE']!,
        Platform.environment['P14_DEVICE']!,
        out,
        name
      ]);
      await File('$out/$name-os-callback.json').writeAsString(jsonEncode({
        'exitCode': result.exitCode,
        'stdout': result.stdout,
        'stderr': result.stderr
      }));
      if (result.exitCode != 0)
        throw StateError('Actual live fixture OS capture failed');
    }
    return true;
  }, responseDataCallback: (data) async {
    final f = File('$out/response.json');
    if (await f.exists()) throw StateError('Refuse overwrite');
    await f.writeAsString(jsonEncode(data));
  });
}
