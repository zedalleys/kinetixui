import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
void main()=>runApp(MaterialApp(home:KinetixTheme(brightness:Brightness.light,child:Scaffold(appBar:AppBar(title:const Text('P10 synthetic virtual')),body:Padding(padding:const EdgeInsets.all(24),child:KinetixVirtualList<String>(items:const['Synthetic record A','Synthetic record B','Synthetic record C'],itemKey:ValueKey.new,itemBuilder:(c,id,i)=>Text(id)))))));
