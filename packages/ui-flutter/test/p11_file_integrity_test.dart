import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
import 'p10_parity_test.dart' as p10;
void main(){
 testWidgets('P11 accepted record focus follows exact record through reorder',(t)async{
 const first=KinetixFileItem(name:'duplicate.txt',detail:'First record');
 const second=KinetixFileItem(name:'duplicate.txt',detail:'Second record');
 var files=<KinetixFileItem>[first,second];KinetixFileItem? removed;late StateSetter update;
 await t.pumpWidget(p10.host(StatefulBuilder(builder:(context,set){update=set;return KinetixFileUpload(files:files,onBrowse:(){},onRemove:(item)=>removed=item);}))); 
 await t.sendKeyEvent(LogicalKeyboardKey.tab);await t.sendKeyEvent(LogicalKeyboardKey.tab);await t.pump();
 update(()=>files=[second,first]);await t.pump();
 await t.sendKeyEvent(LogicalKeyboardKey.enter);await t.pump();
 expect(identical(removed,first),isTrue,reason:'P11-file-focused-record-must-survive-parent-reorder');
 expect(find.text('duplicate.txt'),findsNWidgets(2),reason:'parent rejection remains authoritative');
 });
}
