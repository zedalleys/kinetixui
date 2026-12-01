import {ChangeDetectionStrategy,Component,input,output,inject,ElementRef} from '@angular/core';
export interface KxTimeSlot {value:string;label:string;unavailable?:boolean;unavailableReason?:string;note?:string;}
/** Controlled native-radio selection. Labels are supplied; no date conversion or booking authority. */
@Component({selector:'kx-time-slot-picker',changeDetection:ChangeDetectionStrategy.OnPush,
 template:`<fieldset class="kx-slot-picker"><legend>{{label()}}</legend><p>{{timeZoneLabel()}}</p>
 @if (loadingMessage()) {<p role="status">{{loadingMessage()}}</p>}
 @if (errorMessage()) {<p role="alert">{{errorMessage()}}</p>}
 @if (!slots().length) {<p role="status">{{emptyMessage()}}</p>}
 @for(slot of slots(); track slot.value) {
 <label class="kx-slot"><input type="radio" [name]="groupName" [value]="slot.value" [checked]="value() === slot.value" [disabled]="!!slot.unavailable || !!loadingMessage() || !!errorMessage()" (change)="select(slot)" />
 <span>{{slot.label}} @if(slot.note && !slot.unavailable){— {{slot.note}}} @if(slot.unavailable){— {{unavailableLabel()}} @if(slot.unavailableReason){: {{slot.unavailableReason}}}}</span></label>}
 </fieldset>`,styles:[`:host{display:block;min-width:0}.kx-slot-picker{border:0;padding:0;min-width:0;display:flex;flex-direction:column;gap:var(--spacing-2, .5rem)}.kx-slot{display:flex;align-items:center;gap:var(--spacing-2,.5rem);min-height:3rem;overflow-wrap:anywhere}.kx-slot input{accent-color:hsl(var(--action));flex-shrink:0}`]})
export class KxTimeSlotPicker {
 private readonly host=inject<ElementRef<HTMLElement>>(ElementRef);
 private static sequence=0;
 readonly groupName=`kx-time-slot-${KxTimeSlotPicker.sequence++}`;
 readonly label=input.required<string>();readonly timeZoneLabel=input.required<string>();readonly slots=input.required<readonly KxTimeSlot[]>();
 readonly value=input<string|undefined>(undefined);readonly valueChange=output<string>();
 readonly loadingMessage=input<string|undefined>(undefined);readonly errorMessage=input<string|undefined>(undefined);
 readonly emptyMessage=input('No times are available.');readonly unavailableLabel=input('Unavailable');
 select(slot:KxTimeSlot):void {
 // Native radio activation mutates checked before change. Restore the controlled snapshot
 // before proposing a value, so a parent may reject or delay without leaving phantom selection.
 for(const input of Array.from(this.host.nativeElement.querySelectorAll<HTMLInputElement>('input[type=radio]')))input.checked=input.value===this.value();
 if(!this.loadingMessage()&&!this.errorMessage()&&this.slots().some(s=>s.value===slot.value&&!s.unavailable))this.valueChange.emit(slot.value);}
}
