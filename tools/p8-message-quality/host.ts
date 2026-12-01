import {ChangeDetectionStrategy,Component,signal} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {KxButton,KxMessageBubble} from '../../packages/ui-angular/src/public-api';
import type {KxMessageStatus,KxMessageVariant} from '../../packages/ui-angular/src/public-api';
interface Message {id:string;body:string;variant:KxMessageVariant;status:KxMessageStatus|null;timestamp:string;attachment?:string;url?:string;}
@Component({selector:'p8-message-root',imports:[KxButton,KxMessageBubble],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<h1>Supplied conversation quality</h1><button id="before">Before conversation</button>
<section id="scope" [attr.dir]="direction()" [attr.lang]="direction()==='rtl'?'ar':'en'">
<ol aria-label="Synthetic supplied conversation">@for(m of messages();track m.id){<li [attr.data-message]="m.id">
<kx-message-bubble [variant]="m.variant" [status]="m.status" [timestamp]="m.timestamp" [statusLabels]="labels()"><span class="body">{{m.body}}</span>@if(m.url){<a class="url" [href]="m.url">{{m.url}}</a>}@if(m.attachment){<a class="attachment" href="#after">Supplied attachment {{m.attachment}}</a>}<button kxButton size="sm" variant="Secondary" [attr.aria-label]="'Reply to '+m.id" type="button" [disabled]="disabled()" (click)="last.set(m.id)">Reply</button></kx-message-bubble>
</li>}</ol></section><button id="after">After conversation</button><output id="last">{{last()}}</output>`})
class Host {direction=signal('ltr');disabled=signal(false);last=signal('');labels=signal({sent:'Sent',delivered:'Delivered',read:'Read'});messages=signal<Message[]>([
{id:'incoming',body:'Synthetic incoming administrative message.',variant:'received',status:'read',timestamp:'09:00'},
{id:'outgoing',body:'Synthetic outgoing response.',variant:'sent',status:'sent',timestamp:'09:01'},
{id:'multiline',body:'First supplied line\nSecond supplied line\nThird supplied line',variant:'received',status:null,timestamp:'09:02'},
{id:'mixed',body:'مرحبا ABC-123 — مستند supplied ١٢٣',variant:'sent',status:'delivered',timestamp:'٠٩:٠٣'},
{id:'long',body:'SuppliedUnbrokenIdentifier'.repeat(18),variant:'received',status:null,timestamp:'2026-12-01 09:04 supplied'},
{id:'link',body:'Supplied URL: ',url:'https://example.invalid/'+ 'synthetic-reference-'.repeat(16),variant:'sent',status:'read',timestamp:'09:05'},
{id:'attachment',body:'Projected attachment label, no preview/upload authority. ',attachment:'synthetic-administration-record.pdf',variant:'received',status:null,timestamp:'09:06'}]);
constructor(){Object.assign(window,{messageQuality:{host:this,set:(p:Record<string,unknown>)=>{for(const[k,v]of Object.entries(p)){const f=(this as unknown as Record<string,unknown>)[k];if(typeof f==='function'&&'set'in f)(f as{set:(v:unknown)=>void}).set(v);}}}})}}
bootstrapApplication(Host).catch(console.error);
