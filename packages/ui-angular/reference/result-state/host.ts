import {ChangeDetectionStrategy,Component,signal} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {KxResultState,KxButton,type KxResultStateStatus,type KxResultStateHeadingLevel} from '../../src/public-api';
@Component({selector:'p6-result-root',imports:[KxResultState,KxButton],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<h1>ResultState synthetic acceptance</h1><button id="before">Before</button>
<main id="main" [attr.dir]="dir()" [attr.lang]="dir()==='rtl'?'ar':'en'">
<ng-template #primary><button kxButton type="button" variant="Outline" [disabled]="disabled()" (click)="events.push('primary')">{{primaryLabel()}}</button></ng-template>
<ng-template #secondary><a id="help" href="#help" (click)="events.push('secondary')">Help</a></ng-template>
<ng-template #reference><code translate="no" dir="auto"> SYN-0 / REF </code></ng-template>
<ng-template #details><dl><dt>Requested items</dt><dd>0</dd></dl></ng-template>
<ng-template #richTitle><strong>Supplied rich</strong> outcome</ng-template>
<ng-template #icon><svg data-custom-icon aria-hidden="true" width="20" height="20"><path d="M2 10h16M10 2v16" stroke="currentColor" /></svg></ng-template>
<ng-template #media><svg aria-hidden="true" data-custom-media width="120" height="70" viewBox="0 0 120 70"><rect x="2" y="2" width="116" height="66" rx="10" fill="currentColor" /></svg></ng-template>
<kx-result-state [status]="status()" [title]="rich()?richTitle:title()" [description]="description()" [headingLevel]="heading()" [align]="align()" [announce]="announce()" [statusLabel]="statusLabel()" [primaryAction]="actions()?primary:undefined" [secondaryAction]="actions()?secondary:undefined" [reference]="withReference()?reference:undefined" [details]="withDetails()?details:undefined" [icon]="withIcon()?icon:undefined" [media]="withMedia()?media:undefined"><p>Projected detail, preserved.</p></kx-result-state>
</main><button id="after">After</button>
<section id="industries"><h2>Shared synthetic contexts</h2>
<kx-result-state status="success" title="Application received" description="Government administration; supplied outcome only." />
<kx-result-state status="pending" title="Transfer processing" description="Financial interface; no transfer service." />
<kx-result-state status="warning" title="Claim needs review" description="Insurance administration; no coverage decision." />
<kx-result-state status="partial" title="Some requests processed" description="Enterprise operations; caller owns results." />
<kx-result-state status="error" title="Reservation not confirmed" description="Scheduling interface; no booking authority." />
</section>`})
class Host {
 status=signal<KxResultStateStatus>('info');title=signal('Request received');description=signal<string|undefined>('Review the supplied details.');heading=signal<KxResultStateHeadingLevel>(2);align=signal<'center'|'start'>('center');announce=signal(false);statusLabel=signal<string|undefined>(undefined);disabled=signal(false);dir=signal('ltr');rich=signal(false);actions=signal(true);primaryLabel=signal('Continue');withReference=signal(true);withDetails=signal(true);withIcon=signal(false);withMedia=signal(false);events:string[]=[];
 constructor(){Object.assign(window,{resultTest:{set:(patch:Record<string,unknown>)=>{for(const[k,v]of Object.entries(patch)){const s=(this as unknown as Record<string,unknown>)[k];if(typeof s==='function'&&'set'in s)(s as{set:(v:unknown)=>void}).set(v);}},snapshot:()=>({events:this.events})}});}
}
bootstrapApplication(Host).catch(console.error);
