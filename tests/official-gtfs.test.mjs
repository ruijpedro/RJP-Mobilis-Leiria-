import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeOfficialEnvelope,fetchOfficialData,isNewerOfficial,officialDateCovered} from '../src/officialGtfs.js';
import {auditGTFS} from '../src/gtfsAudit.js';
import {activeService,plan,upcoming} from '../src/gtfs.js';
import {routeShapes} from '../src/mapdata.js';
import {matchMappedStop} from '../src/stopMatching.js';
import {auditMappedStopCoverage} from '../src/mappedStopCoverage.js';
import {buildEstimatedVehicleIndex,estimatedVehicles} from '../src/estimatedVehicles.js';
import {sliceShapeByDistance} from '../src/vehicleGeometry.js';
const meta=JSON.parse(await readFile(new URL('../public/data/mobilis-official.json',import.meta.url),'utf8'));
const data=await decodeOfficialEnvelope(meta);
const sampleDate=new Date(2026,11,30,6,0);
test('official ZIP matches all declared counts and source attribution',()=>{
 assert.equal(data.sourceKind,'official-gtfs');
 assert.equal(data.routes.length,9);
 assert.equal(data.stops.length,meta.counts.stops);
 assert.equal(data.trips.length,meta.counts.trips);
 assert.equal(data.stopTimes.length,meta.counts.stopTimes);
 assert.equal(data.shapes.length,meta.counts.shapes);
 assert.equal(data.stopTimes.filter(s=>s.timeIsEstimated).length,data.estimatedStopTimes);
 assert.equal(data.estimatedStopTimes,data.stopTimes.filter(s=>s.timepoint==='0').length);
 assert.equal(data.source,meta.attribution);
 assert.deepEqual(Object.values(auditGTFS(data,sampleDate).errors),[0,0,0]);
});
test('calendar is bounded by feed_info and honours service exceptions',()=>{
 const from=data.validFrom,until=data.validUntil;
 assert(data.calendar.every(c=>c.start_date>=from&&c.end_date<=until));
 assert(data.calendarDates.every(c=>c.date>=from&&c.date<=until));
 const prior=new Date(+from.slice(0,4),+from.slice(4,6)-1,+from.slice(6,8)-1,12);
 assert(!officialDateCovered(data,prior));
 assert(data.trips.every(t=>!activeService(t.service_id,prior,data.calendar,data.calendarDates)));
 assert.equal(auditGTFS(data,prior).lines.reduce((n,r)=>n+r.trips,0),0);
 if(meta.feedVersion==='20261204'){
  assert.deepEqual(auditGTFS(data,sampleDate).lines.map(x=>x.trips),[31,27,34,10,11,19,10,4,12]); // dataset de regressão conhecido
 }
});
test('exact official stop IDs resolve even with duplicate platform names',()=>{
 const stop=data.stops[0];const association=matchMappedStop(stop,data.stops);
 assert.equal(association.stop.stop_id,stop.stop_id);
 const audit=auditMappedStopCoverage(data.stops,null,data);
 assert.equal(audit.rows.length,data.stops.length);
 assert(audit.rows.every(r=>r.platformValidated&&r.matchingDigitalStopIds[0]===r.stopId));
 assert(data.routes.every(r=>routeShapes(data,r.route_id).length>0));
});
test('real timetable and planner results use published trip and correct stop IDs',()=>{
 // Find a valid active trip, independent of future updated feed editions.
 const from=data.validFrom;
 const date=new Date(+from.slice(0,4),+from.slice(4,6)-1,+from.slice(6,8),0);
 let trip;
 for(let i=0;i<7&&!trip;i++){trip=data.trips.find(t=>activeService(t.service_id,date,data.calendar,data.calendarDates));if(!trip)date.setDate(date.getDate()+1)}
 assert(trip);
 const rows=data.stopTimes.filter(r=>r.trip_id===trip.trip_id).sort((a,b)=>+a.stop_sequence-+b.stop_sequence);
 const start=rows[0],end=rows.find((r,i)=>i>0&&r.stop_id!==start.stop_id);
 assert(upcoming(data,start.stop_id,date,1000).some(r=>r.tripId===trip.trip_id));
 const result=plan(data,start.stop_id,end.stop_id,date,0);
 assert(result.some(r=>r.legs[0].tripId===trip.trip_id));
});
test('vehicle positions are estimated using the official shape distances',()=>{
 assert.deepEqual(sliceShapeByDistance([{distance:0,point:[0,0]},{distance:100,point:[0,1]},{distance:200,point:[0,2]}],50,150),[[0,.5],[0,1],[0,1.5]]);
 const index=buildEstimatedVehicleIndex(data);
 assert.equal(index.length,data.trips.length);
 assert(index.some(t=>t.rows.some(r=>r.officialPath)));
 if(meta.feedVersion==='20261204'){
  const positions=estimatedVehicles(index,data,new Date('2026-12-30T08:30:00Z'));
  assert(positions.length>0&&positions.every(p=>p.estimated&&p.positionSource==='scheduled'));
  assert(positions.some(p=>p.geometry==='gtfs-shape'));
 }
});
test('corrupt downloads cannot replace offline copy; older versions rejected',async()=>{
 await assert.rejects(decodeOfficialEnvelope({...meta,sha256:'0'.repeat(64)}),/checksum/);
 assert.equal(isNewerOfficial(data,data),false);
 assert.equal(isNewerOfficial({...data,sha256:'0'.repeat(64),feedVersion:'20200101'},data),false);
 assert.equal(await fetchOfficialData('test',{current:data,fetchImpl:async()=>({ok:true,json:async()=>meta})}),null);
 await assert.rejects(fetchOfficialData('test',{current:data,fetchImpl:async()=>({ok:false,status:503})}),/503/);
});
