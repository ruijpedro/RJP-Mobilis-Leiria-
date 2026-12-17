import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

// Solicita permissão apenas quando o utilizador escolhe usar GPS.
export async function currentLocation() {
  if (Capacitor.isNativePlatform()) {
    const permission = await Geolocation.requestPermissions();
    if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
      throw new Error('Localização não autorizada. Ativa-a nas definições da aplicação Android.');
    }
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: permission.location === 'granted',
      timeout: 20000,
      maximumAge: 0
    });
    return { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy, timestamp: pos.timestamp };
  }
  if (!navigator.geolocation) {
    throw new Error('GPS indisponível. No navegador, utiliza HTTPS.');
  }
  return await new Promise((resolve,reject)=>{
    navigator.geolocation.getCurrentPosition(
      pos=>resolve({lat:pos.coords.latitude,lon:pos.coords.longitude,accuracy:pos.coords.accuracy,timestamp:pos.timestamp}),
      err=>reject(new Error(err.code===1?'Localização recusada. Altera as permissões do navegador.':'Não foi possível obter GPS. Confirma que a localização está ativa.')),
      {enableHighAccuracy:true,timeout:20000,maximumAge:0}
    );
  });
}

 // Localização do utilizador em primeiro plano; não envia coordenadas a servidores.
 export async function watchLocation(onPosition,onError) {
   const options={enableHighAccuracy:true,timeout:20000,maximumAge:5000};
   const deliver=p=>{if(p)onPosition({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,timestamp:p.timestamp})};
   const fail=e=>onError(new Error(e?.message||'GPS indisponível. Confirma as permissões e a localização.'));
   if(Capacitor.isNativePlatform()){
     const permission=await Geolocation.requestPermissions();
     if(permission.location!=='granted'&&permission.coarseLocation!=='granted')throw new Error('Localização não autorizada. Verifica as permissões Android.');
     const id=await Geolocation.watchPosition({...options,enableHighAccuracy:permission.location==='granted'},(p,e)=>{if(e)fail(e);else deliver(p)});
     return ()=>Geolocation.clearWatch({id}).catch(()=>{});
   }
   if(!navigator.geolocation)throw new Error('GPS indisponível. Utiliza HTTPS.');
   const id=navigator.geolocation.watchPosition(deliver,fail,options);
   return ()=>navigator.geolocation.clearWatch(id);
 }
