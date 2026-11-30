import { Component, signal } from '@angular/core';
import { KxFileUpload, type KxUploadFile } from '../lib/file-upload';
@Component({selector:'kx-usage-file-upload',imports:[KxFileUpload],template:`
<!-- kx-usage:file-upload-demo -->
<kx-file-upload label="Supporting attachments" [multiple]="true" [files]="files()" (filesSelected)="selection($event)" (remove)="remove($event)" />
<!-- /kx-usage:file-upload-demo -->
`})
export class FileUploadDemo {
readonly files=signal<readonly KxUploadFile[]>([{id:'synthetic-zero',name:'Synthetic empty.txt',size:0}]);private id=0;
selection(files:File[]){this.files.update(existing=>[...existing,...files.map(file=>({id:`synthetic-${++this.id}`,name:file.name,size:file.size}))]);}
remove(id:string){this.files.update(files=>files.filter(file=>file.id!==id));}
}
