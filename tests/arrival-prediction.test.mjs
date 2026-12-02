import test from 'node:test';
import assert from 'node:assert/strict';
import {predictArrival} from '../src/arrivalPrediction.js';
const now=1800000000000;
const v={nextArrival:'23:59:30',finalArrival:'24:10:00',etaMinutes:2,etaSeconds:90,remainingStops:[{sequence:2,time:'23:59:30',minutes:2,remainingSeconds:90},{sequence:3,time:'24:10:00',minutes:12,remainingSeconds:720}]};
const s={source:'official',serverVerified:true,timestamp:now-5000,delaySeconds:120,nextStopSequence:'2'};
test('fresh matched official delay shifts predictions across midnight',()=>{const out=predictArrival(v,s,now);assert.equal(out.nextArrival,'24:01:30');assert.equal(out.finalArrival,'24:12:00');assert.equal(out.etaMinutes,4);assert.equal(out.remainingStops[0].minutes,4);assert.equal(out.etaSource,'official-delay');assert.equal(v.nextArrival,'23:59:30')});
test('coordinates or community signal do not imply delay',()=>{for(const signal of [{...s,delaySeconds:undefined},{...s,source:'passenger'},{...s,serverVerified:false}])assert.strictEqual(predictArrival(v,signal,now),v)});
test('stale or conflicting next stop rejects delay',()=>{for(const signal of [{...s,timestamp:now-61000},{...s,nextStopSequence:'3'},{...s,delaySeconds:-60},{...s,delaySeconds:1900}])assert.strictEqual(predictArrival(v,signal,now),v)});
