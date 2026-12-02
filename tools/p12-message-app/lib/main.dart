import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(MaterialApp(
    home: KinetixTheme(
        brightness: Brightness.light,
        child: Scaffold(
            appBar: AppBar(title: const Text('P11 synthetic popover')),
            body: Padding(
                padding: const EdgeInsets.all(24),
                child: KinetixPopover(
                    visible: true,
                    onDismiss: () {},
                    anchor: TextButton(
                        onPressed: () {}, child: const Text('Anchor')),
                    child: const Text('Supplied مرفق popover')))))));
