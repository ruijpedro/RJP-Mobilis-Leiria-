"""Validate a locally supplied, authorized GTFS archive before integration."""
import csv, io, json, sys, zipfile, math
from collections import Counter
def audit(path):
    with zipfile.ZipFile(path) as z:
        def table(name):
            info=z.getinfo(name+'.txt')
            if info.file_size>100_000_000: raise ValueError('Oversized '+name)
            return list(csv.DictReader(io.StringIO(z.read(info).decode('utf-8-sig'))))
        stops,routes,trips,times=[table(n) for n in ('stops','routes','trips','stop_times')]
        errors=[]
        def ids(rows,key):
            values=[r.get(key,'') for r in rows]
            if not all(values) or len(set(values))!=len(values): errors.append('Invalid or duplicate '+key)
            return set(values)
        s=ids(stops,'stop_id'); r=ids(routes,'route_id'); t=ids(trips,'trip_id')
        for row in stops:
            try:
                lat,lon=float(row['stop_lat']),float(row['stop_lon'])
                if not (math.isfinite(lat) and math.isfinite(lon) and 39.5<=lat<=40 and -9<=lon<=-8.4): raise ValueError()
            except (ValueError,KeyError): errors.append('Invalid Leiria coordinates: '+row.get('stop_id',''))
        if any(x.get('route_id') not in r for x in trips): errors.append('Unknown route reference')
        if any(x.get('trip_id') not in t or x.get('stop_id') not in s for x in times): errors.append('Unknown stop or trip reference')
        counts=Counter(x.get('trip_id') for x in times)
        if any(counts[x]<2 for x in t): errors.append('Trip with fewer than two stop times')
        if not any(n in z.namelist() for n in ('calendar.txt','calendar_dates.txt')): errors.append('Missing service calendar')
        lines={x.get('route_short_name','') for x in routes}
        missing=sorted((set(map(str,range(1,10)))|{'23','26'})-lines)
        if missing: errors.append('Missing expected lines: '+','.join(missing))
        return dict(stops=len(stops),routes=len(routes),trips=len(trips),stop_times=len(times),lines=sorted(lines),errors=errors)
if __name__=='__main__':
    result=audit(sys.argv[1])
    print(json.dumps(result,ensure_ascii=False,indent=2))
    sys.exit(bool(result['errors']))
