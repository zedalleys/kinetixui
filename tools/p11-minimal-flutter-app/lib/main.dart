import 'package:flutter/material.dart';
void main()=>runApp(const MaterialApp(home:Minimal()));
class Minimal extends StatefulWidget{const Minimal({super.key});@override State<Minimal> createState()=>_Minimal();}
class _Minimal extends State<Minimal>{bool selected=false;int count=0;@override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('P11 minimal Flutter baseline')),body:Column(children:[const Text('Synthetic baseline content'),TextButton(onPressed:()=>setState(()=>count++),child:Text('Activate baseline $count')),CheckboxListTile(title:const Text('Baseline selected state'),value:selected,onChanged:(v)=>setState(()=>selected=v??false)),const Semantics(label:'Baseline progress',child:LinearProgressIndicator(value:.5))]));}
