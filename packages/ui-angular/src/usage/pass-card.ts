import{Component}from'@angular/core';
import{KxPassCard,KxPassCardHeader,KxPassCardTitle,KxPassCardDescription,KxPassCardFields,KxPassCardField,KxPassCardDivider,KxPassCardCode,KxPassCardFooter}from'../lib/pass-card';
// kx-usage:pass-card-demo
@Component({selector:'kx-pass-card-demo',imports:[KxPassCard,KxPassCardHeader,KxPassCardTitle,KxPassCardDescription,KxPassCardFields,KxPassCardField,KxPassCardDivider,KxPassCardCode,KxPassCardFooter],template:`
<article kxPassCard><header kxPassCardHeader><div><h3 kxPassCardTitle>Synthetic event pass</h3><p kxPassCardDescription>Supplied facts; not validity or admission authority</p></div></header><dl kxPassCardFields><div kxPassCardField label="Seat" [emphasis]="true">0</div><div kxPassCardField label="Date"><time datetime="2026-12-01">1 December 2026</time></div></dl><hr kxPassCardDivider><figure kxPassCardCode label="Supplied synthetic visual" value="SYN-0001"><svg kxPassCardVisual aria-hidden="true" viewBox="0 0 100 100" width="100" style="background:white"><rect x="10" y="10" width="30" height="30" fill="black"/></svg></figure><footer kxPassCardFooter>Synthetic illustration, not an encoded ticket.</footer></article>
`})
export class PassCardDemo {}
// kx-usage:end
