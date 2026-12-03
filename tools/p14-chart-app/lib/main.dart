import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final semantics = WidgetsBinding.instance.ensureSemantics();
  assert(semantics.toString().isNotEmpty);
  runApp(MaterialApp(
      theme: ThemeData.dark(),
      home: Directionality(
          textDirection: TextDirection.rtl,
          child: MediaQuery(
              data: const MediaQueryData(textScaler: TextScaler.linear(2)),
              child: KinetixTheme(
                  brightness: Brightness.dark,
                  child: Scaffold(
                      appBar: AppBar(title: const Text('مخطط اصطناعي P14')),
                      body: const Padding(
                          padding: EdgeInsets.all(16),
                          child: KinetixChart([
                            KinetixChartPoint(
                                label: 'Synthetic zero', value: 0),
                            KinetixChartPoint(
                                label: 'Synthetic positive', value: 10),
                            KinetixChartPoint(
                                label: 'Synthetic negative', value: -3)
                          ], semanticLabel: 'مخطط'))))))));
}
