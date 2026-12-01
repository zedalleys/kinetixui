import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { CalendarHost } from './host';
bootstrapApplication(CalendarHost, { providers: [provideZonelessChangeDetection()] }).catch(error => { console.error(error); throw error; });
