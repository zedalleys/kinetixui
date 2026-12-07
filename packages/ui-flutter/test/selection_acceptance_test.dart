import 'dart:convert';
import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
import 'package:kinetix_ui/src/kinetix_selection_indicator.dart';
import 'selection_indicator_test.dart' as existing;

Rect target(WidgetTester tester,int index) {
 final r=tester.renderObject<KinetixSelectionIndicatorRender>(find.byType(KinetixSelectionIndicator));
 var child=r.firstChild!;for(var i=0;i<index;i++) {child=r.childAfter(child)!;}
 return (child.parentData! as FlexParentData).offset & child.size;
}
void near(Rect actual,Rect expected) {
 expect(actual.left,closeTo(expected.left,0.01));expect(actual.width,closeTo(expected.width,0.01));
}
void main(){
 for(final tabs in [false,true]) {
 final family=tabs?'Tabs':'SegmentedControl';
 testWidgets('$family sampled forward/reverse duration and final geometry',(tester) async {
  final h=await existing.pumpList(tester,tabs:tabs);final samples=<Map<String,Object>>[];
  for(final selected in [2,0]) {
   final start=existing.painted(tester);h.selected.value=selected;await tester.pump();near(existing.painted(tester),start);
   final destination=target(tester,selected);var intermediate=0;double previous=existing.painted(tester).left;
   final direction=(destination.left-start.left).sign;
   for(var frame=1;frame<=16;frame++) {
    await tester.pump(const Duration(milliseconds:20));final rect=existing.painted(tester);
    final fraction=(frame*20/KinetixDuration.base.inMilliseconds).clamp(0.0,1.0);
    near(rect,Rect.lerp(start,destination,KinetixEasing.emphasized.transform(fraction))!);
    if((rect.left-start.left).abs()>0.01&&(rect.left-destination.left).abs()>0.01)intermediate++;
    expect((rect.left-previous)*direction,greaterThanOrEqualTo(-0.01),reason:'actual trajectory direction');previous=rect.left;
    samples.add({'selection':selected,'milliseconds':frame*20,'x':rect.left,'width':rect.width,'destinationX':destination.left});
   }
   expect(intermediate,greaterThan(2),reason:'non-vacuous changing runtime samples');near(existing.painted(tester),destination);
  }
  debugPrint('M615_MOTION ${jsonEncode({'family':family,'samples':samples})}');
 });
 testWidgets('$family interruption retains current painted position',(tester) async {
  final h=await existing.pumpList(tester,tabs:tabs);h.selected.value=2;await tester.pump();await tester.pump(const Duration(milliseconds:65));
  final mid=existing.painted(tester);h.selected.value=1;await tester.pump();near(existing.painted(tester),mid);
  await tester.pump(const Duration(milliseconds:320));near(existing.painted(tester),target(tester,1));
  h.selected.value=0;await tester.pump();await tester.pump(const Duration(milliseconds:35));
  final back=existing.painted(tester);h.selected.value=2;await tester.pump();near(existing.painted(tester),back);
  await tester.pump(const Duration(milliseconds:320));near(existing.painted(tester),target(tester,2));
 });
 testWidgets('$family live reduced-motion change and real reverse selection',(tester) async {
  final h=await existing.pumpList(tester,tabs:tabs);h.selected.value=2;await tester.pump();await tester.pump(const Duration(milliseconds:65));
  expect(existing.painted(tester),isNot(target(tester,2)));
  h.reduced.value=true;await tester.pump();near(existing.painted(tester),target(tester,2));
  h.selected.value=0;await tester.pump();near(existing.painted(tester),target(tester,0));
  await tester.pump(const Duration(milliseconds:35));near(existing.painted(tester),target(tester,0));
  h.reduced.value=false;await tester.pump();await tester.pumpWidget(const SizedBox.shrink());await tester.pumpAndSettle();expect(tester.takeException(),isNull);
 });
 }
}
