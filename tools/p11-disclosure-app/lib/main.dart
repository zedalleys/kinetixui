import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(MaterialApp(
    home: KinetixTheme(
        brightness: Brightness.light,
        child: Scaffold(
            appBar: AppBar(title: const Text('P11 synthetic disclosure')),
            body: Padding(
                padding: const EdgeInsets.all(24),
                child: KinetixCollapsible(
                    expanded: true,
                    child: const SizedBox(
                        width: 250,
                        height: 180,
                        child: Text('Supplied مرفق disclosure'))))))));
