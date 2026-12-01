import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
Widget host(Widget child,{TextDirection direction=TextDirection.ltr,double scale=1,Brightness brightness=Brightness.light})=>MaterialApp(home:Directionality(textDirection:direction,child:MediaQuery(data:MediaQueryData(textScaler:TextScaler.linear(scale)),child:KinetixTheme(brightness:brightness,child:Scaffold(body:SizedBox(width:300,height:500,child:child))))));
class RowProbe extends StatefulWidget{const RowProbe(this.id,{super.key});final String id;@override State<RowProbe>createState()=>_RowProbeState();}
class _RowProbeState extends State<RowProbe>{int count=0;final node=FocusNode();@override void dispose(){node.dispose();super.dispose();}@override Widget build(BuildContext c)=>TextButton(focusNode:node,onPressed:()=>setState(()=>count++),child:Text('${widget.id}:$count'));}
void main(){
 testWidgets('P10 FileUpload browse is named button and keyboard operable',(t)async{final semantics=t.ensureSemantics();var calls=0;await t.pumpWidget(host(KinetixFileUpload(onBrowse:()=>calls++,prompt:'Choose synthetic files')));final s=t.getSemantics(find.text('Choose synthetic files'));expect(s.getSemanticsData().hasFlag(SemanticsFlag.isButton),isTrue,reason:'P10-file-browse-button-role');await t.sendKeyEvent(LogicalKeyboardKey.tab);await t.pump();await t.sendKeyEvent(LogicalKeyboardKey.enter);await t.pump();expect(calls,1,reason:'P10-file-browse-keyboard');await t.sendKeyEvent(LogicalKeyboardKey.space);await t.pump();expect(calls,2);semantics.dispose();});
 testWidgets('P10 VirtualList keyed row state survives parent reorder',(t)async{final items=ValueNotifier<List<String>>(['a','b','c']);await t.pumpWidget(host(ValueListenableBuilder<List<String>>(valueListenable:items,builder:(c,v,_)=>KinetixVirtualList<String>(items:v,itemExtent:60,itemBuilder:(c,id,i)=>RowProbe(id,key:ValueKey(id))))));await t.tap(find.text('b:0'));await t.pump();expect(find.text('b:1'),findsOneWidget);items.value=['b','a','c'];await t.pumpAndSettle();expect(find.text('b:1'),findsOneWidget,reason:'P10-virtual-keyed-state');items.dispose();});
}
