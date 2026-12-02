import 'package:flutter/material.dart';

import 'app_text.dart';
import 'theme.dart';

enum KinetixFileStatus { pending, uploading, done, error }

class KinetixFileItem {
  const KinetixFileItem(
      {required this.name,
      this.id,
      this.sizeBytes,
      this.status = KinetixFileStatus.pending,
      this.detail});

  final String name;

  /// Optional product-owned identity. Never inferred from filename or position.
  /// Omitted IDs retain identity only while the same item object is supplied.
  final String? id;

  /// Supplied byte count. Null is unknown, zero is known; policy stays external.
  /// JSON-safe integers 0..9007199254740991 are supported.
  final int? sizeBytes;

  String? get sizeLabel {
    final bytes = sizeBytes;
    if (bytes == null) return null;
    if (bytes < 0 || bytes > 9007199254740991) return 'Invalid size';
    const units = ['B', 'KB', 'MB', 'GB'];
    var value = bytes.toDouble();
    var unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit++;
    }
    return '${unit == 0 ? bytes.toString() : value.toStringAsFixed(value < 10 ? 1 : 0)} ${units[unit]}';
  }

  final KinetixFileStatus status;
  final String? detail;
}

/// Mirrors `packages/ui/src/components/file-upload.tsx`. Presentational
/// only (same as the source and the other ports): it reports "browse"
/// intent via `onBrowse` and renders whatever `files` you hand back. The
/// drop zone is a large tap target — wire `onBrowse` to a file-picker
/// plugin yourself.
class KinetixFileUpload extends StatelessWidget {
  const KinetixFileUpload({
    super.key,
    this.files = const [],
    this.prompt = 'Tap to choose files',
    required this.onBrowse,
    this.onRemove,
  });

  final List<KinetixFileItem> files;
  final String prompt;
  final VoidCallback onBrowse;
  final void Function(KinetixFileItem item)? onRemove;

  IconData _icon(KinetixFileStatus s) => switch (s) {
        KinetixFileStatus.pending => Icons.insert_drive_file_outlined,
        KinetixFileStatus.uploading => Icons.upload_outlined,
        KinetixFileStatus.done => Icons.check_circle_outline,
        KinetixFileStatus.error => Icons.error_outline,
      };

  @override
  Widget build(BuildContext context) {
    final c = KinetixTheme.of(context);
    final ids = <String>{};
    for (final file in files) {
      if (file.id != null && !ids.add(file.id!)) {
        throw ArgumentError.value(
            file.id, 'files', 'Duplicate supplied file ID');
      }
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          button: true,
          enabled: true,
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              onTap: onBrowse,
              borderRadius: BorderRadius.circular(8),
              focusColor: c.ring.withValues(alpha: 0.2),
              child: DottedBorderBox(
                color: c.border,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 32),
                  child: Column(
                    children: [
                      Icon(Icons.upload_file_outlined,
                          size: 28, color: c.mutedForeground),
                      const SizedBox(height: 8),
                      Text(prompt,
                          style: AppText.bodyMd
                              .copyWith(color: c.mutedForeground)),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        for (final file in files) ...[
          const SizedBox(height: 12),
          Container(
            key: file.id == null ? ObjectKey(file) : ValueKey(file.id),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: c.background,
              borderRadius: BorderRadius.circular(6),
              border: Border.all(color: c.border, width: 1),
            ),
            child: Row(
              children: [
                Icon(
                  _icon(file.status),
                  size: 16,
                  color: switch (file.status) {
                    KinetixFileStatus.done => c.success,
                    KinetixFileStatus.error => c.destructive,
                    _ => c.mutedForeground,
                  },
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        file.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppText.bodyMd.copyWith(color: c.foreground),
                      ),
                      if (file.sizeLabel != null)
                        Text(file.sizeLabel!,
                            textDirection: TextDirection.ltr,
                            style: AppText.bodySm
                                .copyWith(color: c.mutedForeground)),
                      if (file.detail != null)
                        Text(file.detail!,
                            style: AppText.bodySm
                                .copyWith(color: c.mutedForeground)),
                    ],
                  ),
                ),
                if (onRemove != null)
                  Semantics(
                    label:
                        'Remove ${file.name}${file.id == null ? '' : ' (${file.id})'}',
                    button: true,
                    enabled: true,
                    onTap: () => onRemove!(file),
                    excludeSemantics: true,
                    child: IconButton(
                      tooltip:
                          'Remove ${file.name}${file.id == null ? '' : ' (${file.id})'}',
                      onPressed: () => onRemove!(file),
                      iconSize: 16,
                      color: c.mutedForeground,
                      focusColor: c.ring.withValues(alpha: 0.2),
                      icon: const Icon(Icons.close),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

/// A 1px dashed rounded border box (Flutter has no dashed `Border`).
class DottedBorderBox extends StatelessWidget {
  const DottedBorderBox({super.key, required this.color, required this.child});

  final Color color;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      painter: _DashedRectPainter(color),
      child: SizedBox(width: double.infinity, child: child),
    );
  }
}

class _DashedRectPainter extends CustomPainter {
  _DashedRectPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    final rrect = RRect.fromRectAndRadius(
      Offset.zero & size,
      const Radius.circular(8),
    );
    final path = Path()..addRRect(rrect);
    const double dash = 6;
    const double gap = 4;
    for (final metric in path.computeMetrics()) {
      double distance = 0;
      while (distance < metric.length) {
        canvas.drawPath(
          metric.extractPath(distance, distance + dash),
          paint,
        );
        distance += dash + gap;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedRectPainter oldDelegate) =>
      oldDelegate.color != color;
}
