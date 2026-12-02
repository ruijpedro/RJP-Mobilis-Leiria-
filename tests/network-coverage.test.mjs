import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeNetworkCoverage} from '../src/networkCoverage.js';
test('all reference lines remain visible and no service is not full coverage',()=>{const a=summarizeNetworkCoverage(['1','23','26'],{'1':{scheduled:3,mapped:2}},[{line:'1',positionSource:'official'},{line:'1',positionSource:'scheduled'}]);assert.equal(a.length,3);assert.equal(a[0].coverage,67);assert.equal(a[0].unmapped,1);assert.equal(a[0].official,1);assert.equal(a[0].estimated,1);assert.equal(a[1].coverage,null);assert.equal(a[2].official,0)});
test('mapped scheduled service does not count as live GPS',()=>{const a=summarizeNetworkCoverage(['6'],{'6':{scheduled:1,mapped:1}},[{line:'6',positionSource:'scheduled'}])[0];assert.equal(a.coverage,100);assert.equal(a.official,0);assert.equal(a.community,0)});
