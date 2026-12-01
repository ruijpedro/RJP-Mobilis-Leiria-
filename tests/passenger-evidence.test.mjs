import test from 'node:test';
import assert from 'node:assert/strict';
import {assessPassengerEvidence,localPassengerPosition} from '../src/passengerEvidence.js';
const now=1800000000000;
const samples=()=>[0,15,30].map((t,i)=>({timestamp:now-30000+t*1000,kind:'onboard',consent:true,accuracy:10,routeDistance:15,lat:39.75+i*.0005,lon:-8.81,tripId:'6-test',sessionId:'test'}));
test('coherent GPS is candidate only',()=>assert.deepEqual(assessPassengerEvidence(samples(),now),{status:'candidate',source:'passenger',tripId:'6-test',verified:false}));
test('mock GPS rejected',()=>{const s=samples();s[1].mock=true;assert.equal(assessPassengerEvidence(s,now).status,'rejected')});
test('sighting cannot become onboard GPS',()=>assert.equal(assessPassengerEvidence(samples().map(s=>({...s,kind:'sighting'})),now).status,'insufficient'));
test('consent required',()=>assert.equal(assessPassengerEvidence(samples().map(s=>({...s,consent:false})),now).status,'insufficient'));
test('stale samples ignored',()=>assert.equal(assessPassengerEvidence(samples(),now+180000).status,'insufficient'));
test('implausible movement rejected',()=>{const s=samples();s[1].lat=40;assert.equal(assessPassengerEvidence(s,now).status,'rejected')});
test('mixed trips ambiguous',()=>{const s=samples();s[1].tripId='26';assert.equal(assessPassengerEvidence(s,now).status,'ambiguous')});

test('stationary phone does not establish movement',()=>assert.equal(assessPassengerEvidence(samples().map(s=>({...s,lat:39.75})),now).status,'stationary'));
test('latest inaccurate sample invalidates previous candidate',()=>assert.equal(localPassengerPosition([...samples(),{...samples()[2],timestamp:now+1000,accuracy:80}],now+1000),null));
test('stale or future measurements cannot produce a local marker',()=>{assert.equal(localPassengerPosition(samples(),now+31000),null);assert.equal(localPassengerPosition(samples(),now-1000),null)});
test('GPS candidate exposes local position only, never verified bus GPS',()=>{const p=localPassengerPosition(samples(),now);assert.equal(p.source,'local-passenger');assert.equal(p.verified,false);assert.equal(p.lat,samples().at(-1).lat)});
test('large gaps in samples cannot establish continuity',()=>{const s=samples();s[0].timestamp=now-80000;assert.equal(assessPassengerEvidence(s,now).status,'insufficient')});
