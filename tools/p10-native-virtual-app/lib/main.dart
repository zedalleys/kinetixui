import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(MaterialApp(
    theme: ThemeData(brightness: Brightness.dark),
    home: Directionality(
        textDirection: TextDirection.rtl,
        child: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(2)),
            child: KinetixTheme(
                brightness: Brightness.dark,
                child: Scaffold(
                    backgroundColor: KinetixColors.dark.background,
                    appBar: AppBar(title: const Text('P10 synthetic virtual')),
                    body: Padding(
                        padding: const EdgeInsets.all(24),
                        child: KinetixVirtualList<String>(
                            items: const [
                              'إجراء LATIN-000',
                              'Long synthetic supplied content',
                              'Record 0'
                            ],
                            itemKey: ValueKey.new,
                            itemBuilder: (c, id, i) => Padding(
                                padding: const EdgeInsets.all(8),
                                child: Text(id))))))))));
