import {predictArrival} from './arrivalPrediction.js';
// Match only a specific trip and service day, never a line alone.
function validSignal(s,now){
 return s&&Number.isFinite(s.timestamp)&&s.timestamp<=now&&now-s.timestamp<=90000&&Number.isFinite(s.lat)&&Number.isFinite(s.lon)&&s.lat>=39&&s.lat<=41&&s.lon>=-9.5&&s.lon<=-7.5;
}
function rankOf(s){return s.source==='official'&&s.serverVerified===true?2:s.source==='passenger'&&s.serverVerified===true&&Number.isInteger(s.independentSessions)&&s.independentSessions>=2?1:0}
function matches(v,s){
 if(String(s.line)!==String(v.line))return false;
 if(s.vehicleKey!=null&&s.vehicleKey!==v.id)return false;
 if(s.tripId!=null&&s.tripId!==v.tripId)return false;
 if(s.serviceDate!=null&&s.serviceDate!==v.serviceDate)return false;
 if(s.routeId!=null&&s.routeId!==v.routeId)return false;
 if(s.directionId!=null&&s.directionId!==v.directionId)return false;
 return Boolean(s.vehicleKey||(s.tripId&&s.serviceDate));
}
export function fuseVehicles(scheduled,signals,now=Date.now()){
 const vehicles=scheduled||[],byId=new Map(),byTrip=new Map();
 for(const v of vehicles){
  const ids=byId.get(v.id)||[];ids.push(v);byId.set(v.id,ids);
  if(v.tripId&&v.serviceDate){const key=JSON.stringify([v.tripId,v.serviceDate]);const rows=byTrip.get(key)||[];rows.push(v);byTrip.set(key,rows)}
 }
 const candidates=new Map(),physicalAssignments=new Map();
 for(const s of signals||[]){
  if(!validSignal(s,now))continue;
  const rank=rankOf(s);if(!rank)continue;
  const possible=(s.vehicleKey!=null?byId.get(s.vehicleKey):byTrip.get(JSON.stringify([s.tripId,s.serviceDate])))||[];
  const eligible=possible.filter(v=>matches(v,s));
  if(eligible.length!==1)continue;
  const v=eligible[0];
  const physicalKey=s.source==='official'&&typeof s.vehicleId==='string'&&s.vehicleId?JSON.stringify([s.source,s.vehicleId]):null;
  if(physicalKey){const assigned=physicalAssignments.get(physicalKey)||new Set();assigned.add(v.id);physicalAssignments.set(physicalKey,assigned)}
  const list=candidates.get(v.id)||[];list.push({rank,signal:s,physicalKey});candidates.set(v.id,list);
 }
 return vehicles.map(v=>{
  const list=(candidates.get(v.id)||[]).filter(x=>!x.physicalKey||physicalAssignments.get(x.physicalKey)?.size===1);
  list.sort((a,b)=>b.rank-a.rank||b.signal.timestamp-a.signal.timestamp);
  const best=list[0];if(!best)return v;
  // Conflicting physical IDs at the same instant are not resolved by guessing.
  if(best.physicalKey&&list.some(x=>x.rank===best.rank&&x.signal.timestamp===best.signal.timestamp&&x.physicalKey&&x.physicalKey!==best.physicalKey))return v;
  const s=best.signal;
  return predictArrival({...v,lat:s.lat,lon:s.lon,positionSource:s.source,positionTimestamp:s.timestamp,estimated:false,etaEstimated:true,...(best.physicalKey?{observedVehicleId:s.vehicleId}:{})},s,now);
 });
}
