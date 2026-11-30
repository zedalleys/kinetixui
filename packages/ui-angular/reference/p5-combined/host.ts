import {ChangeDetectionStrategy,Component,signal} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {KxReferenceCode,KxFileUpload,type KxUploadFile} from '../../src/public-api';
@Component({selector:'p5-combined-root',imports:[KxReferenceCode,KxFileUpload],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<h1>Combined component compatibility — synthetic data</h1>
<main><kx-reference-code label="Service reference" value="SYN-P5-001" />
<kx-file-upload label="Supporting files" [multiple]="true" [files]="files()" (filesSelected)="accept($event)" (remove)="remove($event)" /></main>`})
class Host {
 files=signal<readonly KxUploadFile[]>([{id:'synthetic-zero',name:'synthetic-empty.txt',size:0}]);
 private next=0;
 accept(selected:File[]):void{this.files.update(old=>[...old,...selected.map(f=>({id:'synthetic-'+(++this.next),name:f.name,size:f.size}))]);}
 remove(id:string):void{this.files.update(old=>old.filter(f=>f.id!==id));}
}
bootstrapApplication(Host).catch(console.error);
