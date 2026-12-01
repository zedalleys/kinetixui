import {Component,signal} from '@angular/core';
import {KxTimeSlotPicker} from '../lib/time-slot-picker';
@Component({imports:[KxTimeSlotPicker],template:`<kx-time-slot-picker label="Visit" timeZoneLabel="UTC supplied" [slots]="slots()" [value]="value()" (valueChange)="value.set($event)" [errorMessage]="error()"/>`})
export class SlotHost {value=signal<string|undefined>(undefined);error=signal<string|undefined>(undefined);slots=signal([{value:'a',label:'09:00'},{value:'b',label:'10:00',unavailable:true,unavailableReason:'Taken'},{value:'c',label:'11:00',note:'2 left'}]);}
