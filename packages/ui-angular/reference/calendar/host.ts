import { Component, computed, signal } from '@angular/core';
import { KxButton, KxCalendar, type KxCalendarLabels } from '../../src/public-api';
interface State {
    month: string;
    selected: string | null;
    today: string | null;
    min: string | null;
    max: string | null;
    disabledDates: string[];
    locale: string;
    dir: 'ltr' | 'rtl';
    week: number;
    outside: boolean;
    disabled: boolean;
    selectionMode: 'accept' | 'reject' | 'delay';
    monthMode: 'accept' | 'reject' | 'delay';
}
const initial: State = { month: '2026-11', selected: '2026-11-18', today: '2026-11-29', min: null, max: null, disabledDates: ['2026-11-19'], locale: 'en-US', dir: 'ltr', week: 1, outside: true, disabled: false, selectionMode: 'accept', monthMode: 'accept' };
@Component({ selector: 'p4-host', imports: [KxCalendar, KxButton], template: `
  <main [attr.dir]="state().dir" [attr.lang]="state().locale">
    <h1>Controlled Gregorian Calendar acceptance</h1>
    <button kxButton id="before" type="button">Before calendar</button>
    <section data-main-calendar aria-label="Synthetic controlled date selection">
      <kx-calendar [month]="state().month" [selectedDate]="state().selected" [today]="state().today" [minDate]="state().min" [maxDate]="state().max" [disabledDates]="state().disabledDates" [locale]="state().locale" [dir]="state().dir" [weekStartsOn]="state().week" [showOutsideDays]="state().outside" [disabled]="state().disabled" [labels]="labels()" [aria-label]="state().locale.startsWith('ar') ? 'اختيار التاريخ الميلادي' : 'Choose supplied Gregorian date'" (selectedDateChange)="choose($event)" (monthChange)="navigate($event)" />
    </section>
    <button kxButton id="after" type="button">After calendar</button>
    <p id="accepted">Supplied selection: <bdi>{{ state().selected ?? 'Not supplied' }}</bdi></p>
    <p>This synthetic UI emits intent only. No appointment, eligibility or booking is created.</p>
    <form data-calendar-form (submit)="reviewForm($event)">
      <h2>Product-owned controlled form composition</h2>
      <kx-calendar [month]="formMonth()" [selectedDate]="formSelected()" [today]="'2026-11-29'" [aria-label]="'Form supplied Gregorian date'" (selectedDateChange)="formSelected.set($event)" (monthChange)="formMonth.set($event)" />
      <input type="hidden" name="civilDate" [value]="formSelected() ?? ''" />
      <button kxButton id="form-review" type="submit">Review supplied date</button>
      <output id="form-result">{{ reviewedDate }}</output>
      <p>The parent owns form serialization. Calendar is not a ControlValueAccessor or a booking service.</p>
    </form>
    <div class="industry-examples">@for (example of examples; track example.name) {
      <section [attr.data-industry]="example.name" lang="en" dir="ltr"><h2>{{ example.name }}</h2><p>{{ example.purpose }}</p>
      <kx-calendar [month]="'2026-11'" [selectedDate]="example.date" [minDate]="'2026-11-01'" [maxDate]="'2026-12-31'" [disabledDates]="['2026-11-19']" [aria-label]="example.name + ' supplied date'" />
      </section>
    }</div>
  </main>
` })
export class CalendarHost {
    readonly state = signal<State>({ ...initial });
    readonly formMonth = signal('2026-11');
    readonly formSelected = signal<string | null>(null);
    reviewedDate = ''; formSubmissions: string[] = [];
    reviewForm(event: Event) { event.preventDefault(); this.reviewedDate = String(new FormData(event.target as HTMLFormElement).get('civilDate') ?? ''); this.formSubmissions.push(this.reviewedDate); }

    readonly labels = computed<KxCalendarLabels>(() => this.state().locale.startsWith('ar') ? { previousMonth: 'الشهر السابق', nextMonth: 'الشهر التالي', selected: 'محدد', today: 'اليوم', unavailable: 'غير متاح' } : this.state().locale.startsWith('de') ? { previousMonth: 'Vorheriger Monat', nextMonth: 'Nächster Monat', selected: 'Ausgewählt', today: 'Heute', unavailable: 'Nicht verfügbar' } : { previousMonth: 'Previous month', nextMonth: 'Next month', selected: 'Selected', today: 'Today', unavailable: 'Unavailable' });
    selections: string[] = [];
    months: string[] = [];
    readonly examples = [{ name: 'Healthcare administration', date: '2026-11-18', purpose: 'Supplied administrative appointment date; no clinical eligibility.' }, { name: 'Government', date: '2026-11-20', purpose: 'Service date and supplied permitted boundary; no service rules.' }, { name: 'Education', date: '2026-11-23', purpose: 'Class or assessment date; no academic eligibility.' }, { name: 'Enterprise operations', date: '2026-11-24', purpose: 'Work-order, maintenance or review date; no scheduling engine.' }, { name: 'Commerce and travel', date: '2026-11-25', purpose: 'Supplied date for future composition; no inventory, pricing or reservation.' }];
    constructor() { (window as unknown as {
        p4: unknown;
    }).p4 = { set: (patch: Partial<State>) => this.state.update(s => ({ ...s, ...patch })), snapshot: () => ({ ...this.state(), selections: [...this.selections], months: [...this.months] }), clearIntents: () => { this.selections = []; this.months = []; } }; (window as unknown as { p6: unknown }).p6 = { set: (selected: string | null, month: string) => { this.formSelected.set(selected); this.formMonth.set(month); }, snapshot: () => ({ selected: this.formSelected(), month: this.formMonth(), submissions: [...this.formSubmissions] }) }; }
    choose(date: string) { this.selections.push(date); if (this.state().selectionMode === 'accept')
        this.state.update(s => ({ ...s, selected: date })); }
    navigate(month: string) { this.months.push(month); if (this.state().monthMode === 'accept')
        this.state.update(s => ({ ...s, month })); }
}
