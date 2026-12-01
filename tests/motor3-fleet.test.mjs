import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {interpolatePublishedStops} from '../src/interpolateStopTimes.js';
import {officialSchedulesToGTFS,mergeOfficialGTFS} from '../src/officialSchedules.js';
import {buildEstimatedVehicleIndex,estimatedVehicles} from '../src/estimatedVehicles.js';
const dir=new URL('../public/data/',import.meta.url);
const read=n=>JSON.parse(readFileSync(new URL(n,dir),'utf8'));
test('fleet coverage by line and service day',()=>{
 const services=readdirSync(dir).filter(n=>/^official-(line\d+-2026|verified-schedules)\.json$/.test(n)).flatMap(n=>read(n).services);
 const official=officialSchedulesToGTFS({schemaVersion:1,services});
 const raw=read('osm-stops-leiria.json'),net=read('osm-network.json');
 const stops=Array.isArray(raw)?raw:raw.stops||raw.elements||[];
 const routes=Array.isArray(net)?net:net.routes||[];
 const data=interpolatePublishedStops(mergeOfficialGTFS(read('mobilis-sample.json'),official),read('published-stop-sequences.json'),{osmStops:stops});
 const index=buildEstimatedVehicleIndex(data,stops,routes);
 for(const line of ['3','4','5','6','7','8']){const missing=new Map();for(const t of index.filter(t=>String(t.route?.route_short_name)===line))for(const row of t.rows)if(!row.point)missing.set(row.name,(missing.get(row.name)||0)+1);console.log('Missing anchors line '+line+': '+JSON.stringify([...missing].sort((a,b)=>b[1]-a[1]).slice(0,30)));}
 console.log('Coordinate anchors:',index.reduce((n,t)=>n+t.rows.filter(r=>r.point).length,0));
 for(const time of ['07:00','07:01','07:05','07:10','17:30','18:00','18:24','19:00']){
 const diagnostic={};const vehicles=estimatedVehicles(index,data,new Date('2026-11-30T'+time+':00Z'),diagnostic);
 console.log('Monday snapshot '+time,JSON.stringify({diagnostic,vehicles:vehicles.map(v=>({line:v.line,lat:v.lat,lon:v.lon,nextStop:v.nextStop})),line4:index.filter(t=>String(t.route?.route_short_name)==='4').slice(0,1).map(t=>t.rows.map(r=>({name:r.name,point:r.point,arrival:r.arrival})))}));
 }
 const targetLines=['1','2','3','4','5','6','7','8','9','23','26'];
 const gaps=[];
 const byDate=new Map();
 for(const date of ['2026-11-27','2026-11-28','2026-11-29','2026-12-01','2026-12-02','2026-12-08']){
 const stats=Array.from({length:targetLines.length},()=>({scheduled:0,mapped:0,peak:0}));
 for(let minute=0;minute<1440;minute+=1){
 const d={},now=new Date(date+'T'+String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')+':00Z');
 estimatedVehicles(index,data,now,d);
 for(let i=0;i<targetLines.length;i++){const x=d[targetLines[i]]||{};stats[i].scheduled+=x.scheduled||0;stats[i].mapped+=x.mapped||0;stats[i].peak=Math.max(stats[i].peak,x.mapped||0);}
 }
 byDate.set(date,stats);
 console.log(date,JSON.stringify(stats.map((s,i)=>({line:targetLines[i],...s}))));
 for(let i=0;i<targetLines.length;i++)if(stats[i].mapped!==stats[i].scheduled||(date==='2026-11-27'&&!stats[i].scheduled))gaps.push({date,line:targetLines[i],...stats[i]});
 }
 for(const holiday of ['2026-12-01','2026-12-08'])assert.deepEqual(byDate.get(holiday),byDate.get('2026-11-29'),'Holiday fleet must match Sunday service');
 // Wednesday follows a holiday; Friday follows a weekday. Overnight trips
 // may differ, so compare daytime service separately rather than whole civil days.
 for(let minute=180;minute<1440;minute++){
  const time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  const counts=date=>{const d={};estimatedVehicles(index,data,new Date(date+'T'+time+':00Z'),d);return d;};
  assert.deepEqual(counts('2026-12-02'),counts('2026-11-27'),'Weekday daytime fleet '+time);
 }
 if(process.env.REQUIRE_FULL_FLEET==='1')assert.deepEqual(gaps,[],'Incomplete scheduled fleet coverage');
});
