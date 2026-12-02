import 'dart:io';
import 'dart:convert';
import 'package:integration_test/integration_test_driver_extended.dart';

Future<void> main() async {
  final env = Platform.environment;
  final dir = Directory(env['P11_RUN_DIR']!);
  await dir.create(recursive: true);
  var observed = false;
  var accepted = false;
  await integrationDriver(onScreenshot: (String name, List<int> bytes,
      [Map<String, Object?>? args]) async {
    if (observed) return accepted;
    observed = true;
    final screenshot = File('${dir.path}/during-os-$name.png');
    if (await screenshot.exists()) throw StateError('Refuse overwrite');
    await screenshot.writeAsBytes(bytes);
    final result = await Process.run('python3', [
      env['P12_RECORDER']!,
      'run',
      '--root',
      '${env['P12_EVIDENCE_ROOT']!}/runs',
      '--cwd',
      env['P12_SOURCE_CWD']!,
      '--source-cwd',
      env['P12_SOURCE_CWD']!,
      '--classification',
      'os-during-native-screenshot',
      '--',
      'python3',
      '${env['P12_EVIDENCE_ROOT']!}/tools/timeout.py',
      '25',
      env['P12_ADB']!,
      '-s',
      env['P12_SERIAL']!,
      'exec-out',
      'uiautomator',
      'dump',
      '/dev/tty'
    ]);
    final receipt = jsonDecode(result.stdout as String) as Map<String, dynamic>;
    final xml =
        await File('${receipt['runDirectory']}/stdout.log').readAsString();
    accepted = result.exitCode == 0 &&
        xml.contains('package="com.example.kinetix_p12_message"') &&
        xml.contains('تم التسليم');
    await File('${dir.path}/os-callback.json').writeAsString(jsonEncode({
      'observedAt': DateTime.now().toUtc().toIso8601String(),
      'screenshot': name,
      'execution': receipt,
      'actualPackageRequired': 'com.example.kinetix_p12_message',
      'localizedDeliveryRequired': 'تم التسليم',
      'accepted': accepted,
      'scope':
          'OS hierarchy while screenshot callback owns live synthetic fixture; no ATspeech'
    }));
    return accepted;
  }, responseDataCallback: (data) async {
    final response = File('${dir.path}/response.json');
    if (await response.exists()) throw StateError('Refuse overwrite');
    await response.writeAsString(jsonEncode(data));
  });
}
