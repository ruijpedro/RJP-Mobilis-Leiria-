import {useEffect,useRef,useState} from 'react';
import {loadData,saveData} from './store.js';
import {OFFICIAL_DATA_URL,OFFICIAL_CACHE_KEY,OFFICIAL_CHECK_MS,fetchOfficialData,isNewerOfficial,formatFeedDate} from './officialGtfs.js';

const MODE_KEY='rjp-mobilis-gtfs-mode-v1';
const CHECK_KEY='rjp-mobilis-gtfs-last-check-v1';
const read=(key)=>{try{return localStorage.getItem(key)}catch{return null}};
const write=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
const bundledUrl=()=>`${import.meta.env.BASE_URL}data/mobilis-official.json`;

// The official cache is independent from user-imported GTFS and favourites.
export function useOfficialGTFS(onData){
 const [mode,setMode]=useState(()=>read(MODE_KEY)==='manual'?'manual':'official');
 const [status,setStatus]=useState('A carregar GTFS oficial…');
 const [ready,setReady]=useState(false),[hasManual,setHasManual]=useState(false),[checking,setChecking]=useState(false);
 const modeRef=useRef(mode),official=useRef(null),manual=useRef(null),pending=useRef(false),mounted=useRef(true);
 const callback=useRef(onData);callback.current=onData;
 const report=msg=>{if(mounted.current)setStatus(msg)};
 function display(kind,dataset){
  if(modeRef.current===kind&&mounted.current)callback.current(dataset);
 }
 async function install(candidate,{bundled=false}={}){
  if(!candidate||!isNewerOfficial(candidate,official.current))return false;
  try{await saveData(candidate,OFFICIAL_CACHE_KEY)}
  catch(e){if(!bundled||official.current)throw e; report('Base incorporada disponível; não foi possível guardar a cache local.')}
  if(!isNewerOfficial(candidate,official.current))return false;
  official.current=candidate;
  display('official',candidate);
  return true;
 }
 async function refresh(force=false){
  if(pending.current||!mounted.current)return;
  if(typeof navigator!=='undefined'&&navigator.onLine===false){report('Sem ligação — mantida a última base oficial disponível.');return}
  if(!force&&Date.now()-Number(read(CHECK_KEY)||0)<OFFICIAL_CHECK_MS)return;
  pending.current=true;setChecking(true);
  write(CHECK_KEY,String(Date.now()));
  try{
   const next=await fetchOfficialData(OFFICIAL_DATA_URL,{current:official.current});
   if(next&&await install(next))report('GTFS oficial atualizado: '+formatFeedDate(next.feedVersion)+'.');
   else if(official.current)report('Base oficial atual — versão '+formatFeedDate(official.current.feedVersion)+'.');
   else report('Não foi possível encontrar uma edição oficial utilizável.');
  }catch(e){report('Não foi possível verificar a fonte. '+(official.current?'Mantida a última base oficial válida.':'Verifica a ligação e tenta novamente.'))}
  finally{pending.current=false;if(mounted.current)setChecking(false)}
 }
 useEffect(()=>{
  mounted.current=true;
  let active=true;
  async function start(){
   const [cached,imported]=await Promise.all([loadData(OFFICIAL_CACHE_KEY).catch(()=>null),loadData().catch(()=>null)]);
   if(!active)return;
   if(imported&&!manual.current){manual.current=imported;setHasManual(true)}
   if(modeRef.current==='manual'&&manual.current)display('manual',manual.current);
   else if(modeRef.current==='manual'){modeRef.current='official';setMode('official');write(MODE_KEY,'official')}
   if(cached?.sourceKind==='official-gtfs'&&cached.sha256&&cached.routes?.length===9){
    official.current=cached;display('official',cached);
    report('Base oficial local — versão '+formatFeedDate(cached.feedVersion)+'.');
   }
   try{
    const bundled=await fetchOfficialData(bundledUrl(),{current:official.current});
    if(active&&bundled&&await install(bundled,{bundled:true}))report('Base GTFS oficial — versão '+formatFeedDate(bundled.feedVersion)+'.');
   }catch(e){if(active&&!official.current)report('Não foi possível carregar a base incorporada.')}
   if(!active)return;
   setReady(true);
   await refresh(false);
  }
  start().catch(()=>{if(active){setReady(true);report('Falha ao carregar os horários. Tenta verificar a base oficial.')}});
  const visible=()=>{if(document.visibilityState==='visible'&&official.current)refresh(false)};
  const online=()=>{if(official.current)refresh(false)};
  const timer=setInterval(()=>{if(official.current)refresh(false)},60*60*1000);
  document.addEventListener('visibilitychange',visible);window.addEventListener('online',online);
  return()=>{active=false;mounted.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',online)};
 },[]);
 function select(kind,dataset){
  modeRef.current=kind;setMode(kind);write(MODE_KEY,kind);
  callback.current(dataset);
 }
 function chooseOfficial(){
  select('official',official.current);
  if(!official.current)refresh(true);
 }
 function chooseManual(){
  if(manual.current)select('manual',manual.current);
 }
 function manualImported(dataset){
  manual.current=dataset;setHasManual(true);select('manual',dataset);
 }
 return {mode,status,ready,hasManual,checking,refresh,chooseOfficial,chooseManual,manualImported};
}
