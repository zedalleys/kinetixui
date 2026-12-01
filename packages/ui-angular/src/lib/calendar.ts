import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, ElementRef, afterRenderEffect, booleanAttribute, computed, effect, inject, input, output, signal } from '@angular/core';
import { KxButton } from './button';
import { disclosureId } from './disclosure';
import { addDays, calendarMonth, civil, moveMonth, presentationDate, shiftMonth, weekday, type KxCalendarMonth, type KxCivilDate } from './calendar-date';
export type { KxCalendarMonth, KxCivilDate } from './calendar-date';
export interface KxCalendarLabels {
    previousMonth: string;
    nextMonth: string;
    selected: string;
    today: string;
    unavailable: string;
}
interface CalendarDay {
    key: string;
    date: KxCivilDate | null;
    outside: boolean;
    number: string;
    label: string;
    unavailable: boolean;
}
/** Controlled single Gregorian civil-date calendar. Focus is transient; selection/month are always caller-owned. */
@Component({
    selector: 'kx-calendar', imports: [KxButton], changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'kx-calendar', '(focusin)': 'onFocusIn($event)', '(focusout)': 'onFocusOut($event)' },
    template: `
    <div class="kx-calendar__content" [attr.dir]="dir()">
      <div class="kx-calendar__header">
        <button kxButton variant="Ghost" size="icon" type="button" data-calendar-nav="previous" [attr.aria-label]="labels().previousMonth" [attr.aria-disabled]="!canNavigate(-1) || null" (click)="navigate(-1)"><span aria-hidden="true">{{ dir() === 'rtl' ? '›' : '‹' }}</span></button>
        <div class="kx-calendar__month" [id]="headingId" aria-live="polite" aria-atomic="true">{{ state().monthLabel }}</div>
        <button kxButton variant="Ghost" size="icon" type="button" data-calendar-nav="next" [attr.aria-label]="labels().nextMonth" [attr.aria-disabled]="!canNavigate(1) || null" (click)="navigate(1)"><span aria-hidden="true">{{ dir() === 'rtl' ? '‹' : '›' }}</span></button>
      </div>
      <table role="grid" [attr.aria-label]="ariaLabel() + ', ' + state().monthLabel" [attr.aria-multiselectable]="false">
        <thead><tr>@for (day of state().weekdays; track day.index) { <th scope="col" [attr.aria-label]="day.full">{{ day.short }}</th> }</tr></thead>
        <tbody>@for (week of state().weeks; track week[0]!.key) {
          <tr>@for (day of week; track day.key) {
            <td role="gridcell" [attr.aria-selected]="day.date && (!day.outside || showOutsideDays()) ? day.date === selectedDate() : null" [attr.aria-disabled]="day.date && (!day.outside || showOutsideDays()) && day.unavailable || null" [attr.data-outside]="day.outside || null">
              @if (day.date && (!day.outside || showOutsideDays())) {
                <button kxButton variant="Ghost" type="button" class="kx-calendar__day" [attr.data-date]="day.date" [attr.data-selected]="day.date === selectedDate()" [attr.data-today]="day.date === today()" [attr.aria-current]="day.date === today() ? 'date' : null" [attr.aria-disabled]="day.unavailable || null" [attr.aria-label]="day.label" [tabIndex]="day.date === rovingDate() ? 0 : -1" (focus)="focusDateChanged(day.date)" (click)="select(day.date)" (keydown)="onKey($event, day.date)">
                  <span>{{ day.number }}</span>@if (day.date === selectedDate()) { <span class="kx-calendar__check" aria-hidden="true">✓</span> }
                </button>
              }
            </td>
          }</tr>
        }</tbody>
      </table>
      <span class="kx-calendar__sr" role="status">{{ selectionAnnouncement() }}</span>
      <ng-content />
    </div>
  `,
})
export class KxCalendar {
    readonly month = input.required<KxCalendarMonth>();
    readonly selectedDate = input<KxCivilDate | null>(null);
    readonly today = input<KxCivilDate | null>(null);
    readonly minDate = input<KxCivilDate | null>(null);
    readonly maxDate = input<KxCivilDate | null>(null);
    readonly disabledDates = input<readonly KxCivilDate[]>([]);
    readonly disabled = input(false, { transform: booleanAttribute });
    readonly showOutsideDays = input(true, { transform: booleanAttribute });
    readonly locale = input('en-US');
    readonly dir = input<'ltr' | 'rtl'>('ltr');
    /** Explicit deterministic week start: Sunday=0 ... Saturday=6. No implicit locale/business availability. */
    readonly weekStartsOn = input(1);
    readonly ariaLabel = input('Choose date', { alias: 'aria-label' });
    readonly labels = input<KxCalendarLabels>({ previousMonth: 'Previous month', nextMonth: 'Next month', selected: 'Selected', today: 'Today', unavailable: 'Unavailable' });
    readonly selectedDateChange = output<KxCivilDate>();
    readonly monthChange = output<KxCalendarMonth>();
    protected readonly headingId = disclosureId('calendar-month');
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly doc = inject(DOCUMENT);
    private readonly focusedDate = signal<KxCivilDate | null>(null);
    private lastFocused: HTMLElement | null = null;
    private ownsFocus = false;
    private pendingFocus: {
        month: string;
        date: string;
        fromMonth: string;
    } | null = null;
    protected readonly state = computed(() => {
        const month = calendarMonth(this.month()), first = month + '-01', min = this.minDate(), max = this.maxDate();
        for (const date of [this.selectedDate(), this.today(), min, max])
            if (date !== null)
                civil(date);
        for (const date of this.disabledDates())
            civil(date);
        if (min && max && min > max)
            throw new RangeError('Calendar minimum exceeds maximum');
        if (!Number.isInteger(this.weekStartsOn()) || this.weekStartsOn() < 0 || this.weekStartsOn() > 6)
            throw new RangeError('Invalid Calendar week start');
        if (!['ltr', 'rtl'].includes(this.dir()))
            throw new RangeError('Invalid Calendar direction');
        const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(this.locale(), { ...options, calendar: 'gregory', timeZone: 'UTC' });
        const full = format({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        const dayNumber = format({ day: 'numeric' });
        const offset = (weekday(first) - this.weekStartsOn() + 7) % 7;
        const cells: CalendarDay[] = Array.from({ length: 42 }, (_, index) => {
            const date = addDays(first, index - offset), outside = !!date && date.slice(0, 7) !== month;
            const number = date ? dayNumber.format(presentationDate(date)) : '';
            const unavailable = !!date && this.unavailable(date);
            const modifiers = [date === this.selectedDate() ? this.labels().selected : '', date === this.today() ? this.labels().today : '', unavailable ? this.labels().unavailable : ''].filter(Boolean);
            return { key: date ?? 'boundary-' + index, date, outside, number, unavailable, label: date ? `${number}, ${full.format(presentationDate(date))}${modifiers.length ? ', ' + modifiers.join(', ') : ''}` : '' };
        });
        const weekdays = Array.from({ length: 7 }, (_, index) => {
            const day = (this.weekStartsOn() + index) % 7, date = presentationDate(addDays('2026-11-29', day)!);
            return { index: day, full: format({ weekday: 'long' }).format(date), short: format({ weekday: 'narrow' }).format(date) };
        });
        return { monthLabel: format({ month: 'long', year: 'numeric' }).format(presentationDate(first)), cells, weekdays, weeks: Array.from({ length: 6 }, (_, i) => cells.slice(i * 7, i * 7 + 7)) };
    });
    protected readonly rovingDate = computed(() => {
        const visible = this.state().cells.filter(day => day.date && (!day.outside || this.showOutsideDays())).map(day => day.date!);
        return [this.focusedDate(), this.selectedDate(), this.today(), this.month() + '-01'].find(date => date !== null && visible.includes(date)) ?? visible[0]!;
    });
    protected readonly selectionAnnouncement = computed(() => {
        const date = this.selectedDate();
        if (!date)
            return '';
        return this.labels().selected + ': ' + new Intl.DateTimeFormat(this.locale(), { calendar: 'gregory', timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }).format(presentationDate(date));
    });
    constructor() {
        // Moving a keyed row can blur a still-connected date. Restore only while this Calendar
        // owns focus; explicit outside pointer/focus/window interaction revokes that ownership.
        const clearOwnership = () => { this.ownsFocus = false; this.pendingFocus = null; };
        const outsideInteraction = (event: Event) => { if (!this.host.contains(event.target as Node))
            clearOwnership(); };
        this.doc.addEventListener('pointerdown', outsideInteraction, true);
        this.doc.addEventListener('focusin', outsideInteraction, true);
        this.doc.defaultView?.addEventListener('blur', clearOwnership);
        inject(DestroyRef).onDestroy(() => {
            this.doc.removeEventListener('pointerdown', outsideInteraction, true);
            this.doc.removeEventListener('focusin', outsideInteraction, true);
            this.doc.defaultView?.removeEventListener('blur', clearOwnership);
        });
        effect(() => {
            this.state();
            this.showOutsideDays();
            const active = this.doc.activeElement as HTMLElement | null;
            if (active && this.host.contains(active) && active.hasAttribute('data-date'))
                this.lastFocused = active;
        });
        afterRenderEffect({ write: () => {
                this.state();
                this.rovingDate();
                const active = this.doc.activeElement, pending = this.pendingFocus;
                if (pending && pending.month === this.month()) {
                    this.pendingFocus = null;
                    if (this.ownsFocus && (this.host.contains(active) || active === this.doc.body))
                        this.focus(pending.date);
                }
                else {
                    if (pending && this.month() !== pending.fromMonth)
                        this.pendingFocus = null;
                    if (this.ownsFocus && this.lastFocused && (active === this.doc.body || !active))
                        this.focus(this.rovingDate());
                }
            } });
    }
    protected unavailable(date: KxCivilDate): boolean {
        return this.disabled() || !!this.minDate() && date < this.minDate()! || !!this.maxDate() && date > this.maxDate()! || this.disabledDates().includes(date);
    }
    protected canNavigate(delta: number): boolean {
        const next = shiftMonth(this.month(), delta);
        return !this.disabled() && !!next && (delta < 0 ? !this.minDate() || next >= this.minDate()!.slice(0, 7) : !this.maxDate() || next <= this.maxDate()!.slice(0, 7));
    }
    protected navigate(delta: number): void { if (this.canNavigate(delta))
        this.monthChange.emit(shiftMonth(this.month(), delta)!); }
    protected select(date: KxCivilDate): void {
        // Recheck supplied state at activation time. No optimistic selection, clearing or business authority.
        civil(date);
        if (this.unavailable(date))
            return;
        this.selectedDateChange.emit(date);
    }
    protected onFocusIn(event: FocusEvent): void { this.ownsFocus = true; const target = event.target as HTMLElement; if (target.hasAttribute('data-date'))
        this.lastFocused = target; }
    protected onFocusOut(event: FocusEvent): void { if (event.relatedTarget && !this.host.contains(event.relatedTarget as Node)) {
        this.ownsFocus = false;
        this.pendingFocus = null;
    } }
    protected focusDateChanged(date: KxCivilDate): void {
        this.focusedDate.set(date);
        // Keep the native tab sequence current even when rapid key events precede zoneless rendering.
        for (const button of this.host.querySelectorAll<HTMLButtonElement>('button[data-date]'))
            button.tabIndex = button.dataset['date'] === date ? 0 : -1;
    }
    private focus(date: KxCivilDate): void { const target = this.host.querySelector<HTMLButtonElement>(`button[data-date="${date}"]`); if (target) {
        this.focusedDate.set(date);
        target.focus({ preventScroll: true });
    } }
    protected onKey(event: KeyboardEvent, date: KxCivilDate): void {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
            return;
        this.ownsFocus = this.host.contains(this.doc.activeElement);
        const horizontal = this.dir() === 'rtl' ? -1 : 1;
        let target: KxCivilDate | null;
        switch (event.key) {
            case 'ArrowLeft':
                target = addDays(date, -horizontal);
                break;
            case 'ArrowRight':
                target = addDays(date, horizontal);
                break;
            case 'ArrowUp':
                target = addDays(date, -7);
                break;
            case 'ArrowDown':
                target = addDays(date, 7);
                break;
            case 'Home':
                target = addDays(date, -((weekday(date) - this.weekStartsOn() + 7) % 7));
                break;
            case 'End':
                target = addDays(date, 6 - ((weekday(date) - this.weekStartsOn() + 7) % 7));
                break;
            case 'PageUp':
                target = moveMonth(date, -1);
                break;
            case 'PageDown':
                target = moveMonth(date, 1);
                break;
            default: return; // Enter/Space use native button activation and the same guarded click path.
        }
        event.preventDefault();
        if (!target)
            return;
        const month = target.slice(0, 7);
        if (month !== this.month()) {
            const delta = month > this.month() ? 1 : -1;
            if (!this.canNavigate(delta))
                return;
            this.pendingFocus = { month, date: target, fromMonth: this.month() };
            this.monthChange.emit(month);
        }
        else
            this.focus(target);
    }
}
