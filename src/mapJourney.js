import {sameReviewedStopName} from './stopNameLookup.js';
import {canonicalStopName} from './stopMatching.js';

// Desenho esquemático. Não representa as ruas nem caminhos para atravessar.
// Só usa coordenadas atribuídas à paragem ou um único candidato OSM por nome.
export function findJourneyStopCoordinates(stop,osmStops=[],{approximateVehicle=false}={}){
 if(!stop)return null;
 const valid=v=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v));
 if(valid(stop.stop_lat)&&valid(stop.stop_lon)){
  const lat=Number(stop.stop_lat),lon=Number(stop.stop_lon);
  if(lat>=39&&lat<=41&&lon>=-9.5&&lon<=-7.5)return [lat,lon];
 }
 const name=canonicalStopName(stop.stop_name);
 if(!name||name==='paragem sem nome')return null;
 const lookupName=approximateVehicle?String(stop.stop_name).replace(/\s*\((?:ida|regresso)\)\s*$/i,''):stop.stop_name;
 // Approximate locality anchors, restricted to vehicle display, supported by published route sequences.
 // Municipal procurement annex, TIL Avenida Bernardo Pimenta: building reference, not boarding bay.
 // https://www.anogov.com/cm-leiria/faces/app/downloadDiretoDocumento?docId=366605&fichId=458562&lang=en&papId=14165
 if(approximateVehicle&&canonicalStopName(lookupName)===canonicalStopName('Av. Bernardo Pimenta (Terminal)'))return [39.750815,-8.810974];
 // IMT STePP Leiria, paragens, EPSG:3857 transformed to WGS84.
 // Mean of nearby platforms; locality estimates only, not verified timed boarding stops.
 const imtAnchors={'ponte da pedra':[39.7896005,-8.828997],'telheiro':[39.7100885,-8.799195],'cruz da areia':[39.726761,-8.8072025]};
 if(approximateVehicle&&Object.hasOwn(imtAnchors,canonicalStopName(lookupName)))return imtAnchors[canonicalStopName(lookupName)];
 const localityAnchors={
 // PAROU published stop directory: Quinta do Bispo / Instituto Seg. Social.
 [canonicalStopName('Quinta do Bispo')]:'Estrada Dos Marinheiros / Instituto Seg. Social',
 [canonicalStopName('Marinheiros')]:'Rua 20 de Junho / Igreja Marinheiros',
 // Published line 7 sequence: Vidigal de Baixo precedes Escola Básica and Vidigal de Cima.
 // The school is a locality reference for the timetable's generic Vidigal anchor, not an exact timed stop.
 [canonicalStopName('Vidigal')]:'Escola Básica do Vidigal',
 // Locality-level estimates only; never used for passenger boarding coordinates.
 [canonicalStopName('São Romão/Isla')]:'Escola Profissional / ISLA',
 [canonicalStopName('Milagres (X)')]:'Milagres (Rotunda)',
 [canonicalStopName('Marrazes')]:'Estrada de S. Tiago / JF Marrazes',
 [canonicalStopName('Azoia')]:'Junta Freguesia Azoia',
 [canonicalStopName('Parceiros')]:'Junta Freguesia Parceiros',
 [canonicalStopName('Casal dos Matos')]:'Casal dos Matos (X)',
 'brogal':'Rua do Cruzeiro (Brogal)','pousos':'Junta Freguesia Pousos',[canonicalStopName('Av. Bernardo Pimenta (Estádio)')]:'Estádio Magalhães Pessoa'};
 const anchorName=approximateVehicle?(localityAnchors[canonicalStopName(lookupName)]||lookupName):lookupName;
 const matches=osmStops.filter(s=>sameReviewedStopName(anchorName,s.stop_name)&&valid(s.stop_lat)&&valid(s.stop_lon)&&Number(s.stop_lat)>=39&&Number(s.stop_lat)<=41&&Number(s.stop_lon)>=-9.5&&Number(s.stop_lon)<=-7.5);
 if(!matches.length||(!approximateVehicle&&matches.length!==1))return null;
 const points=matches.map(s=>[Number(s.stop_lat),Number(s.stop_lon)]);
 // Nearby opposite platforms can share an approximate vehicle anchor.
 // Never merge distant homonyms; this does not establish boarding platform.
 for(const p of points)for(const q of points)if(Math.hypot((p[0]-q[0])*111000,(p[1]-q[1])*86000)>100)return null;
 return [points.reduce((n,p)=>n+p[0],0)/points.length,points.reduce((n,p)=>n+p[1],0)/points.length];
}
export function journeyLegPaths(journey,data,osmStops=[]){
 if(!journey?.legs?.length||!data)return [];
 const stops=new Map((data.stops||[]).map(s=>[s.stop_id,s]));
 const tripTimes=new Map();
 for(const st of data.stopTimes||[]){
  const rows=tripTimes.get(st.trip_id)||[];rows.push(st);tripTimes.set(st.trip_id,rows);
 }
 return journey.legs.map((leg,i)=>{
  const rows=(tripTimes.get(leg.tripId)||[]).sort((a,b)=>Number(a.stop_sequence)-Number(b.stop_sequence));
  const from=rows.findIndex(s=>s.stop_id===leg.from);
  const to=rows.findIndex((s,j)=>j>from&&s.stop_id===leg.to);
  const selected=from>=0&&to>from?rows.slice(from,to+1):[
   {stop_id:leg.from},{stop_id:leg.to}
  ];
  const points=selected.map(s=>({
   id:s.stop_id,name:stops.get(s.stop_id)?.stop_name||s.stop_id,
   coordinates:findJourneyStopCoordinates(stops.get(s.stop_id),osmStops),
   estimated:!!s.timeIsEstimated
  })).filter(s=>s.coordinates);
  return {legIndex:i,line:leg.line,estimated:!!leg.estimated,
   departure:leg.departure,arrival:leg.arrival,
   points,coordinates:points.map(p=>p.coordinates),
   drawnStops:points.length,totalStops:selected.length,
   fullyMapped:points.length===selected.length&&selected.length>1};
 });
}
