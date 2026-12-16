import test from 'node:test';
import assert from 'node:assert/strict';
import {auditGTFS} from '../src/gtfsAudit.js';
test('audit separates estimates and counts reverse route under line 3',()=>{
const data={routes:[{route_id:'r',route_short_name:'23'}],stops:[{stop_id:'s'}],trips:[{trip_id:'t',route_id:'r',service_id:'a'}],calendarDates:[{service_id:'a',date:'20261216',exception_type:'1'}],stopTimes:[{trip_id:'t',stop_id:'s',departure_time:'12:00:00',timepoint:'0'}]};
const r=auditGTFS(data,new Date(2026,11,16));assert.equal(r.lines[2].trips,1);assert.equal(r.lines[2].estimated,1);assert.equal(r.lines[2].scheduled,0);assert.equal(r.lines[0].trips,0);
});
test('inactive services and broken references are not counted',()=>{
const r=auditGTFS({stopTimes:[{trip_id:'missing',stop_id:'missing'}]},new Date(2026,11,16));assert.equal(r.errors.unknownTrip,1);assert.equal(r.errors.unknownStop,1);assert.equal(r.lines.every(l=>l.trips===0),true);
});
