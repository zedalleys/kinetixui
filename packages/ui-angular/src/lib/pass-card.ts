import { ChangeDetectionStrategy, Component, Directive, InjectionToken, computed, contentChildren, forwardRef, inject, input } from '@angular/core';
import { disclosureId } from './disclosure';
const PASS_CARD_OWNER = new InjectionToken<unknown>('KinetixPassCardOwner');
/** Use a real h2–h6 to fit the document outline; the first owned title names the pass. */
@Directive({selector:'h2[kxPassCardTitle],h3[kxPassCardTitle],h4[kxPassCardTitle],h5[kxPassCardTitle],h6[kxPassCardTitle]',host:{class:'kx-pass-card__title','[attr.id]':'titleId()'}})
export class KxPassCardTitle {
 readonly id=input<string>();readonly owner=inject(PASS_CARD_OWNER,{optional:true});private readonly generated=disclosureId('pass-title');readonly titleId=computed(()=>this.id()||this.generated);
}
/** Product-supplied pass presentation; no code generation, validity or admission authority. */
@Directive({selector:'article[kxPassCard]',providers:[{provide:PASS_CARD_OWNER,useExisting:forwardRef(()=>KxPassCard)}],host:{class:'kx-pass-card','[attr.aria-label]':'ariaLabel() || null','[attr.aria-labelledby]':'labelledBy()'}})
export class KxPassCard {
 readonly ariaLabel=input<string|null>(null,{alias:'aria-label'});private readonly titles=contentChildren(KxPassCardTitle,{descendants:true});protected readonly labelledBy=computed(()=>this.ariaLabel()?null:this.titles().find(title=>title.owner===this)?.titleId()??null);
}
@Directive({selector:'[kxPassCardHeader]',host:{class:'kx-pass-card__header'}})
export class KxPassCardHeader {}
@Directive({selector:'p[kxPassCardDescription]',host:{class:'kx-pass-card__description'}})
export class KxPassCardDescription {}
@Directive({selector:'dl[kxPassCardFields]',host:{class:'kx-pass-card__fields'}})
export class KxPassCardFields {}
/** Native div grouping keeps dl > div > dt/dd valid. */
@Component({selector:'div[kxPassCardField]',changeDetection:ChangeDetectionStrategy.OnPush,host:{class:'kx-pass-card__field','[attr.data-emphasis]':'emphasis() ? "true" : null'},template:'<dt>{{ label() }}</dt><dd><ng-content /></dd>'})
export class KxPassCardField {readonly label=input.required<string>();readonly emphasis=input(false);}
@Directive({selector:'hr[kxPassCardDivider]',host:{class:'kx-pass-card__divider'}})
export class KxPassCardDivider {}
/** Supply the visual with kxPassCardVisual. Use scalar value OR a rich native projected figcaption. */
@Component({selector:'figure[kxPassCardCode]',changeDetection:ChangeDetectionStrategy.OnPush,host:{class:'kx-pass-card__code'},template:`<div class="kx-pass-card__visual" role="img" [attr.aria-label]="label()"><ng-content select="[kxPassCardVisual]" /></div>@if(value() !== null && value() !== undefined){<figcaption class="kx-pass-card__value"><bdi dir="auto">{{ value() }}</bdi></figcaption>}<ng-content select="figcaption" />`})
export class KxPassCardCode {readonly label=input.required<string>();readonly value=input<string|number|null>();}
@Directive({selector:'[kxPassCardFooter]',host:{class:'kx-pass-card__footer'}})
export class KxPassCardFooter {}
