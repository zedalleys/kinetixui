import assert from 'node:assert/strict';
import {civil,isLeapYear,addDays,shiftMonth,weekday,presentationDate} from '../packages/ui-angular/src/lib/calendar-date.ts';
const id=process.argv[2];
switch(id){
 case 'invalid-date': assert.throws(()=>civil('2026-02-30'),RangeError,'ASSERTION reject-impossible-date');break;
 case 'century-leap': assert.equal(isLeapYear(1900),false,'ASSERTION century-leap-rule');assert.equal(isLeapYear(2000),true,'ASSERTION four-century-leap');break;
 case 'month-boundary': assert.equal(addDays('2026-04-30',1),'2026-05-01','ASSERTION month-boundary');break;
 case 'year-boundary': assert.equal(shiftMonth('2026-12',1),'2027-01','ASSERTION year-boundary');break;
 case 'week-start': assert.equal(weekday('2026-11-29'),0,'ASSERTION weekday-origin');break;
 default:throw Error('unknown civil control');
}
console.log('PASS '+id);
