// Only server-validated evidence may replace a schedule estimate.
// Never match by line alone: several buses can operate the same line.
export function fuseVehicles(scheduled,signals,now=Date.now()){
 const candidates=new Map();
 for(const s of signals||[]){
  if(!s||typeof s.vehicleKey!=='string'||!Number.isFinite(s.timestamp)||s.timestamp>now||now-s.timestamp>90000||!Number.isFinite(s.lat)||!Number.isFinite(s.lon)||s.lat<39||s.lat>41||s.lon< -9.5||s.lon> -7.5)continue;
  const rank=s.source==='official'&&s.serverVerified===true?2:s.source==='passenger'&&s.serverVerified===true&&Number.isInteger(s.independentSessions)&&s.independentSessions>=2?1:0;
  if(!rank)continue;
  const key=JSON.stringify([s.vehicleKey,String(s.line)]);
  const old=candidates.get(key);
  if(!old||rank>old.rank||(rank===old.rank&&s.timestamp>old.signal.timestamp))candidates.set(key,{rank,signal:s});
 }
 return (scheduled||[]).map(v=>{
  const match=candidates.get(JSON.stringify([v.id,String(v.line)]));
  if(!match||String(match.signal.line)!==String(v.line))return v;
  const s=match.signal;
  return {...v,lat:s.lat,lon:s.lon,positionSource:s.source,positionTimestamp:s.timestamp,estimated:false,etaEstimated:true};
 });
}
