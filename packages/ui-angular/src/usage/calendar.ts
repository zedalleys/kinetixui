import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { KxCalendar } from '../lib/calendar';

// kx-usage:calendar-demo
@Component({
  selector: 'app-calendar-demo',
  imports: [KxCalendar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <kx-calendar
      aria-label="Choose a supplied Gregorian date"
      [month]="month()"
      [selectedDate]="selected()"
      [today]="'2026-11-29'"
      [minDate]="'2026-11-01'"
      [maxDate]="'2026-12-31'"
      [disabledDates]="['2026-11-19']"
      [weekStartsOn]="1"
      locale="en-US"
      dir="ltr"
      (selectedDateChange)="selected.set($event)"
      (monthChange)="month.set($event)"
    />
  `,
})
export class CalendarDemo {
  readonly month = signal('2026-11');
  readonly selected = signal<string | null>('2026-11-18');
}
// kx-usage:end
