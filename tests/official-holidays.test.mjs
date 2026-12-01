import test from 'node:test';
import assert from 'node:assert/strict';
import {portuguesePublicHolidays,officialSchedulesToGTFS} from '../src/officialSchedules.js';
import {activeService} from '../src/gtfs.js';
test('Portuguese national holidays 2026',()=>assert.deepEqual(portuguesePublicHolidays(2026),['20260101','20260403','20260405','20260425','20260501','20260604','20260610','20260815','20261005','20261101','20261201','20261208','20261225']));
test('holiday selects Sunday and daily schedules, not weekday or Saturday',()=>{
 const services=['weekdays','saturday','sunday','daily'].map(days=>({id:days,line:'6',source:'https://mobilis.pt/test',validFrom:'20260101',validUntil:'20261231',days,direction:'Leiria → Azoia',stops:[{stopId:'a',stopName:'A',time:'10:00'},{stopId:'b',stopName:'B',time:'10:25'}]}));
 const data=officialSchedulesToGTFS({schemaVersion:1,services});
 for(const [date,expected] of [[new Date(2026,11,1,12),[false,false,true,true]],[new Date(2026,11,2,12),[true,false,false,true]],[new Date(2026,5,4,12),[false,false,true,true]]]){
 assert.deepEqual(data.trips.map(t=>activeService(t.service_id,date,data.calendar,data.calendarDates)),expected);
 }
});
