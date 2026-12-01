import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(const P8App());

class P8App extends StatefulWidget {
  const P8App({super.key});
  @override
  State<P8App> createState() => _State();
}

class _State extends State<P8App> {
  double value = 25;
  bool rtl = false,
      reduced = false,
      dark = false,
      large = false,
      visible = true;
  @override
  Widget build(BuildContext context) => MaterialApp(
      theme: ThemeData(
          brightness: dark ? Brightness.dark : Brightness.light,
          scaffoldBackgroundColor:
              (dark ? KinetixColors.dark : KinetixColors.light).background),
      home: Directionality(
          textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
          child: MediaQuery(
              data: MediaQueryData(
                  disableAnimations: reduced,
                  textScaler: TextScaler.linear(large ? 2 : 1)),
              child: KinetixTheme(
                  brightness: dark ? Brightness.dark : Brightness.light,
                  child: Scaffold(
                      appBar: AppBar(
                          title: const Text('P8 synthetic CircularProgress')),
                      body: ListView(
                          padding: const EdgeInsets.all(24),
                          children: [
                            const Text(
                                'Supplied percentage only. No indeterminate animation or real operation.'),
                            const SizedBox(height: 24),
                            if (visible)
                              Center(
                                  child: KinetixCircularProgress(
                                      value: value,
                                      showValue: true,
                                      semanticLabel:
                                          'Synthetic document processing',
                                      size: 96,
                                      strokeWidth: 8)),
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
                                onChanged: (v) => setState(() => large = v)),
                            SwitchListTile(
                                title: const Text('Mounted'),
                                value: visible,
                                onChanged: (v) => setState(() => visible = v))
                          ]))))));
}
