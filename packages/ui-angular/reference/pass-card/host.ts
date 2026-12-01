import {ChangeDetectionStrategy,Component,signal}from'@angular/core';
import{bootstrapApplication}from'@angular/platform-browser';
import{KxButton,KxPassCard,KxPassCardHeader,KxPassCardTitle,KxPassCardDescription,KxPassCardFields,KxPassCardField,KxPassCardDivider,KxPassCardCode,KxPassCardFooter}from'../../src/public-api';
const parts=[KxButton,KxPassCard,KxPassCardHeader,KxPassCardTitle,KxPassCardDescription,KxPassCardFields,KxPassCardField,KxPassCardDivider,KxPassCardCode,KxPassCardFooter];
@Component({selector:'p6-pass-root',imports:parts,changeDetection:ChangeDetectionStrategy.OnPush,template:`
<h1>Supplied PassCard acceptance</h1><button id="before">Before</button>
<section id="main" [attr.dir]="dir()" [attr.lang]="dir()==='rtl'?'ar':'en'">
<article kxPassCard [aria-label]="name()"><header kxPassCardHeader><div>@if(showTitle()){<h3 kxPassCardTitle [id]="titleId()">{{title()}}</h3>}<p kxPassCardDescription>{{description()}}</p></div></header>
<dl kxPassCardFields><div kxPassCardField [label]="fieldLabel()" [emphasis]="true"><bdi>{{field()}}</bdi></div><div kxPassCardField label="Valid until"><time datetime="2026-12-31">31 December 2026</time></div></dl>
<hr kxPassCardDivider><figure kxPassCardCode [label]="codeLabel()" [value]="value()"><svg kxPassCardVisual viewBox="0 0 100 100" width="160" height="160" aria-hidden="true" style="background:white"><rect x="10" y="10" width="30" height="30" fill="black"/><rect x="60" y="10" width="30" height="30" fill="black"/><rect x="10" y="60" width="30" height="30" fill="black"/></svg></figure>
<footer kxPassCardFooter><button kxButton variant="Outline" type="button" [disabled]="disabled()" (click)="activate()">Details</button><a kxButton variant="Link" href="#after">Terms</a>@if(error()){<p role="alert">{{error()}}</p>}</footer></article>
</section><button id="after">After</button>
<section id="reuse"><h2>Synthetic reusable contexts</h2>@for(context of contexts;track context){<article kxPassCard><header kxPassCardHeader><h3 kxPassCardTitle>{{context}}</h3></header><dl kxPassCardFields><div kxPassCardField label="Reference">SYN-{{context}}</div></dl></article>}</section><section id="rich"><figure kxPassCardCode label="Rich supplied visual"><svg kxPassCardVisual aria-hidden="true" viewBox="0 0 10 10" width="20"><rect width="10" height="10"/></svg><figcaption>Rich <strong>provided</strong> fallback</figcaption></figure><article id="owner" kxPassCard>@if(showOuter()){<h3 kxPassCardTitle id="outer-title">Outer pass</h3>}<article id="nested" kxPassCard><h4 kxPassCardTitle id="inner-title">Inner pass</h4></article></article></section>`})
class Host{
 showOuter=signal(true);title=signal('Synthetic event pass');titleId=signal('synthetic-title');showTitle=signal(true);name=signal<string|null>(null);description=signal('Caller-supplied facts; not admission authority');field=signal('0');fieldLabel=signal('Seat');codeLabel=signal('Supplied synthetic code');value=signal<string|number|null|undefined>(' SYN-0001 ');dir=signal('ltr');disabled=signal(false);error=signal('');clicks=0;contexts=['Boarding pass','Event ticket','Parking permit','Membership card','Gift voucher'];
 activate(){this.clicks++;}
 constructor(){Object.assign(window,{passTest:{set:(patch:Record<string,unknown>)=>{for(const[k,v]of Object.entries(patch)){const target=(this as unknown as Record<string,unknown>)[k];if(typeof target==='function'&&'set'in target)(target as{set:(x:unknown)=>void}).set(v);}},clicks:()=>this.clicks}});}
}
bootstrapApplication(Host).catch(console.error);
