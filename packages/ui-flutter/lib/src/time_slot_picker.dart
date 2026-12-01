import 'package:flutter/material.dart';
import 'theme.dart';
import 'app_text.dart';

class KinetixTimeSlot {
  const KinetixTimeSlot(
      {required this.value,
      required this.label,
      this.unavailable = false,
      this.unavailableReason,
      this.note});
  final String value, label;
  final bool unavailable;
  final String? unavailableReason, note;
}

/// Controlled radio-equivalent selection. Supplied time labels are never converted.
class KinetixTimeSlotPicker extends StatelessWidget {
  const KinetixTimeSlotPicker(
      {super.key,
      required this.label,
      required this.timeZoneLabel,
      required this.slots,
      required this.value,
      required this.onChanged,
      this.loadingMessage,
      this.errorMessage,
      this.emptyMessage = 'No times are available.',
      this.unavailableLabel = 'Unavailable'});
  final String label, timeZoneLabel, emptyMessage, unavailableLabel;
  final List<KinetixTimeSlot> slots;
  final String? value, loadingMessage, errorMessage;
  final ValueChanged<String> onChanged;
  @override
  Widget build(BuildContext context) {
    final c = KinetixTheme.of(context);
    return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(label, style: AppText.labelMd.copyWith(color: c.foreground)),
          Text(timeZoneLabel,
              style: AppText.bodySm.copyWith(color: c.mutedForeground)),
          if (loadingMessage != null)
            Semantics(liveRegion: true, child: Text(loadingMessage!)),
          if (errorMessage != null)
            Semantics(liveRegion: true, child: Text(errorMessage!)),
          if (slots.isEmpty) Text(emptyMessage),
          for (final slot in slots)
            Builder(
                key: ValueKey(slot.value),
                builder: (context) {
                  final enabled = !slot.unavailable &&
                      loadingMessage == null &&
                      errorMessage == null;
                  final text = slot.label +
                      (slot.unavailable
                          ? ' — $unavailableLabel${slot.unavailableReason == null ? '' : ': ${slot.unavailableReason}'}'
                          : slot.note == null
                              ? ''
                              : ' — ${slot.note}');
                  return Semantics(
                      onTap: enabled ? () => onChanged(slot.value) : null,
                      checked: value == slot.value,
                      inMutuallyExclusiveGroup: true,
                      enabled: enabled,
                      label: text,
                      child: ExcludeSemantics(
                          child: TextButton(
                              onPressed:
                                  enabled ? () => onChanged(slot.value) : null,
                              style: TextButton.styleFrom(
                                  minimumSize: const Size(48, 48),
                                  foregroundColor: c.foreground),
                              child: Align(
                                  widthFactor: 1,
                                  heightFactor: 1,
                                  alignment: AlignmentDirectional.centerStart,
                                  child: Text(
                                      '${value == slot.value ? '✓' : '○'} $text',
                                      style: AppText.bodyMd)))));
                }),
        ]);
  }
}
