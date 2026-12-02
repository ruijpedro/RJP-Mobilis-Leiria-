import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {officialSchedulesToGTFS,mergeOfficialGTFS} from '../src/officialSchedules.js';
import {legacyOfficialTripIds} from '../src/legacyOfficialTripIds.js';
import {interpolatePublishedStops} from '../src/interpolateStopTimes.js';
import {buildEstimatedVehicleIndex,estimatedVehicles} from '../src/estimatedVehicles.js';
const read=n=>JSON.parse(readFileSync(new URL('../public/data/'+n,import.meta.url),'utf8'));
const l3=read('official-line3-2026.json').services;
const all=['official-verified-schedules.json','official-line1-2026.json','official-line3-2026.json','official-line5-2026.json','official-line6-2026.json'].flatMap(n=>read(n).services);
test('line 3 has 17 weekday runs per direction and partial weekend services',()=>{
 for(const direction of ['Telheiro → Ponte da Pedra','Ponte da Pedra → Telheiro'])assert.equal(l3.filter(s=>s.days==='weekdays'&&s.direction===direction).length,17);
 assert.equal(l3.filter(s=>s.days==='saturday').length,14);
 assert.equal(l3.filter(s=>s.days==='sunday').length,10);
});
test('existing official trip IDs remain stable after adding services',()=>{
 const data=officialSchedulesToGTFS({schemaVersion:1,services:all});
 const ids=new Set(data.trips.map(t=>t.trip_id));
 assert.equal(ids.size,data.trips.length);
 for(const s of all)if(Object.hasOwn(legacyOfficialTripIds,s.id))assert.ok(ids.has('official-trip-'+legacyOfficialTripIds[s.id]));
 assert.ok(data.trips.some(t=>t.trip_id.startsWith('official-trip-added-')));
});
test('field observation 2026-12-02 at 18:03 has a scheduled line 3 vehicle approaching the stadium',()=>{
 const official=officialSchedulesToGTFS({schemaVersion:1,services:all});
 const raw=read('osm-stops-leiria.json'),net=read('osm-network.json');
 const stops=Array.isArray(raw)?raw:raw.stops||raw.elements||[];
 const routes=Array.isArray(net)?net:net.routes||[];
 const data=interpolatePublishedStops(mergeOfficialGTFS(read('mobilis-sample.json'),official),read('published-stop-sequences.json'),{osmStops:stops});
 const index=buildEstimatedVehicleIndex(data,stops,routes);
 const diagnostic={};
 const vehicles=estimatedVehicles(index,data,new Date('2026-12-02T18:03:00Z'),diagnostic);
 assert.ok(vehicles.some(v=>v.line==='3'&&v.headsign.includes('Telheiro')&&v.positionSource==='scheduled'));
 assert.ok(vehicles.filter(v=>v.line==='23').length>=2);
 assert.equal(diagnostic['3'].mapped,diagnostic['3'].scheduled);
 console.log('18:03 field regression',JSON.stringify(vehicles.filter(v=>['3','23'].includes(v.line)).map(v=>({line:v.line,nextStop:v.nextStop,arrival:v.nextArrival,lat:v.lat,lon:v.lon,source:v.positionSource}))));
});
