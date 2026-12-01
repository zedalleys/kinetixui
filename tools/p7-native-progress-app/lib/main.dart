import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(const P7App());

class P7App extends StatefulWidget {
  const P7App({super.key});
  @override
  State<P7App> createState() => _State();
}

class _State extends State<P7App> {
  double value = 25;
  bool rtl = false, reduced = false, dark = false, large = false;
  @override
  Widget build(BuildContext context) => MaterialApp(
      home: Directionality(
          textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
          child: MediaQuery(
              data: MediaQueryData(
                  disableAnimations: reduced,
                  textScaler: TextScaler.linear(large ? 2 : 1)),
              child: KinetixTheme(
                  brightness: dark ? Brightness.dark : Brightness.light,
                  child: Scaffold(
                      appBar:
                          AppBar(title: const Text('P7 synthetic Progress')),
                      body: ListView(
                          padding: const EdgeInsets.all(24),
                          children: [
                            const Text(
                                'Synthetic supplied percentage only. No upload or reservation. Indeterminate mode is not part of this contract.'),
                            const SizedBox(height: 24),
                            KinetixProgress(
                                value: value,
                                semanticLabel: 'Synthetic upload'),
                            const SizedBox(height: 24),
                            Wrap(spacing: 8, children: [
                              for (final v in [0.0, 25.0, 42.5, 75.0, 100.0])
                                TextButton(
                                    onPressed: () => setState(() => value = v),
                                    child: Text('$v%')),
                              TextButton(
                                  onPressed: () =>
                                      setState(() => value = double.nan),
                                  child: const Text('Unavailable'))
                            ]),
                            SwitchListTile(
                                title: const Text('RTL'),
                                value: rtl,
                                onChanged: (v) => setState(() => rtl = v)),
                            SwitchListTile(
                                title: const Text('Reduced motion'),
                                value: reduced,
                                onChanged: (v) => setState(() => reduced = v)),
                            SwitchListTile(
                                title: const Text('Dark'),
                                value: dark,
                                onChanged: (v) => setState(() => dark = v)),
                            SwitchListTile(
                                title: const Text('200% text'),
                                value: large,
                                onChanged: (v) => setState(() => large = v))
                          ]))))));
}
