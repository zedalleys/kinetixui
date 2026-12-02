import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(MaterialApp(
    home: KinetixTheme(
        brightness: Brightness.light,
        child: Scaffold(
            appBar: AppBar(title: const Text('P11 synthetic file')),
            body: Padding(
                padding: const EdgeInsets.all(24),
                child: KinetixFileUpload(files: const [
                  KinetixFileItem(
                      id: 'record-A',
                      name: 'مرفق-LATIN.txt',
                      sizeBytes: 0,
                      detail: 'Supplied error remains',
                      status: KinetixFileStatus.error)
                ], onBrowse: () {}, onRemove: (_) {}))))));
