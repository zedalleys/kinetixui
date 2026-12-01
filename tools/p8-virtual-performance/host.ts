import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { KxButton, KxVirtualList } from '../../packages/ui-angular/src/public-api';
interface Row { id: string; text: string; }
@Component({selector:'p7-virtual-root',imports:[KxButton,KxVirtualList],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<h1>Supplied fixed-height records</h1><button id="before" kxButton type="button">Before</button>
<section id="scope" [attr.dir]="direction()" [attr.lang]="direction()==='rtl'?'ar':'en'">
<h2 id="list-heading">{{label()}}</h2>
@if(loading()){<p role="status">Supplied loading state</p>}@if(error()){<p role="alert">{{error()}}</p>}@if(!rows().length){<p id="empty">No supplied records</p>}
<kx-virtual-list [label]="label()" [items]="rows()" [itemHeight]="rowHeight()" [height]="height()" [overscan]="overscan()" [getItemKey]="key" [itemTemplate]="row" />
<ng-template #row let-item let-index="index"><div class="sample-row"><bdi>{{item.text}}</bdi><button kxButton variant="Outline" size="sm" type="button" [attr.data-id]="item.id" [disabled]="disabled()" (click)="activate(item.id)">Open {{item.id}}</button></div></ng-template>
</section><button id="after" kxButton type="button">After</button><output id="last-intent">{{last()}}</output>
<p>The product supplies fixed row height, display facts, and actions. No data fetching, workflow authority or variable-height engine.</p>
`})
class Host {
 rows=signal<Row[]>(Array.from({length:0},(_,i)=>({id:'id-'+i,text:'Synthetic supplied record '+i})));rowHeight=signal(40);height=signal<number|string>(480);overscan=signal(4);label=signal('Synthetic records');direction=signal('ltr');disabled=signal(false);loading=signal(false);error=signal('');last=signal('');key=(item:Row)=>item.id;
 activate(id:string){this.last.set(id);}
 constructor(){Object.assign(window,{virtualTest:{host:this,set:(patch:Record<string,unknown>)=>{for(const[k,v]of Object.entries(patch)){const field=(this as unknown as Record<string,unknown>)[k];if(typeof field==='function'&&'set'in field)(field as{set:(x:unknown)=>void}).set(v);}}}});}
}
bootstrapApplication(Host).catch(console.error);
