import {TimelineHost} from '../fixtures/timeline-contract';
import {Component,provideZonelessChangeDetection} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {afterEach,expect,it} from 'vitest';
import {KxTimeline,KxTimelineItem} from './content';
afterEach(()=>TestBed.resetTestingModule());
it('announces current/error/skipped and preserves ordered items',()=>{
 TestBed.configureTestingModule({imports:[TimelineHost],providers:[provideZonelessChangeDetection()]});const f=TestBed.createComponent(TimelineHost);f.detectChanges();
 const el=f.nativeElement as HTMLElement;expect(el.querySelector('[aria-current="step"]')).toBeTruthy();expect(el.textContent).toContain('Current');expect(el.textContent).toContain('Skipped');
 f.componentInstance.status.set('error');f.detectChanges();expect(el.querySelector('[aria-current]')).toBeNull();expect(el.textContent).toContain('Failed');expect(el.querySelectorAll('li')).toHaveLength(2);
});
