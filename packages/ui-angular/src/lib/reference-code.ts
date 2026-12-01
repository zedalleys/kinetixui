import { ChangeDetectionStrategy, Component, ElementRef, ErrorHandler, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { KxButton } from './button';
import { disclosureId } from './disclosure';

/** Supplied, selectable references; no identifier generation, normalization or business validation. */
@Component({selector:'kx-reference-code',imports:[KxButton],changeDetection:ChangeDetectionStrategy.OnPush,
 host:{class:'kx-reference-code',role:'group','[attr.aria-labelledby]':'labelId','[attr.data-size]':'size()'},
 template:`
 <span class="kx-reference-code__label" [id]="labelId">{{ label() }}</span>
 <div class="kx-reference-code__line">
  <span #code class="kx-reference-code__value" translate="no" dir="auto">{{ value() }}</span>
  @if(copyable()) {
   <button #action kxButton type="button" variant="Outline" [disabled]="disabled()" [attr.aria-labelledby]="buttonId+' '+labelId" (click)="copy()">
    <span aria-hidden="true">{{ feedback()==='copied'?'✓':'⧉' }}</span><span [id]="buttonId">{{ copyLabel() }}</span>
   </button>
  }
 </div>
 @if(copyable()) {<span role="status" aria-live="polite" aria-atomic="true" class="kx-reference-code__feedback" [attr.data-state]="feedback()">{{ message() }}</span>}
 `})
export class KxReferenceCode {
 readonly label=input.required<string>();
 readonly value=input.required<string>();
 readonly copyable=input(true);
 readonly disabled=input(false);
 readonly size=input<'md'|'lg'>('md');
 readonly copyLabel=input('Copy');
 readonly copiedMessage=input('Copied');
 readonly pendingMessage=input('Copying…');
 readonly copyFailedMessage=input("Couldn't copy automatically. Select the code and copy it with your keyboard.");
 /** Only a confirmed write for the still-current value; not a business-operation acknowledgement. */
 readonly copied=output<string>();
 protected readonly labelId=disclosureId('reference-label');
 protected readonly buttonId=disclosureId('reference-copy');
 private readonly code=viewChild<ElementRef<HTMLElement>>('code');
 private readonly action=viewChild<ElementRef<HTMLButtonElement>>('action');
 private readonly errors=inject(ErrorHandler);
 private readonly result=signal<{value:string;state:'pending'|'copied'|'failed'}|null>(null);
 protected readonly feedback=computed(()=>this.result()?.value===this.value()?this.result()!.state:'idle');
 protected readonly message=computed(()=>this.feedback()==='pending'?this.pendingMessage():this.feedback()==='copied'?this.copiedMessage():this.feedback()==='failed'?this.copyFailedMessage():'');
 private operation=0;
 private destroyed=false;
 private timer:ReturnType<typeof setTimeout>|undefined;
 constructor(){
  effect(onCleanup=>{
   // Changes of authoritative scope invalidate pending feedback, including rendered A→B→A replacement.
   this.value();this.copyable();this.disabled();this.operation++;this.clearTimer();this.result.set(null);
   onCleanup(()=>{this.operation++;this.clearTimer();});
  });
 }
 ngOnDestroy():void{this.destroyed=true;this.operation++;this.clearTimer();}
 private clearTimer():void{if(this.timer!==undefined)clearTimeout(this.timer);this.timer=undefined;}
 private current(operation:number,value:string):boolean{return !this.destroyed&&operation===this.operation&&value===this.value()&&this.copyable()&&!this.disabled();}
 protected async copy():Promise<void>{
  if(this.disabled()||!this.copyable())return;
  const value=this.value(),operation=++this.operation;this.clearTimer();this.result.set({value,state:'pending'});
  try{
   if(typeof navigator==='undefined'||!navigator.clipboard?.writeText)throw new Error('Clipboard API unavailable');
   await navigator.clipboard.writeText(value);
  }catch{
   if(!this.current(operation,value))return;
   this.result.set({value,state:'failed'});
   // Manual recovery may select text while the action owns focus, but must not steal outside selection.
   const node=this.code()?.nativeElement,button=this.action()?.nativeElement;
   if(node&&button===node.ownerDocument.activeElement){const selection=node.ownerDocument.defaultView?.getSelection();if(selection){const range=node.ownerDocument.createRange();range.selectNodeContents(node);selection.removeAllRanges();selection.addRange(range);}}
   return;
  }
  if(!this.current(operation,value))return;
  this.result.set({value,state:'copied'});
  this.timer=setTimeout(()=>{if(this.current(operation,value))this.result.set(null);this.timer=undefined;},2000);
  // A consumer callback error is separate from the successful clipboard write.
  try{this.copied.emit(value);}catch(error){this.errors.handleError(error);}
 }
}
