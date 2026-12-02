// The schedule is always the baseline. Only a fresh, explicitly matched
// official trip update may shift it; GPS coordinates alone are not a delay.
function formatSeconds(n){return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')}
function shiftTime(time,delay){
 const m=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(time||''));
 if(!m||Number(m[2])>59||Number(m[3]||0)>59)return null;
 const n=Number(m[1])*3600+Number(m[2])*60+Number(m[3]||0)+delay;
 return formatSeconds(n);
}
export function predictArrival(v,signal,now=Date.now()){
 if(signal?.source!=='official'||signal.serverVerified!==true||!Number.isFinite(signal.timestamp)||signal.timestamp>now||now-signal.timestamp>60000||!Number.isInteger(signal.delaySeconds)||signal.delaySeconds<0||signal.delaySeconds>1800||!v.remainingStops?.length||signal.nextStopSequence==null||String(signal.nextStopSequence)!==String(v.remainingStops[0].sequence))return v;
 const delay=signal.delaySeconds,shift=t=>shiftTime(t,delay);
 const next=shift(v.nextArrival),final=shift(v.finalArrival);
 if(!next||!final||!v.remainingStops.every(p=>shift(p.time)&&Number.isFinite(p.minutes)))return v;
 const remaining=v.remainingStops.map(p=>({...p,scheduledTime:p.time,time:(Number.isInteger(p.scheduledSeconds)&&p.scheduledSeconds>=0?formatSeconds(p.scheduledSeconds+delay):shift(p.time)).slice(0,5),minutes:Math.ceil(((Number.isFinite(p.remainingSeconds)?p.remainingSeconds:p.minutes*60)+delay)/60)}));
 return {...v,nextArrival:next,finalArrival:final,etaMinutes:Math.ceil(((Number.isFinite(v.etaSeconds)?v.etaSeconds:v.etaMinutes*60)+delay)/60),remainingStops:remaining,etaSource:'official-delay',etaEstimated:true,delaySeconds:delay};
}
export function arrivalLabel(v){return v?.etaSource==='official-delay'?'Previsão ajustada por atraso comunicado':'Previsão pelo horário';}
