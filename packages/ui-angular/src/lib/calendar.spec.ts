import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { KxCalendar } from './calendar';
@Component({ imports: [KxCalendar], template: `<button id="outside">Outside</button><kx-calendar [month]="month()" [selectedDate]="selected()" [today]="'2026-11-29'" [minDate]="min()" [maxDate]="max()" [disabledDates]="disabled()" [showOutsideDays]="outside()" [weekStartsOn]="week()" [locale]="locale()" [dir]="dir()" (selectedDateChange)="choose($event)" (monthChange)="navigate($event)" />` })
class Host {
    month = signal('2026-11');
    selected = signal<string | null>('2026-11-18');
    min = signal<string | null>(null);
    max = signal<string | null>(null);
    disabled = signal<readonly string[]>(['2026-11-19']);
    outside = signal(true);
    week = signal(1);
    locale = signal('en-US');
    dir = signal<'ltr' | 'rtl'>('ltr');
    accept = true;
    acceptMonth = true;
    intents: string[] = [];
    months: string[] = [];
    choose(date: string) { this.intents.push(date); if (this.accept)
        this.selected.set(date); }
    navigate(month: string) { this.months.push(month); if (this.acceptMonth)
        this.month.set(month); }
}
afterEach(() => TestBed.resetTestingModule());
function fixture() { TestBed.configureTestingModule({ imports: [Host], providers: [provideZonelessChangeDetection()] }); const f = TestBed.createComponent(Host); f.detectChanges(); return { f, h: f.componentInstance, el: f.nativeElement as HTMLElement, day: (d: string) => f.nativeElement.querySelector(`[data-date="${d}"]`) as HTMLButtonElement }; }
describe('controlled Calendar', () => {
    it('renders month/week headings, full date labels, selected, today and unavailable semantics', () => {
        const { el, day } = fixture();
        expect(el.querySelector('[role=grid]')?.getAttribute('aria-label')).toContain('November 2026');
        expect(el.querySelectorAll('th')).toHaveLength(7);
        expect(day('2026-11-18').getAttribute('aria-label')).toMatch(/^18,.*November.*2026/);
        expect(day('2026-11-18').parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(day('2026-11-29').getAttribute('aria-current')).toBe('date');
        expect(day('2026-11-19').getAttribute('aria-disabled')).toBe('true');
        expect(el.querySelectorAll('[data-date][tabindex="0"]')).toHaveLength(1);
    });
    it('accepts or rejects selection without optimistic state and emits exactly once per activation', () => {
        const { f, h, day } = fixture();
        h.accept = false;
        day('2026-11-20').click();
        f.detectChanges();
        expect(h.intents).toEqual(['2026-11-20']);
        expect(day('2026-11-18').parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(day('2026-11-20').parentElement?.getAttribute('aria-selected')).toBe('false');
        h.accept = true;
        day('2026-11-20').click();
        f.detectChanges();
        expect(h.selected()).toBe('2026-11-20');
        expect(h.intents).toHaveLength(2);
        day('2026-11-20').click();
        expect(h.intents).toHaveLength(3);
    });
    it('guards disabled facts and inclusive bounds at activation time', () => {
        const { f, h, day } = fixture();
        day('2026-11-19').click();
        expect(h.intents).toEqual([]);
        h.min.set('2026-11-18');
        h.max.set('2026-11-20');
        f.detectChanges();
        day('2026-11-17').click();
        day('2026-11-21').click();
        expect(h.intents).toEqual([]);
        day('2026-11-18').click();
        day('2026-11-20').click();
        expect(h.intents).toEqual(['2026-11-18', '2026-11-20']);
        h.disabled.set(['2026-11-20']);
        f.detectChanges();
        expect(day('2026-11-20').parentElement?.getAttribute('aria-selected')).toBe('true');
        expect(day('2026-11-20').getAttribute('aria-disabled')).toBe('true');
    });
    it('keeps controlled month navigation rejected, delayed or accepted by the parent', () => {
        const { f, h, el } = fixture();
        h.acceptMonth = false;
        (el.querySelector('[data-calendar-nav=next]') as HTMLElement).click();
        f.detectChanges();
        expect(h.months).toEqual(['2026-12']);
        expect(el.querySelector('[role=grid]')?.getAttribute('aria-label')).toContain('November');
        h.month.set('2026-12');
        f.detectChanges();
        expect(h.months).toHaveLength(1);
        expect(el.querySelector('[role=grid]')?.getAttribute('aria-label')).toContain('December');
        h.acceptMonth = true;
        (el.querySelector('[data-calendar-nav=next]') as HTMLElement).click();
        f.detectChanges();
        expect(h.month()).toBe('2027-01');
    });
    it('does not emit from external selection, clear, month, locale or disabled updates', () => {
        const { f, h, el } = fixture();
        h.selected.set('2027-01-03');
        h.month.set('2027-01');
        h.locale.set('de-DE');
        h.disabled.set(['2027-01-03']);
        f.detectChanges();
        expect(h.intents).toEqual([]);
        expect(h.months).toEqual([]);
        expect(el.textContent).toContain('Januar');
        h.selected.set(null);
        f.detectChanges();
        expect(el.querySelector('[aria-selected=true]')).toBeNull();
        expect(el.textContent).not.toContain('undefined');
    });
    it('supplies complete outside-date context or deliberately hides outside buttons', () => {
        const { f, h, day } = fixture();
        expect(day('2026-10-26').getAttribute('aria-label')).toMatch(/^26,.*October.*2026/);
        day('2026-10-26').click();
        f.detectChanges();
        expect(h.selected()).toBe('2026-10-26');
        expect(h.month()).toBe('2026-11');
        h.outside.set(false);
        f.detectChanges();
        expect(day('2026-10-26')).toBeNull();
    });
    it('uses an explicit week start with Gregorian Arabic presentation', () => {
        const { f, h, el, day } = fixture();
        h.locale.set('ar-SA');
        h.dir.set('rtl');
        h.week.set(6);
        f.detectChanges();
        expect(el.querySelector('th')?.getAttribute('aria-label')).toBe('السبت');
        expect(day('2026-11-18').textContent).toContain('١٨');
        expect(day('2026-11-18').getAttribute('aria-label')).toContain('٢٠٢٦');
    });
    it('rejects invalid inputs instead of inventing an authoritative date or fallback boundary', () => {
        const { f, h } = fixture();
        h.selected.set('2026-02-30');
        expect(() => f.detectChanges()).toThrow(RangeError);
    });
});
