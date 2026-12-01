import '@angular/compiler';
import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { Host } from './host';
bootstrapApplication(Host,{providers:[provideZonelessChangeDetection()]}).catch(console.error);
