// Audit imported GTFS without modifying the active dataset.
export function auditGTFS(data, date = new Date()) {
  const day = [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('');
  const weekday = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][date.getDay()];
  const routes = new Map((data.routes||[]).map(r=>[r.route_id,r]));
  const stops = new Set((data.stops||[]).map(s=>s.stop_id));
  const trips = new Map((data.trips||[]).map(t=>[t.trip_id,t]));
  const calendars = new Map((data.calendar||[]).map(c=>[c.service_id,c]));
  const exceptions = new Map((data.calendarDates||[]).filter(c=>c.date===day).map(c=>[c.service_id,c.exception_type]));
  const active = id => exceptions.has(id) ? exceptions.get(id)==='1' : !!(calendars.get(id)?.start_date<=day && calendars.get(id)?.end_date>=day && calendars.get(id)?.[weekday]==='1');
  const lines = Array.from({length:9},(_,i)=>({line:String(i+1),trips:new Set(),stops:new Set(),estimated:0,scheduled:0}));
  const errors = {unknownTrip:0,unknownStop:0,unknownRoute:0};
  const aliases = {'23':'3','26':'6'};
  for(const t of trips.values()) if(!routes.has(t.route_id)) errors.unknownRoute++;
  for(const s of data.stopTimes||[]) {
    const t=trips.get(s.trip_id);
    if(!t) errors.unknownTrip++;
    if(!stops.has(s.stop_id)) errors.unknownStop++;
    if(!t || !stops.has(s.stop_id) || !active(t.service_id)) continue;
    const raw=String(routes.get(t.route_id)?.route_short_name||'');
    const line=lines.find(l=>l.line===(aliases[raw]||raw));
    if(!line) continue;
    if(!/^\d{2,}:\d{2}:\d{2}$/.test(s.departure_time||'')) continue;
    line.trips.add(t.trip_id); line.stops.add(s.stop_id);
    if(s.timeIsEstimated || String(s.timepoint)==='0') line.estimated++; else line.scheduled++;
  }
  return {date:day,errors,lines:lines.map(l=>({...l,trips:l.trips.size,stops:l.stops.size})),source:data.source||null};
}
