// Only explicitly configured, authorized RJP normalization gateways are used.
export function configuredVehicleSources(env={}){
 return [['official',env.VITE_MOBILIS_OFFICIAL_GATEWAY],['passenger',env.VITE_MOBILIS_COMMUNITY_GATEWAY]].flatMap(([source,value])=>{
  try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return [];return [{source,url:u.href}]}catch{return []}
 });
}
const optionalId=(x,max=250)=>x==null||(typeof x==='string'&&x.length>0&&x.length<=max);
const optionalDate=x=>x==null||(typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x));
export function normalizeVehicleSignals(payload,source,now=Date.now()){
 if(!['official','passenger'].includes(source)||payload?.schemaVersion!==1||!Array.isArray(payload.vehicles)||payload.vehicles.length>500)return [];
 return payload.vehicles.filter(s=>s&&s.source===source&&s.serverVerified===true&&optionalId(s.vehicleKey)&&optionalId(s.tripId)&&optionalDate(s.serviceDate)&&optionalId(s.routeId)&&optionalId(s.directionId,10)&&optionalId(s.vehicleId)&&(s.vehicleKey||(s.tripId&&s.serviceDate))&&typeof s.line==='string'&&s.line.length>0&&s.line.length<=10&&Number.isFinite(s.timestamp)&&s.timestamp<=now&&now-s.timestamp<=90000&&Number.isFinite(s.lat)&&s.lat>=39&&s.lat<=41&&Number.isFinite(s.lon)&&s.lon>=-9.5&&s.lon<=-7.5&&(source!=='passenger'||Number.isInteger(s.independentSessions)&&s.independentSessions>=2)).map(s=>({vehicleKey:s.vehicleKey,tripId:s.tripId,serviceDate:s.serviceDate,routeId:s.routeId,directionId:s.directionId,vehicleId:s.vehicleId,line:s.line,lat:s.lat,lon:s.lon,timestamp:s.timestamp,source,serverVerified:true,independentSessions:s.independentSessions,delaySeconds:Number.isInteger(s.delaySeconds)&&s.delaySeconds>=0&&s.delaySeconds<=1800?s.delaySeconds:undefined,nextStopSequence:typeof s.nextStopSequence==='string'&&/^\d{1,8}$/.test(s.nextStopSequence)?s.nextStopSequence:Number.isInteger(s.nextStopSequence)&&s.nextStopSequence>=0?s.nextStopSequence:undefined}));
}
export function nextSourceDelay(status,failures=0,retryAfter=null,now=Date.now()){
 const base=status===429?120000:30000;
 const raw=retryAfter==null||String(retryAfter).trim()===''?NaN:Number(retryAfter);
 const seconds=Number.isFinite(raw)?raw*1000:Date.parse(retryAfter)-now;
 return Math.min(900000,Math.max(base*Math.pow(2,Math.min(3,failures)),Number.isFinite(seconds)?seconds:0));
}
export function startVehicleSources(sources,onUpdate,{fetcher=globalThis.fetch,now=Date.now,visible=()=>true}={}){
 let stopped=false;const states=sources.map(s=>({...s,signals:[],status:'waiting',failures:0,timer:null,controller:null}));
 const emit=()=>{if(!stopped)onUpdate(states.flatMap(s=>s.signals.filter(x=>now()-x.timestamp<=90000)),states.map(({source,status})=>({source,status})))};
 const schedule=(s,delay)=>{if(!stopped)s.timer=setTimeout(()=>poll(s),delay)};
 async function poll(s){
  if(stopped)return;if(!visible()){s.signals=[];s.status='paused';emit();schedule(s,30000);return}
  let delay=30000,httpStatus=0,retryAfter=null;const controller=new AbortController();s.controller=controller;const timeout=setTimeout(()=>controller.abort(),10000);
  try{
   const r=await fetcher(s.url,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
   if(!r.ok){httpStatus=r.status;retryAfter=r.headers?.get?.('Retry-After');throw Error('http')}
   const body=await r.text();if(body.length>1000000)throw Error('size');
   const p=JSON.parse(body);if(p?.schemaVersion!==1||!Array.isArray(p.vehicles)||p.vehicles.length>500)throw Error('schema');
   s.signals=normalizeVehicleSignals(p,s.source,now());s.status=s.signals.length?'available':'empty';s.failures=0;
  }catch(e){s.failures++;s.signals=[];s.status=httpStatus===429?'rate-limited':'unavailable';delay=nextSourceDelay(httpStatus,s.failures-1,retryAfter,now());}
  finally{clearTimeout(timeout);if(!stopped){emit();schedule(s,delay)}}
 }
 for(const s of states)poll(s);emit();
 return ()=>{stopped=true;for(const s of states){clearTimeout(s.timer);s.controller?.abort()}};
}
