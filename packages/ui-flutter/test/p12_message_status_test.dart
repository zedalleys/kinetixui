import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
Widget host(Widget child) => MaterialApp(home:KinetixTheme(brightness:Brightness.light,child:Scaffold(body:child)));
void main(){
 testWidgets('P12 every supplied sent message delivery status has distinct semantic words',(t) async {
  final semantics=t.ensureSemantics();
  for(final status in KinetixMessageStatus.values){
   await t.pumpWidget(host(KinetixMessageBubble('Synthetic message',variant:KinetixMessageVariant.sent,status:status)));
   final word=switch(status){KinetixMessageStatus.sent=>'Sent',KinetixMessageStatus.delivered=>'Delivered',KinetixMessageStatus.read=>'Read'};
   expect(find.bySemanticsLabel(word),findsOneWidget,reason:'P12-message-distinct-delivery-words');
  }
  semantics.dispose();
 });
}
