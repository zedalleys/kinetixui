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
                    appBar: AppBar(title: const Text('P10 synthetic file')),
                    body: Padding(
                        padding: const EdgeInsets.all(24),
                        child: KinetixFileUpload(
                            prompt: 'Choose synthetic files',
                            files: const [
                              KinetixFileItem(
                                  name: 'synthetic-LATIN-مرفق.txt',
                                  detail: 'Supplied error remains',
                                  status: KinetixFileStatus.error)
                            ],
                            onBrowse: () {},
                            onRemove: (_) {}))))))));
