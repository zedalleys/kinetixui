import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(MaterialApp(
    home: KinetixTheme(
        brightness: Brightness.light,
        child: Scaffold(
            appBar: AppBar(title: const Text('P11 synthetic virtual')),
            body: Padding(
                padding: const EdgeInsets.all(24),
                child: KinetixVirtualList<int>(
                    items: List.generate(1000, (i) => i),
                    itemKey: ValueKey.new,
                    itemExtent: 48,
                    itemBuilder: (c, id, i) => Text('Synthetic $id')))))));
