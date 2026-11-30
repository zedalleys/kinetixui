import { Component, signal } from '@angular/core';
import { KxFileUpload, KxButton, type KxUploadFile } from '../../src/public-api';
@Component({selector:'kx-reference',imports:[KxFileUpload,KxButton],template:`
<main><h1>Generic file selection acceptance</h1><button kxButton id="outside" (click)="noop()">Outside</button>
<section id="primary" aria-label="Controlled file selection"><kx-file-upload [files]="files()" [label]="label()" [multiple]="multiple()" [disabled]="disabled()" [accept]="'.txt,.pdf'" [retryable]="true" [error]="error()" helperText="Synthetic files only. Selection does not upload." (filesSelected)="pick($event)" (remove)="remove($event)" (retry)="retry($event)" /></section>
@for (fixture of fixtures;track fixture.label) { <section class="industry" [attr.aria-label]="fixture.label"><h2>{{fixture.label}}</h2><kx-file-upload [label]="fixture.label" [files]="fixture.files" [removable]="false" [disabled]="true" /></section> }
</main>`})
export class Host {
readonly initial:KxUploadFile[]=[{id:'zero',name:'same.pdf',size:0,context:'Zero-byte record'},{id:'other',name:'same.pdf',context:'Imported record'},{id:'error',name:'مرفق A-0.pdf',size:1,status:'error',error:'Parent supplied failure',context:'Administrative attachment'}];
files=signal<readonly KxUploadFile[]>(this.initial);multiple=signal(true);disabled=signal(false);label=signal('Browse files');error=signal('');policy='reject';removes:string[]=[];retries:string[]=[];selections:File[][]=[];serial=0;
fixtures=[{label:'Government supporting documents',files:[{id:'g',name:'Synthetic permit.pdf',size:0}]},{label:'Education assignment submission',files:[{id:'e',name:'Synthetic assignment.txt',size:32}]},{label:'Finance document attachment',files:[{id:'f',name:'Synthetic statement.pdf'}]},{label:'Enterprise administrative files',files:[{id:'n',name:'Synthetic request.txt',size:1024}]},{label:'Healthcare administration attachments',files:[{id:'h',name:'Synthetic referral.pdf',size:10}]}];
constructor(){(globalThis as any).fileTest={host:this,reset:()=>{this.files.set(this.initial.map(f=>({...f})));this.multiple.set(true);this.disabled.set(false);this.error.set('');this.policy='reject';this.removes=[];this.retries=[];this.selections=[];},snapshot:()=>({removes:this.removes,retries:this.retries,selections:this.selections.map(fs=>fs.map(f=>({name:f.name,size:f.size,type:f.type}))),ids:this.files().map(f=>f.id)})};}
noop(){}
pick(files:File[]){this.selections.push(files);if(this.policy==='accept')this.files.update(v=>[...v,...files.map(f=>({id:`accepted-${++this.serial}`,name:f.name,size:f.size}))]);}
remove(id:string){this.removes.push(id);if(this.policy==='accept')this.files.update(v=>v.filter(f=>f.id!==id));}
retry(id:string){this.retries.push(id);}
}
