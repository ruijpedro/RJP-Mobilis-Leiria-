// Evidence only: never treat a passenger or sighting as official vehicle GPS.
export function assessPassengerEvidence(samples, now=Date.now()){
 if(!Array.isArray(samples)) return {status:'insufficient'};
 const recent=samples.filter(s=>s && Number.isFinite(s.timestamp) && s.timestamp<=now && now-s.timestamp<=120000);
 if(recent.some(s=>s.mock===true)) return {status:'rejected',reason:'mock-location'};
 const good=recent.filter(s=>s.kind==='onboard' && s.consent===true && Number.isFinite(s.accuracy) && s.accuracy>0 && s.accuracy<=25 && Number.isFinite(s.routeDistance) && s.routeDistance>=0 && s.routeDistance<=50 && Number.isFinite(s.lat) && Math.abs(s.lat)<=90 && Number.isFinite(s.lon) && Math.abs(s.lon)<=180);
 const ordered=[...good].sort((a,b)=>a.timestamp-b.timestamp);
 if(ordered.length<3 || ordered.at(-1).timestamp-ordered[0].timestamp<30000) return {status:'insufficient'};
 const first=ordered[0];
 if(!first.tripId || !first.sessionId || ordered.some(s=>s.tripId!==first.tripId || s.sessionId!==first.sessionId)) return {status:'ambiguous'};
 for(let i=1;i<ordered.length;i++){
  const a=ordered[i-1],b=ordered[i],dt=(b.timestamp-a.timestamp)/1000;
  if(dt<=0) return {status:'ambiguous'};
  const d=Math.hypot((b.lat-a.lat)*111000,(b.lon-a.lon)*111000*Math.cos(a.lat*Math.PI/180));
  if(d>a.accuracy+b.accuracy+dt*35) return {status:'rejected',reason:'implausible-motion'};
 }
 return {status:'candidate',source:'passenger',tripId:first.tripId,verified:false};
}
