import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';

void main() => runApp(const P9MessageApp());

class P9MessageApp extends StatefulWidget {
  const P9MessageApp({super.key});
  @override
  State<P9MessageApp> createState() => _State();
}

class _State extends State<P9MessageApp> {
  bool rtl = false,
      dark = false,
      large = false,
      reduced = false,
      visible = true;
  KinetixMessageStatus status = KinetixMessageStatus.read;
  @override
  Widget build(BuildContext context) => MaterialApp(
    theme: ThemeData(brightness: dark ? Brightness.dark : Brightness.light),
    home: Directionality(
      textDirection: rtl ? TextDirection.rtl : TextDirection.ltr,
      child: MediaQuery(
        data: MediaQueryData(
          disableAnimations: reduced,
          textScaler: TextScaler.linear(large ? 2 : 1),
        ),
        child: KinetixTheme(
          brightness: dark ? Brightness.dark : Brightness.light,
          child: Builder(
            builder: (context) => Scaffold(
              backgroundColor: KinetixTheme.of(context).background,
              appBar: AppBar(title: const Text('P9 synthetic MessageBubble')),
              body: ListView(
                padding: const EdgeInsets.all(24),
                children: [
                  if (visible) ...[
                    KinetixMessageBubble(
                      'Synthetic LATIN-000 / رسالة إدارية\nSupplied content only.',
                      variant: KinetixMessageVariant.sent,
                      status: status,
                      grouped: true,
                      timestamp: 'Supplied 2026-12-01 12:34',
                      statusLabels: rtl
                          ? const {
                              KinetixMessageStatus.sent: 'تم الإرسال',
                              KinetixMessageStatus.delivered: 'تم التسليم',
                              KinetixMessageStatus.read: 'تمت القراءة',
                            }
                          : const {},
                    ),
                    const SizedBox(height: 24),
                    const KinetixMessageBubble(
                      'Received synthetic message',
                      timestamp: '12:34',
                      grouped: true,
                    ),
                  ],
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final s in KinetixMessageStatus.values)
                        TextButton(
                          onPressed: () => setState(() => status = s),
                          child: Text(s.name),
                        ),
                    ],
                  ),
                  SwitchListTile(
                    title: const Text('RTL'),
                    value: rtl,
                    onChanged: (v) => setState(() => rtl = v),
                  ),
                  SwitchListTile(
                    title: const Text('Dark'),
                    value: dark,
                    onChanged: (v) => setState(() => dark = v),
                  ),
                  SwitchListTile(
                    title: const Text('200% text'),
                    value: large,
                    onChanged: (v) => setState(() => large = v),
                  ),
                  SwitchListTile(
                    title: const Text('Reduced motion'),
                    value: reduced,
                    onChanged: (v) => setState(() => reduced = v),
                  ),
                  SwitchListTile(
                    title: const Text('Mounted'),
                    value: visible,
                    onChanged: (v) => setState(() => visible = v),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
