import test from 'node:test';
import assert from 'node:assert/strict';
import {fuseVehicles} from '../src/hybridVehicles.js';
const now=1800000000000;
const v={id:'trip:day',line:'6',lat:39.75,lon:-8.81,estimated:true,positionSource:'scheduled'};
const s={vehicleKey:v.id,line:'6',lat:39.76,lon:-8.82,timestamp:now-1000,source:'passenger',serverVerified:true,independentSessions:2};
test('no evidence preserves estimate',()=>assert.deepEqual(fuseVehicles([v],[],now),[v]));
test('single passenger cannot replace estimate',()=>assert.deepEqual(fuseVehicles([v],[{...s,independentSessions:1}],now),[v]));
test('stale and unverified evidence ignored',()=>assert.deepEqual(fuseVehicles([v],[{...s,timestamp:now-91000},{...s,serverVerified:false}],now),[v]));
test('official wins and no duplicate is added',()=>{const result=fuseVehicles([v],[s,{...s,source:'official',lat:39.77}],now);assert.equal(result.length,1);assert.equal(result[0].lat,39.77);assert.equal(result[0].positionSource,'official');assert.equal(result[0].etaEstimated,true)});
test('corroborated passenger signal replaces only exact vehicle',()=>{const other={...v,id:'other'};const result=fuseVehicles([v,other],[s],now);assert.equal(result[0].positionSource,'passenger');assert.deepEqual(result[1],other)});
test('wrong line ignored',()=>assert.deepEqual(fuseVehicles([v],[{...s,line:'26'}],now),[v]));

test('wrong line cannot override a valid signal for the same vehicle',()=>{const result=fuseVehicles([v],[s,{...s,source:'official',line:'26'}],now);assert.equal(result[0].positionSource,'passenger')});
test('unmatched trip never creates a new marker',()=>assert.deepEqual(fuseVehicles([v],[{...s,vehicleKey:'unmatched',source:'official'}],now),[v]));

const identified={...v,tripId:'t6',serviceDate:'2026-12-01',routeId:'r6',directionId:'0'};
const official={...s,source:'official',vehicleId:'bus-12'};
test('structured trip and service day match without legacy key',()=>{const {vehicleKey,...signal}=official;const out=fuseVehicles([identified],[{...signal,tripId:'t6',serviceDate:'2026-12-01',routeId:'r6',directionId:'0'}],now);assert.equal(out[0].observedVehicleId,'bus-12')});
test('wrong service day or direction cannot overwrite schedule',()=>{for(const fields of [{serviceDate:'2026-12-02'},{directionId:'1'},{routeId:'r9'},{tripId:'wrong'}])assert.deepEqual(fuseVehicles([identified],[{...official,...fields}],now),[identified])});
test('one physical bus cannot claim two trips at once',()=>{const other={...identified,id:'other',tripId:'t7'};assert.deepEqual(fuseVehicles([identified,other],[official,{...official,vehicleKey:'other'}],now),[identified,other])});
test('physical vehicle identity conflict preserves estimate',()=>assert.deepEqual(fuseVehicles([identified],[official,{...official,vehicleId:'bus-13'}],now),[identified]));
test('trip-only signal cannot be matched without service day',()=>{const {vehicleKey,...signal}=official;assert.deepEqual(fuseVehicles([identified],[{...signal,tripId:'t6'}],now),[identified])});

test('only a matched fresh official delay changes ETA in hybrid motor',()=>{const trip={...identified,nextArrival:'12:10:00',finalArrival:'12:20:00',etaMinutes:5,etaSeconds:300,remainingStops:[{sequence:2,time:'12:10',minutes:5,remainingSeconds:300,scheduledSeconds:43800}]};const result=fuseVehicles([trip],[{...official,delaySeconds:120,nextStopSequence:2}],now)[0];assert.equal(result.etaMinutes,7);assert.equal(result.etaSource,'official-delay');assert.equal(result.positionSource,'official');assert.equal(fuseVehicles([trip],[{...s,delaySeconds:120,nextStopSequence:2}],now)[0].etaMinutes,5);assert.equal(fuseVehicles([trip],[],now)[0].etaMinutes,5)});
