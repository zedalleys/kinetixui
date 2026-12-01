import {ChangeDetectionStrategy,Component,ErrorHandler,signal} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {KxReferenceCode} from '../../src/public-api';
@Component({selector:'p5-root',imports:[KxReferenceCode],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<h1>ReferenceCode acceptance — synthetic records</h1><button id="before">Before</button>
<section id="main" [attr.dir]="dir()" [attr.lang]="dir()==='rtl'?'ar':'en'">
@if(show()) {<kx-reference-code [label]="label()" [value]="value()" [copyable]="copyable()" [disabled]="disabled()" [copyLabel]="copyLabel()" (copied)="onCopied($event)" />}
</section><button id="after">After</button>
<section id="industries"><h2>Synthetic industry reuse</h2>
<kx-reference-code label="Application reference" value="GOV-SYNTH-42" />
<kx-reference-code label="Transaction reference" value="FIN-SYNTH-0" />
<kx-reference-code label="Order identifier" value="ORD-SYNTH-22" />
<kx-reference-code label="Shipment reference" value="SHIP-SYNTH-83" />
<kx-reference-code label="Service request" value="SR-SYNTH-19" />
</section>`})
class Host {
 value=signal(' APP-٠١ / SYNTH ');label=signal('Application reference');copyLabel=signal('Copy');copyable=signal(true);disabled=signal(false);dir=signal('ltr');show=signal(true);
 events:string[]=[];callbackThrows=false;
 onCopied(value:string){this.events.push(value);if(this.callbackThrows)throw Error('Synthetic consumer callback failure');}
 constructor(){Object.assign(window,{p5r:{set:(p:Record<string,unknown>)=>{for(const[k,v]of Object.entries(p)){const s=(this as unknown as Record<string,unknown>)[k];if(typeof s==='function'&&'set'in s)(s as {set:(v:unknown)=>void}).set(v);else if(k==='callbackThrows')this.callbackThrows=!!v;}},snapshot:()=>({events:this.events,value:this.value()}),clear:()=>{this.events=[];}}});}
}
bootstrapApplication(Host,{providers:[{provide:ErrorHandler,useValue:{handleError:(error:unknown)=>{((window as unknown as {callbackErrors:unknown[]}).callbackErrors??=[]).push(String(error));}}}]}).catch(console.error);
