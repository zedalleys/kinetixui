import {SlotHost} from '../fixtures/time-slot-contract';
import {Component,provideZonelessChangeDetection} from '@angular/core';
import {TestBed} from '@angular/core/testing';import {afterEach,expect,it} from 'vitest';
import {KxTimeSlotPicker} from './time-slot-picker';
afterEach(()=>TestBed.resetTestingModule());
it('controlled radios expose selected/unavailable and error state without changing labels',()=>{
 TestBed.configureTestingModule({imports:[SlotHost],providers:[provideZonelessChangeDetection()]});const f=TestBed.createComponent(SlotHost);f.detectChanges();const el=f.nativeElement as HTMLElement;
 const inputs=()=>Array.from(el.querySelectorAll<HTMLInputElement>('input'));expect(inputs()[1].disabled).toBe(true);inputs()[0].click();f.detectChanges();expect(f.componentInstance.value()).toBe('a');expect(inputs()[0].checked).toBe(true);expect(el.textContent).toContain('UTC supplied');expect(el.textContent).toContain('Taken');
 f.componentInstance.slots.set([...f.componentInstance.slots()].reverse());f.detectChanges();expect(inputs().find(x=>x.value==='a')?.checked).toBe(true);
 f.componentInstance.error.set('Refresh failed');f.detectChanges();expect(el.querySelector('[role=alert]')?.textContent).toBe('Refresh failed');expect(inputs().every(x=>x.disabled)).toBe(true);
});
