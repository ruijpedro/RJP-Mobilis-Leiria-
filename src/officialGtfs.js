import {importGTFS} from './gtfs.js';

export const OFFICIAL_ATTRIBUTION='Mobilis — CIM Região de Leiria (NAP Portugal)';
export const OFFICIAL_SOURCE='https://nap-portugal.imt-ip.pt/nap/multimodalsupplydetail/10230';
export const OFFICIAL_LICENSE='https://creativecommons.org/licenses/by/4.0/';
export const OFFICIAL_DATA_URL='https://raw.githubusercontent.com/ruijpedro/RJP-Mobilis-Leiria-/main/public/data/mobilis-official.json';
export const OFFICIAL_CACHE_KEY='official-gtfs-v1';
export const OFFICIAL_CHECK_MS=24*60*60*1000;
const day=/^\d{8}$/;
const time=/^\d{2,}:[0-5]\d:[0-5]\d$/;
const setOf=(items,key)=>new Set(items.map(item=>item[key]));
const requireThat=(condition,message)=>{if(!condition)throw Error('GTFS oficial rejeitado: '+message)};
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('');
export const officialDataExpired=(data,date=new Date())=>data?.sourceKind==='official-gtfs'&&dateKey(date)>data.validUntil;
export const officialDateCovered=(data,date)=>data?.sourceKind!=='official-gtfs'||(dateKey(date)>=data.validFrom&&dateKey(date)<=data.validUntil);
export function formatFeedDate(value){
 return day.test(String(value))?value.slice(6,8)+'/'+value.slice(4,6)+'/'+value.slice(0,4):'—';
}
export function isNewerOfficial(candidate,current){
 if(!candidate)return false;
 if(!current)return true;
 if(candidate.sha256===current.sha256)return false;
 if(candidate.feedVersion<current.feedVersion||candidate.validUntil<current.validUntil)return false;
 if(candidate.feedVersion>current.feedVersion)return true;
 return Date.parse(candidate.generatedAt)>Date.parse(current.generatedAt);
}
export function validateOfficialData(data,meta){
 requireThat(meta?.schemaVersion===1&&day.test(meta.feedVersion)&&day.test(meta.validFrom)&&day.test(meta.validUntil)&&meta.validFrom<=meta.validUntil&&Number.isFinite(Date.parse(meta.generatedAt)), 'metadados inválidos');
 requireThat(meta.sourceUrl===OFFICIAL_SOURCE&&meta.license==='CC BY 4.0'&&meta.attribution===OFFICIAL_ATTRIBUTION&&meta.licenseUrl===OFFICIAL_LICENSE,'fonte ou licença inesperada');
 const {stops,routes,trips,stopTimes,calendar,calendarDates,shapes,feedInfo,agency}=data;
 requireThat(agency.length===1&&agency[0].agency_id==='Mobilis'&&agency[0].agency_timezone==='Europe/Lisbon','operador ou fuso horário inesperado');
 requireThat(feedInfo.length===1&&feedInfo[0].feed_version===meta.feedVersion&&feedInfo[0].feed_start_date===meta.validFrom&&feedInfo[0].feed_end_date===meta.validUntil,'vigência ou versão não coincide com o ZIP');
 const ids=setOf(stops,'stop_id'),routeIds=setOf(routes,'route_id'),tripIds=setOf(trips,'trip_id'),serviceIds=setOf([...calendar,...calendarDates],'service_id'),shapeIds=setOf(shapes,'shape_id');
 requireThat(stops.length&&trips.length&&stopTimes.length&&shapes.length&&routes.length===9&&routeIds.size===9&&setOf(routes,'route_short_name').size===9&&routes.every(r=>/^[1-9]$/.test(r.route_short_name)), 'faltam dados das nove linhas');
 requireThat(ids.size===stops.length&&tripIds.size===trips.length&&!ids.has('')&&!tripIds.has('')&&!routeIds.has(''),'IDs inválidos ou duplicados');
 requireThat(stops.every(s=>Number(s.stop_lat)>=39&&Number(s.stop_lat)<=41&&Number(s.stop_lon)>=-9.5&&Number(s.stop_lon)<=-7.5),'coordenadas inválidas');
 requireThat(trips.every(t=>routeIds.has(t.route_id)&&serviceIds.has(t.service_id)&&shapeIds.has(t.shape_id)),'referências de viagens inválidas');
 requireThat(stopTimes.every(s=>ids.has(s.stop_id)&&tripIds.has(s.trip_id)&&time.test(s.arrival_time)&&time.test(s.departure_time)),'passagens inválidas');
 requireThat(setOf(stopTimes,'trip_id').size===trips.length,'viagens sem passagens');
 const expected={routes:routes.length,stops:stops.length,trips:trips.length,stopTimes:stopTimes.length,shapes:shapes.length};
 requireThat(Object.entries(expected).every(([k,v])=>meta.counts?.[k]===v),'contagens não correspondem ao ZIP');
 // O calendário original inclui dias anteriores à publicação desta edição.
 // Aplicar os limites de feed_info também às exceções, sem inventar horários.
 const boundedCalendar=calendar.map(c=>({...c,start_date:c.start_date<meta.validFrom?meta.validFrom:c.start_date,end_date:c.end_date>meta.validUntil?meta.validUntil:c.end_date})).filter(c=>c.start_date<=c.end_date);
 const boundedExceptions=calendarDates.filter(c=>c.date>=meta.validFrom&&c.date<=meta.validUntil);
 return {...data,calendar:boundedCalendar,calendarDates:boundedExceptions,
  stopTimes:stopTimes.map(s=>({...s,timeIsEstimated:s.timepoint==='0'})),
  estimatedStopTimes:stopTimes.filter(s=>s.timepoint==='0').length,
  sourceKind:'official-gtfs',source:OFFICIAL_ATTRIBUTION,sourceUrl:OFFICIAL_SOURCE,
  license:meta.license,licenseUrl:OFFICIAL_LICENSE,feedVersion:meta.feedVersion,validFrom:meta.validFrom,validUntil:meta.validUntil,
  generatedAt:meta.generatedAt,updatedAt:meta.generatedAt,sha256:meta.sha256,partial:false};
}
export async function decodeOfficialEnvelope(meta){
 requireThat(typeof meta?.zipBase64==='string'&&meta.zipBase64.length>0&&meta.zipBase64.length<=7_000_000&&/^[a-f0-9]{64}$/.test(meta.sha256||''),'conteúdo ou checksum inválido');
 const bytes=Uint8Array.from(atob(meta.zipBase64),c=>c.charCodeAt(0));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 requireThat(hash===meta.sha256,'checksum não coincide');
 const parsed=await importGTFS(bytes);
 return validateOfficialData(parsed,meta);
}
export async function fetchOfficialData(url,{fetchImpl=fetch,timeoutMs=15000,current=null}={}){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetchImpl(url,{cache:'no-store',signal:controller.signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  const meta=await response.json();
  if(current&&meta?.sha256===current.sha256)return null;
  const candidate=await decodeOfficialEnvelope(meta);
  if(current&&!isNewerOfficial(candidate,current))return null;
  return candidate;
 }finally{clearTimeout(timeout)}
}
