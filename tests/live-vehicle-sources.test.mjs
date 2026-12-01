import test from 'node:test';
import assert from 'node:assert/strict';
import {configuredVehicleSources,normalizeVehicleSignals,nextSourceDelay,startVehicleSources} from '../src/liveVehicleSources.js';
const now=1800000000000;
const s={vehicleKey:'trip:day',line:'6',lat:39.75,lon:-8.81,timestamp:now-1000,source:'official',serverVerified:true};
const payload=(...vehicles)=>({schemaVersion:1,vehicles});
test('sources are disabled by default and refuse credentials and non HTTPS',()=>{assert.deepEqual(configuredVehicleSources({}),[]);assert.deepEqual(configuredVehicleSources({VITE_MOBILIS_OFFICIAL_GATEWAY:'http://example.test',VITE_MOBILIS_COMMUNITY_GATEWAY:'https://example.test/?token=abc'}),[]);assert.equal(configuredVehicleSources({VITE_MOBILIS_OFFICIAL_GATEWAY:'https://example.test/feed'}).length,1)});
test('only current signals from the configured source accepted',()=>{assert.equal(normalizeVehicleSignals(payload(s,{...s,timestamp:now-91000},{...s,source:'passenger'},{...s,serverVerified:false},{...s,lat:0}), 'official',now).length,1)});
test('community signals require corroboration',()=>{assert.equal(normalizeVehicleSignals(payload({...s,source:'passenger',independentSessions:1}), 'passenger',now).length,0)});
test('unknown or oversized schema rejected',()=>{assert.deepEqual(normalizeVehicleSignals({vehicles:[s]},'official',now),[]);assert.deepEqual(normalizeVehicleSignals(payload(...Array(501).fill(s)),'official',now),[])});
test('rate limit respects retry after with bounded exponential delay',()=>{assert.equal(nextSourceDelay(429,0,'180',now),180000);assert.equal(nextSourceDelay(429,9,'99999',now),900000)});
test('disabled gateway never makes requests',()=>{let calls=0;const stop=startVehicleSources([],()=>{}, {fetcher:()=>{calls++}});stop();assert.equal(calls,0)});
test('gateway publishes normalized data and stops polling on cleanup',async()=>{let stop;const received=new Promise(resolve=>{stop=startVehicleSources([{source:'official',url:'https://example.test/feed'}],(signals)=>{if(signals.length)resolve(signals)}, {now:()=>now,fetcher:async()=>({ok:true,text:async()=>JSON.stringify(payload(s))})})});try{assert.equal((await received)[0].vehicleKey,s.vehicleKey)}finally{stop()}});

test('structured trip identity accepted without legacy key, incomplete identity rejected',()=>{const {vehicleKey,...signal}=s;const result=normalizeVehicleSignals(payload({...signal,tripId:'t6',serviceDate:'2026-12-01',vehicleId:'b12'},{...signal,tripId:'t6'}),'official',now);assert.equal(result.length,1);assert.equal(result[0].vehicleId,'b12')});
