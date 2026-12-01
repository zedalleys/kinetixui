import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { KxButton, KxMessageBubble, KxTypingIndicator } from '../../src/public-api';
import type { KxMessageStatus, KxMessageVariant } from '../../src/public-api';
@Component({selector:'p7-message-root',imports:[KxMessageBubble,KxTypingIndicator,KxButton],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<h1>Supplied MessageBubble acceptance</h1><button id="before">Before</button><section id="main" [attr.dir]="dir()" [attr.lang]="dir()==='rtl'?'ar':'en'">
<ng-template #avatar><span id="avatar" role="img" aria-label="Synthetic support agent">S</span></ng-template><ng-template #stamp><time datetime="2026-12-01T12:00:00Z">Supplied noon</time></ng-template>
<kx-message-bubble id="message" [variant]="variant()" [grouped]="grouped()" [status]="status()" [avatar]="avatar" [timestamp]="rich()?stamp:timestamp()" [statusLabels]="labels()"><span id="body">{{body()}}</span><button id="details" kxButton variant="Secondary" type="button" [disabled]="disabled()" (click)="clicks=clicks+1">Details</button><a id="terms" href="#after">Terms</a>@if(error()){<span id="message-error" role="alert">{{error()}}</span>}</kx-message-bubble>
@if(showTyping()){<kx-typing-indicator id="typing" [label]="typingLabel()" />}
</section><button id="after">After</button><section id="reuse"><h2>Synthetic reuse contexts</h2><kx-message-bubble aria-label="Customer support message" timestamp="12:00">Your synthetic service request is received.</kx-message-bubble><kx-message-bubble variant="sent" status="read" timestamp="12:01">Supplied AI conversation text; no execution authority.</kx-message-bubble></section>`})
class Host{
 variant=signal<KxMessageVariant>('received');grouped=signal(false);status=signal<KxMessageStatus|null>(null);timestamp=signal<string|null>(null);rich=signal(false);body=signal('Supplied synthetic message ABC-١٢٣');dir=signal('ltr');labels=signal({sent:'Sent',delivered:'Delivered',read:'Read'});typingLabel=signal('Synthetic agent is typing');showTyping=signal(true);disabled=signal(false);error=signal('');clicks=0;
 constructor(){Object.assign(window,{messageTest:{set:(patch:Record<string,unknown>)=>{for(const[k,v]of Object.entries(patch)){const target=(this as unknown as Record<string,unknown>)[k];if(typeof target==='function'&&'set'in target)(target as{set:(v:unknown)=>void}).set(v);}},clicks:()=>this.clicks}});}
}
bootstrapApplication(Host).catch(console.error);
