import {Component,signal} from '@angular/core';
import {KxTimeline,KxTimelineItem} from '../lib/content';
@Component({imports:[KxTimeline,KxTimelineItem],template:`<ol kxTimeline dir="rtl"><li kxTimelineItem title="Review" [status]="status()"></li><li kxTimelineItem title="Interview" status="skipped"></li></ol>`})
export class TimelineHost {status=signal<'current'|'error'>('current');}

