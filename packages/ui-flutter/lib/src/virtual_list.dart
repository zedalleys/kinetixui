import 'package:flutter/widgets.dart';

/// Mirrors `packages/ui/src/components/virtual-list.tsx`: a windowed-rendering
/// primitive. Like `KinetixVirtualList` on Compose (`LazyColumn`) and SwiftUI
/// (`List`), this maps cleanly onto a native mechanism — `ListView.builder`
/// already only builds the children near the visible viewport, so there's no
/// manual scroll-offset math to port and no fixed-row-height restriction.
class KinetixVirtualList<T> extends StatelessWidget {
  const KinetixVirtualList({
    super.key,
    required this.items,
    required this.itemBuilder,
    this.itemExtent,
    this.itemKey,
  });

  final List<T> items;
  final Widget Function(BuildContext context, T item, int index) itemBuilder;

  /// Fixed row height, forwarded to `ListView.builder`'s `itemExtent` when
  /// known — lets Flutter skip measuring every row up front.
  final double? itemExtent;

  /// Stable caller-owned identity, independent of display text or list position.
  /// Supply this when items can reorder and rows retain state or keyboard focus.
  /// Keys must be unique across [items]. Omitting it preserves the existing
  /// positional behavior; it does not create stable business identity.
  final Key Function(T item)? itemKey;

  @override
  Widget build(BuildContext context) {
    final keyFor = itemKey;
    final keys = keyFor == null
        ? null
        : items.map(keyFor).toList(growable: false);
    final indices = <Key, int>{};
    if (keys != null) {
      for (var index = 0; index < keys.length; index++) {
        if (indices.containsKey(keys[index])) {
          throw ArgumentError(
            'KinetixVirtualList itemKey must return unique keys.',
          );
        }
        indices[keys[index]] = index;
      }
    }
    return ListView.builder(
      itemCount: items.length,
      itemExtent: itemExtent,
      findChildIndexCallback: keys == null ? null : (key) => indices[key],
      itemBuilder: (context, index) {
        final child = itemBuilder(context, items[index], index);
        return keys == null
            ? child
            : KeyedSubtree(key: keys[index], child: child);
      },
    );
  }
}
