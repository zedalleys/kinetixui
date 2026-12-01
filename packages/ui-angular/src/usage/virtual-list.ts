import { ChangeDetectionStrategy, Component } from '@angular/core';
import { KxVirtualList } from '../lib/virtual-list';
@Component({selector:'kx-virtual-list-demo',imports:[KxVirtualList],changeDetection:ChangeDetectionStrategy.OnPush,template:`<!-- kx-usage:virtual-list-demo -->
<kx-virtual-list label="Supplied records" [items]="records" [itemHeight]="64" [height]="256" [getItemKey]="key" [itemTemplate]="record" />
<ng-template #record let-item>{{item.text}}</ng-template>
<!-- /kx-usage:virtual-list-demo -->`})
export class VirtualListDemo { readonly records=Array.from({length:100},(_,index)=>({id:String(index),text:'Supplied record '+index}));readonly key=(item:{id:string})=>item.id; }
