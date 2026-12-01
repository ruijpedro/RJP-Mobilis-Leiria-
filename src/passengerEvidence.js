// Local evidence only: passenger GPS is never official vehicle GPS.
const distance=(a,b)=>Math.hypot((b.lat-a.lat)*111000,(b.lon-a.lon)*111000*Math.cos(a.lat*Math.PI/180));
export function assessPassengerEvidence(samples, now=Date.now()){
 if(!Array.isArray(samples)) return {status:'insufficient'};
 const recent=samples.filter(s=>s && Number.isFinite(s.timestamp) && s.timestamp<=now && now-s.timestamp<=120000);
 if(recent.some(s=>s.mock===true)) return {status:'rejected',reason:'mock-location'};
 const valid=s=>s.kind==='onboard'&&s.consent===true&&Number.isFinite(s.accuracy)&&s.accuracy>0&&s.accuracy<=25&&Number.isFinite(s.routeDistance)&&s.routeDistance>=0&&s.routeDistance<=50&&Number.isFinite(s.lat)&&s.lat>=39&&s.lat<=41&&Number.isFinite(s.lon)&&s.lon>=-9.5&&s.lon<=-7.5;
 const newest=[...recent].sort((a,b)=>a.timestamp-b.timestamp).at(-1);
 if(!newest||now-newest.timestamp>30000||!valid(newest))return {status:'insufficient'};
 const ordered=recent.filter(valid).sort((a,b)=>a.timestamp-b.timestamp);
 if(ordered.length<3 || ordered.at(-1).timestamp-ordered[0].timestamp<30000) return {status:'insufficient'};
 const first=ordered[0];
 if(!first.tripId || !first.sessionId || ordered.some(s=>s.tripId!==first.tripId || s.sessionId!==first.sessionId)) return {status:'ambiguous'};
 for(let i=1;i<ordered.length;i++){
  const a=ordered[i-1],b=ordered[i],dt=(b.timestamp-a.timestamp)/1000;
  if(dt<=0) return {status:'ambiguous'};
  if(dt>45)return {status:'insufficient'};
  if(distance(a,b)>a.accuracy+b.accuracy+dt*35)return {status:'rejected',reason:'implausible-motion'};
 }
 // A stationary phone near a stop cannot demonstrate movement with a trip.
 if(distance(first,newest)<Math.max(35,first.accuracy+newest.accuracy))return {status:'stationary'};
 return {status:'candidate',source:'passenger',tripId:first.tripId,verified:false};
}
export function localPassengerPosition(samples,now=Date.now()){
 if(assessPassengerEvidence(samples,now).status!=='candidate')return null;
 const s=[...samples].filter(x=>x&&Number.isFinite(x.timestamp)&&x.timestamp<=now).sort((a,b)=>a.timestamp-b.timestamp).at(-1);
 return {lat:s.lat,lon:s.lon,accuracy:s.accuracy,timestamp:s.timestamp,tripId:s.tripId,source:'local-passenger',verified:false};
}
