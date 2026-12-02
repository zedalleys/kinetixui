import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
void main(){
 testWidgets('P12 Popover Escape dismisses and restores surviving invoker focus',(t) async {
  final anchor=FocusNode(), inside=FocusNode();var visible=false;late StateSetter update;var dismisses=0;
  await t.pumpWidget(MaterialApp(home:KinetixTheme(brightness:Brightness.light,child:Scaffold(body:StatefulBuilder(builder:(c,set){update=set;return KinetixPopover(visible:visible,onDismiss:(){dismisses++;set(()=>visible=false);},anchor:TextButton(focusNode:anchor,onPressed:()=>set(()=>visible=true),child:const Text('Open synthetic details')),child:TextButton(focusNode:inside,onPressed:(){},child:const Text('Inside action')));})) )));
  anchor.requestFocus();await t.pump();await t.sendKeyEvent(LogicalKeyboardKey.enter);await t.pumpAndSettle();expect(find.text('Inside action'),findsOneWidget);
  inside.requestFocus();await t.pump();await t.sendKeyEvent(LogicalKeyboardKey.escape);await t.pumpAndSettle();
  expect(dismisses,1);expect(find.text('Inside action'),findsNothing);
  expect(anchor.hasFocus,isTrue,reason:'P12-popover-dismiss-restores-surviving-invoker');
  update(()=>visible=true);await t.pumpAndSettle();update(()=>visible=false);await t.pumpAndSettle();
  await t.pumpWidget(const SizedBox());anchor.dispose();inside.dispose();
 });
}
