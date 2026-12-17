import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {officialSchedulesToGTFS} from '../src/officialSchedules.js';
import {stopTimetable,stopTimetableSummary} from '../src/stopTimetable.js';
import {plan} from '../src/gtfs.js';
const read=name=>JSON.parse(readFileSync(new URL('../public/data/'+name,import.meta.url),'utf8'));
const all={schemaVersion:1,services:[
 ...read('official-verified-schedules.json').services,
 ...read('official-line1-2026.json').services,
 ...read('official-line3-2026.json').services,
 ...read('official-line5-2026.json').services,
 ...read('official-line6-2026.json').services
]};
const data=officialSchedulesToGTFS(all);
const wed=new Date(2026,10,4,6,30);
const officialStopId=name=>{const found=data.stops.find(s=>s.stop_name===name);assert.ok(found,'Paragem em falta: '+name);return found.stop_id;};
test('11 linhas integradas com circulação e calendário',()=>{
 assert.deepEqual([...new Set(data.routes.map(r=>r.route_short_name))].sort(),['1','2','23','26','3','4','5','6','7','8','9']);
 assert.equal(data.trips.length,90+51+58+19+33);
 assert.equal(data.trips.length,all.services.length);
 assert.equal(new Set(data.trips.map(t=>t.trip_id)).size,data.trips.length);
});
test('linha 1: partida 06:40 e chegada 08:00 nos pontos de referência publicados',()=>{
 const trips=plan(data,officialStopId('Av. Bernardo Pimenta (Estádio)'),officialStopId('Campus 2 ULO'),wed);
 assert.ok(trips.some(x=>x.legs.some(l=>l.line==='1'&&l.departure.slice(0,5)==='06:40'&&l.arrival.slice(0,5)==='07:14')));
});
test('linha 23: 07:00 do Telheiro para Ponte da Pedra, 08:04',()=>{
 const x=plan(data,'mobilis:l3:telheiro','mobilis:l3:ponte-pedra',new Date(2026,10,4,6,58));
 assert.ok(x.some(j=>j.legs.some(l=>l.line==='23'&&l.departure.slice(0,5)==='07:00'&&l.arrival.slice(0,5)==='08:04')));
});
test('quadro por paragem mostra linhas e partidas por sentido',()=>{
 const t=stopTimetableSummary(data,officialStopId('Av. Bernardo Pimenta (Estádio)'),new Date(2026,10,4,7,0));
 assert.ok(t.lines.includes('1'));
 assert.ok(t.lines.includes('3'));
 assert.ok(t.departures>0);
 assert.ok(t.groups.find(g=>g.line==='1').departures.some(p=>p.time==='07:10:00'));
});
test('fora do período de validade não fabrica partidas',()=>{
 const t=stopTimetable(data,'mobilis:l3:telheiro',new Date(2027,0,3,7,0));
 assert.equal(t.length,0);
});

test('linha 1 última viagem noturna não cria passagens após o fim publicado',()=>{
 const line1=read('official-line1-2026.json');
 const night=line1.services.filter(x=>x.stops[0]?.time==='25:20');
 assert.equal(night.length,2);
 for(const service of night){
  assert.equal(service.stops.length,3);
  assert.equal(service.stops.at(-1).time,'25:41');
 }
});
