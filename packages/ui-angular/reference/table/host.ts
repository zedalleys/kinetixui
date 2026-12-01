import { Component, signal } from '@angular/core';
import { KxTable, KxTableContainer, KxTableHeader, KxTableBody, KxTableFooter, KxTableRow, KxTableHead, KxTableCell, KxTableCaption, KxButton, KxBadge, KxAlert } from '../../src/public-api';
export interface TableRowRecord { id:string;reference:string;description:string;date:string;amount:string;status:string; }
export const industries = [
 {id:'finance',caption:'Synthetic transactions',reference:'TRX-001',description:'Supplied transaction',amount:'SAR 0.00',status:'Pending'},
 {id:'government',caption:'Synthetic service applications',reference:'APP-001',description:'Permit application',amount:'Not supplied',status:'Changes requested'},
 {id:'healthcare',caption:'Synthetic administrative records',reference:'ADM-001',description:'Service appointment',amount:'Not supplied',status:'Pending'},
 {id:'education',caption:'Synthetic enrollments',reference:'ENR-001',description:'Course enrollment',amount:'Supplied fee',status:'Under review'},
 {id:'enterprise',caption:'Synthetic procurement records',reference:'REQ-001',description:'Work order',amount:'Supplied total',status:'Awaiting review'},
 {id:'logistics',caption:'Synthetic shipment records',reference:'SHP-001',description:'Inventory movement',amount:'Not supplied',status:'In transit'},
];
export const initialRows:TableRowRecord[] = [
 {id:'a',reference:'REF-A',description:'Repeated label',date:'2026-11-29',amount:'SAR 0.00',status:'Pending'},
 {id:'b',reference:'REF-B',description:'Repeated label',date:'2026-11-29',amount:'Not supplied',status:'Pending'},
 {id:'c',reference:'REF-C',description:'Long supplied description '.repeat(9),date:'2026-11-29',amount:'SAR 12.50',status:'Under review'},
];
/** Product-owned controlled collection example, not a Table data/operation API. */
@Component({selector:'p3-app',imports:[KxTable,KxTableContainer,KxTableHeader,KxTableBody,KxTableFooter,KxTableRow,KxTableHead,KxTableCell,KxTableCaption,KxButton,KxBadge,KxAlert],template:`
<main><h1>Semantic Table acceptance</h1>
<button kxButton id="before" (click)="actions.set(actions()+1)">Before table</button>
<kx-table-container [label]="caption()" data-main-table>
<table kxTable [attr.aria-busy]="state()==='loading' ? true : null">
 <caption kxTableCaption>{{ caption() }}</caption>
 <thead kxTableHeader><tr kxTableRow>
 @for (col of columns(); track col.id) { <th kxTableHead [id]="'col-'+col.id">{{col.label}}</th> }
 </tr></thead>
 <tbody kxTableBody>
 @for (row of rows(); track row.id) { <tr kxTableRow [attr.data-row]="row.id">
  @for(col of columns();track col.id) {
   @if(col.id==='reference') { <th kxTableHead scope="row" [id]="'row-'+row.id" [attr.headers]="'col-reference'"><bdi>{{row.reference}}</bdi></th> }
   @else {<td kxTableCell [attr.data-col]="col.id" [attr.headers]="'row-'+row.id+' col-'+col.id">
    @switch(col.id) {
     @case('description'){ {{row.description}} }
     @case('date'){ <time [attr.datetime]="row.date">{{row.date}}</time> }
     @case('amount'){ <bdi>{{row.amount}}</bdi> }
     @case('status'){ <kx-badge>{{row.status}}</kx-badge> }
     @case('actions'){ <button kxButton size="sm" [attr.data-action]="row.id" [attr.aria-label]="'Details '+row.reference" (click)="details(row.id)">Details</button> <a [href]="'#record-'+row.id">Record <bdi>{{row.reference}}</bdi></a> }
    }
   </td> }
  }
 </tr> }
 @if(rows().length===0 && state()==='ready') { <tr kxTableRow><td kxTableCell [attr.colspan]="columns().length" data-empty>{{emptyMessage()}}</td></tr> }
 </tbody>
 <tfoot kxTableFooter><tr kxTableRow><td kxTableCell [attr.colspan]="columns().length">Supplied rows: {{rows().length}}</td></tr></tfoot>
</table>
</kx-table-container>
@if(state()==='loading') {<p role="status">Loading supplied records</p>}
@if(state()==='error') {<kx-alert variant="destructive">{{error()}}</kx-alert>}
@if(stale()) {<p>Previously supplied records — stale</p>}
<button kxButton id="after" (click)="actions.set(actions()+1)">After table</button>
<p id="intent">Details intent: {{lastIntent()}}</p>
<section aria-label="Synthetic industry examples">
@for (industry of industries;track industry.id) {
<kx-table-container [label]="industry.caption" [attr.data-industry]="industry.id"><table kxTable>
<caption kxTableCaption>{{industry.caption}}</caption><thead kxTableHeader><tr kxTableRow><th kxTableHead>Reference</th><th kxTableHead>Description</th><th kxTableHead>Supplied amount</th><th kxTableHead>Date</th><th kxTableHead>Status</th><th kxTableHead>Action</th></tr></thead>
<tbody kxTableBody><tr kxTableRow><th kxTableHead scope="row">{{industry.reference}}</th><td kxTableCell>{{industry.description}}</td><td kxTableCell>{{industry.amount}}</td><td kxTableCell>2026-11-29</td><td kxTableCell><kx-badge>{{industry.status}}</kx-badge></td><td kxTableCell><button kxButton size="sm" [attr.aria-label]="'Details '+industry.reference" (click)="details(industry.id)">Details</button></td></tr></tbody>
</table></kx-table-container>}
</section></main>`,styles:[`:host{display:block;min-inline-size:0}main{max-inline-size:70rem;margin-inline:auto;padding:var(--spacing-4);min-inline-size:0;overflow-wrap:anywhere}table{min-inline-size:52rem}td,th{max-inline-size:24rem;overflow-wrap:anywhere}button,a{margin-inline-end:var(--spacing-2)}[data-industry]{margin-block:var(--spacing-6)}`]})
export class TableAcceptance {
 readonly industries=industries;
 readonly caption=signal('Synthetic controlled records');
 readonly rows=signal<TableRowRecord[]>(structuredClone(initialRows));
 readonly columns=signal([{id:'reference',label:'Reference'},{id:'description',label:'Description'},{id:'date',label:'Date'},{id:'amount',label:'Supplied amount'},{id:'status',label:'Status'},{id:'actions',label:'Actions'}]);
 readonly state=signal<'ready'|'loading'|'error'>('ready');readonly error=signal('Supplied error: records unavailable');readonly emptyMessage=signal('No available records');readonly stale=signal(false);
 readonly lastIntent=signal('');readonly actions=signal(0);readonly reject=signal(false);
 details(id:string){this.lastIntent.set(id);/* supplied product intent, never table authority */}
 set(value:any){if(value.rows)this.rows.set(value.rows);if(value.columns)this.columns.set(value.columns);if(value.caption!==undefined)this.caption.set(value.caption);if(value.state)this.state.set(value.state);if(value.error!==undefined)this.error.set(value.error);if(value.emptyMessage!==undefined)this.emptyMessage.set(value.emptyMessage);if(value.stale!==undefined)this.stale.set(value.stale);if(value.reject!==undefined)this.reject.set(value.reject);}
 /** Product-owned removal/focus policy, deliberately outside Table. Rejection retains authoritative rows. */
 remove(id:string){if(this.reject())return;const old=this.rows(),at=old.findIndex(r=>r.id===id);const focused=document.activeElement instanceof HTMLElement && document.activeElement.dataset['action']===id;this.rows.set(old.filter(r=>r.id!==id));if(focused)setTimeout(()=>{const next=this.rows()[Math.min(at,this.rows().length-1)];(next?document.querySelector<HTMLElement>('[data-action="'+next.id+'"]'):document.querySelector<HTMLElement>('#before'))?.focus();});}
}
