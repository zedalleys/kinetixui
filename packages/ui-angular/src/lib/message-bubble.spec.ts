import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { KxMessageBubble, KxTypingIndicator } from './message-bubble';
import type { KxMessageStatus, KxMessageVariant } from './message-bubble';

@Component({ imports:[KxMessageBubble,KxTypingIndicator], template:`
<ng-template #avatar><span class="avatar" role="img" aria-label="Synthetic support agent">S</span></ng-template>
<ng-template #stamp><time datetime="2026-12-01T12:00:00Z">Supplied noon</time></ng-template>
<kx-message-bubble [variant]="variant()" [status]="status()" [grouped]="grouped()" [avatar]="avatar" [timestamp]="rich()?stamp:timestamp()" [statusLabels]="labels()"><span>{{message()}}</span><button (click)="clicks=clicks+1">Details</button></kx-message-bubble>
<kx-typing-indicator [label]="typing()" />` })
class Host {
 variant=signal<KxMessageVariant>('received');status=signal<KxMessageStatus|null>(null);grouped=signal(false);timestamp=signal<string|null>(null);message=signal('Exact supplied text');rich=signal(false);typing=signal('Agent is typing');labels=signal({sent:'Sent',delivered:'Delivered',read:'Read'});clicks=0;
}
function host(){TestBed.resetTestingModule();TestBed.configureTestingModule({imports:[Host],providers:[provideZonelessChangeDetection()]});const f=TestBed.createComponent(Host);f.detectChanges();return{f,h:f.componentInstance,e:f.nativeElement as HTMLElement};}
async function settle(f:{detectChanges():void;whenStable():Promise<unknown>}){f.detectChanges();await f.whenStable();f.detectChanges();}
describe('KxMessageBubble supplied contract',()=>{
 it('renders exact supplied body and received avatar without inventing a live region',()=>{const{e}=host();expect(e.querySelector('.kx-message-bubble__content')?.textContent).toContain('Exact supplied text');expect(e.querySelector('.avatar')?.getAttribute('aria-label')).toBe('Synthetic support agent');expect(e.querySelector('kx-message-bubble')?.getAttribute('aria-live')).toBeNull();expect(e.querySelector('kx-message-bubble')?.getAttribute('tabindex')).toBeNull();});
 it('presents each supplied outgoing status in words with decorative ticks',async()=>{const{f,h,e}=host();h.variant.set('sent');for(const status of['sent','delivered','read']as const){h.status.set(status);await settle(f);expect(e.querySelector('.kx-message-bubble__status-label')?.textContent).toBe(status[0].toUpperCase()+status.slice(1));expect(e.querySelector('.kx-message-bubble__tick')?.getAttribute('aria-hidden')).toBe('true');}expect(e.querySelector('.avatar')).toBeNull();});
 it('does not infer received-message delivery state',async()=>{const{f,h,e}=host();h.status.set('read');await settle(f);expect(e.querySelector('.kx-message-bubble__status')).toBeNull();});
 it('preserves zero-like timestamp and supplied timestamp templates',async()=>{const{f,h,e}=host();h.timestamp.set('0');await settle(f);expect(e.querySelector('.kx-message-bubble__timestamp')?.textContent).toBe('0');h.rich.set(true);await settle(f);expect(e.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-01T12:00:00Z');});
 it('changes only caller-supplied group/status facts without replacing projected controls',async()=>{const{f,h,e}=host();const button=e.querySelector('button');h.variant.set('sent');h.grouped.set(true);h.message.set('Parent replacement');h.status.set('delivered');await settle(f);expect(e.querySelector('button')).toBe(button);expect(e.querySelector('kx-message-bubble')?.getAttribute('data-grouped')).toBe('true');expect(e.textContent).toContain('Parent replacement');});
 it('projects operative content while parent remains authoritative',async()=>{const{f,h,e}=host();e.querySelector('button')?.click();await settle(f);expect(h.clicks).toBe(1);expect(h.variant()).toBe('received');});
 it('keeps empty body and missing metadata distinct from manufactured text',()=>{const{f,h,e}=host();h.message.set('');f.detectChanges();expect(e.querySelector('.kx-message-bubble__meta')).toBeNull();expect(e.querySelector('.kx-message-bubble__content')?.textContent).toBe('Details');});
 it('preserves Unicode and caller-localized state labels',async()=>{const{f,h,e}=host();h.variant.set('sent');h.status.set('read');h.message.set('طلب ABC-١٢٣ — ✓');h.labels.set({sent:'أُرسلت',delivered:'سُلّمت',read:'قُرئت'});await settle(f);expect(e.querySelector('.kx-message-bubble__status-label')?.textContent).toBe('قُرئت');expect(e.querySelector('.kx-message-bubble__content')?.textContent).toContain('طلب ABC-١٢٣ — ✓');});
 it('clears metadata only when its supplied state clears',async()=>{const{f,h,e}=host();h.variant.set('sent');h.status.set('sent');h.timestamp.set('12:00');await settle(f);h.status.set(null);await settle(f);expect(e.querySelector('.kx-message-bubble__status')).toBeNull();expect(e.querySelector('.kx-message-bubble__timestamp')?.textContent).toBe('12:00');h.timestamp.set(null);await settle(f);expect(e.querySelector('.kx-message-bubble__meta')).toBeNull();});
 it('gives typing one contextual status and three hidden decorative dots',async()=>{const{f,h,e}=host();const typing=e.querySelector('kx-typing-indicator')!;expect(typing.getAttribute('role')).toBe('status');expect(typing.getAttribute('aria-label')).toBe('Agent is typing');expect(typing.querySelectorAll('span[aria-hidden="true"]').length).toBe(3);h.typing.set('الوكيل يكتب');await settle(f);expect(typing.getAttribute('aria-label')).toBe('الوكيل يكتب');});
});
