import {ChangeDetectionStrategy,Component,signal} from '@angular/core';
import {KxTimeSlotPicker} from '../lib/time-slot-picker';
// kx-usage:time-slot-picker-demo
@Component({selector:'app-time-slot-picker-demo',imports:[KxTimeSlotPicker],changeDetection:ChangeDetectionStrategy.OnPush,template:`
<kx-time-slot-picker label="Supplied appointment slots" timeZoneLabel="Supplied timezone: UTC" [slots]="slots" [value]="selected()" (valueChange)="selected.set($event)" />
`})
export class TimeSlotPickerDemo {readonly selected=signal<string|undefined>(undefined);readonly slots=[{value:'synthetic-0900',label:'09:00'},{value:'synthetic-1000',label:'10:00',unavailable:true,unavailableReason:'Supplied unavailable'}];}
// kx-usage:end
