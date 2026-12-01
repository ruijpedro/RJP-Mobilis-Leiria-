// Pure server-side validation. Client distance, verification and identity claims are ignored.
export function validatePassengerSample(sample,trip,now=Date.now()){
 if(!sample||!trip||sample.consent!==true||typeof sample.vehicleKey!=='string'||sample.vehicleKey!==trip.vehicleKey)return null;
 const {latitude:lat,longitude:lon,accuracy,timestamp}=sample;
 if(![lat,lon,accuracy,timestamp].every(Number.isFinite)||lat<39||lat>41||lon< -9.5||lon> -7.5||accuracy<=0||accuracy>25||timestamp>now+5000||now-timestamp>30000)return null;
 if(!Number.isFinite(trip.startAt)||!Number.isFinite(trip.endAt)||now<trip.startAt||now>trip.endAt)return null;
 let distance=Infinity;
 for(const path of trip.paths||[]){
  if(!Array.isArray(path))continue;
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];if(!Array.isArray(a)||!Array.isArray(b)||![a[0],a[1],b[0],b[1]].every(Number.isFinite))continue;
   const x=(b[0]-a[0])*111000,y=(b[1]-a[1])*86000,u=(lat-a[0])*111000,v=(lon-a[1])*86000;
   const t=Math.max(0,Math.min(1,(u*x+v*y)/(x*x+y*y||1)));
   distance=Math.min(distance,Math.hypot(u-t*x,v-t*y));
  }
 }
 if(distance>50)return null;
 return {vehicleKey:trip.vehicleKey,line:trip.line,lat,lon,accuracy,timestamp,receivedAt:now,routeDistance:distance,verified:false};
}
