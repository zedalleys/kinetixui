import 'package:flutter/material.dart';
import 'package:kinetix_ui/kinetix_ui.dart';
void main()=>runApp(MaterialApp(home:KinetixTheme(brightness:Brightness.light,child:Scaffold(appBar:AppBar(title:const Text('P10 synthetic file')),body:Padding(padding:const EdgeInsets.all(24),child:KinetixFileUpload(prompt:'Choose synthetic files',files:const[KinetixFileItem(name:'synthetic.txt',detail:'Supplied error remains',status:KinetixFileStatus.error)],onBrowse:(){},onRemove:(_){}))))));
