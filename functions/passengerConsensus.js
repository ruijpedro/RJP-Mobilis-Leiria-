// Internal agreement only: independent authenticated accounts are not proof of independent people.
export function passengerAgreement(records,vehicleKey,now=Date.now()){
 const recent=(records||[]).filter(r=>r&&r.vehicleKey===vehicleKey&&typeof r.accountKey==='string'&&r.accountKey&&Number.isFinite(r.receivedAt)&&r.receivedAt<=now&&now-r.receivedAt<=30000&&Number.isFinite(r.lat)&&Number.isFinite(r.lon)&&r.accuracy>0&&r.accuracy<=25);
 const unique=new Map();
 for(const r of recent)if(!unique.has(r.accountKey)||unique.get(r.accountKey).receivedAt<r.receivedAt)unique.set(r.accountKey,r);
 const a=[...unique.values()];
 if(a.length<2)return {status:'insufficient'};
 const distance=(x,y)=>Math.hypot((x.lat-y.lat)*111000,(x.lon-y.lon)*86000);
 if(a.some(x=>a.some(y=>distance(x,y)>40||Math.abs(x.receivedAt-y.receivedAt)>15000)))return {status:'conflict'};
 return {status:'agreement',independentAccounts:a.length,verified:false};
}
