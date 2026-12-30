"""Validate the NAP Mobilis ZIP and package the unmodified bytes for offline use."""
import argparse
import base64
import csv
import hashlib
import io
import json
import re
import zipfile
from collections import defaultdict
from datetime import datetime, timezone, date
from pathlib import Path

SOURCE = "https://nap-portugal.imt-ip.pt/nap/multimodalsupplydetail/10230"
DRIVE = "https://drive.google.com/file/d/1B2HDu9DQZPvmySjcM4W3lVAn-d9FBAKe/view"
FILES = ("agency", "routes", "stops", "trips", "stop_times", "shapes", "calendar", "calendar_dates", "feed_info")

def valid_day(value):
    return datetime.strptime(value, "%Y%m%d").date()

def sec(t):
    if not re.fullmatch(r"\d{2,}:[0-5]\d:[0-5]\d", t):
        raise ValueError(f"Hora GTFS inválida: {t}")
    h,m,s = map(int,t.split(":"))
    return h*3600+m*60+s

def unique(rows, key):
    values = {row[key] for row in rows}
    if "" in values or len(values) != len(rows):
        raise ValueError(f"ID vazio ou repetido: {key}")
    return values

def check(raw):
    if not 0 < len(raw) <= 5_000_000:
        raise ValueError("Tamanho GTFS inválido")
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if sum(x.file_size for x in z.infolist()) > 25_000_000:
            raise ValueError("GTFS descompactado demasiado grande")
        if z.testzip():
            raise ValueError("ZIP corrompido")
        tables = {}
        for name in FILES:
            matches = [f for f in z.namelist() if f.split("/")[-1].lower() == name+".txt"]
            if len(matches) > 1 or (not matches and name not in ("calendar", "calendar_dates")):
                raise ValueError(f"Ficheiro obrigatório em falta ou duplicado: {name}")
            tables[name] = list(csv.DictReader(io.TextIOWrapper(z.open(matches[0]), encoding="utf-8-sig", newline=""))) if matches else []
    t = tables
    if len(t["agency"]) != 1 or t["agency"][0]["agency_id"] != "Mobilis" or t["agency"][0]["agency_timezone"] != "Europe/Lisbon":
        raise ValueError("Operador ou fuso horário inesperado")
    routes = unique(t["routes"], "route_id")
    if len(routes)!=9 or {r["route_short_name"] for r in t["routes"]} != set("123456789"):
        raise ValueError("O GTFS não contém exatamente as nove linhas Mobilis")
    stops = unique(t["stops"], "stop_id")
    trips = unique(t["trips"], "trip_id")
    if not stops or not trips or not t["stop_times"] or not t["shapes"]:
        raise ValueError("Base vazia")
    services = {r["service_id"] for r in t["calendar"]+t["calendar_dates"]}
    for r in t["calendar"]:
        if valid_day(r["start_date"]) > valid_day(r["end_date"]):
            raise ValueError("Calendário inválido")
    for r in t["calendar_dates"]:
        valid_day(r["date"])
        if r["exception_type"] not in ("1","2"):
            raise ValueError("Exceção de calendário inválida")
    for r in t["stops"]:
        if not (39 <= float(r["stop_lat"]) <= 41 and -9.5 <= float(r["stop_lon"]) <= -7.5):
            raise ValueError("Coordenadas de paragem fora da região esperada")
    shapes = {r["shape_id"] for r in t["shapes"]}
    for r in t["trips"]:
        if r["route_id"] not in routes or r["service_id"] not in services or r["shape_id"] not in shapes:
            raise ValueError("Referência inválida na viagem")
    grouped = defaultdict(list)
    for r in t["stop_times"]:
        if r["trip_id"] not in trips or r["stop_id"] not in stops:
            raise ValueError("Referência inválida na passagem")
        grouped[r["trip_id"]].append((int(r["stop_sequence"]),sec(r["arrival_time"]),sec(r["departure_time"])))
    if set(grouped) != trips:
        raise ValueError("Viagem sem passagens")
    for rows in grouped.values():
        previous_seq, previous_dep = -1,-1
        for seq,arr,dep in sorted(rows):
            if seq<=previous_seq or arr<previous_dep or dep<arr:
                raise ValueError("Sequência de horários inválida")
            previous_seq,previous_dep=seq,dep
    if len(t["feed_info"])!=1:
        raise ValueError("feed_info inválido")
    info=t["feed_info"][0]
    start,end=info["feed_start_date"],info["feed_end_date"]
    version=info["feed_version"]
    if not re.fullmatch(r"\d{8}",version) or valid_day(start)>valid_day(end):
        raise ValueError("Metadados de vigência inválidos")
    return dict(feedVersion=version, validFrom=start, validUntil=end, counts=dict(routes=len(routes), stops=len(stops), trips=len(trips), stopTimes=len(t["stop_times"]), shapes=len(t["shapes"])))

def build(raw, generated_at):
    meta=check(raw)
    return dict(schemaVersion=1, **meta, attribution="Mobilis — CIM Região de Leiria (NAP Portugal)", license="CC BY 4.0", licenseUrl="https://creativecommons.org/licenses/by/4.0/", sourceUrl=SOURCE, originalUrl=DRIVE, generatedAt=generated_at, sha256=hashlib.sha256(raw).hexdigest(), zipBase64=base64.b64encode(raw).decode("ascii"))

def main():
    p=argparse.ArgumentParser()
    p.add_argument("zip",type=Path);p.add_argument("output",type=Path)
    p.add_argument("--generated-at")
    args=p.parse_args()
    raw=args.zip.read_bytes()
    candidate=build(raw,args.generated_at or datetime.now(timezone.utc).isoformat(timespec="seconds"))
    if args.output.exists():
        current=json.loads(args.output.read_text(encoding="utf-8"))
        if current["sha256"]==candidate["sha256"]:
            print("Sem alteração na fonte oficial"); return
        if candidate["feedVersion"] < current["feedVersion"] or candidate["validUntil"] < current["validUntil"]:
            raise ValueError("Nova versão anterior à base válida; preservada a base existente")
    if valid_day(candidate["validUntil"]) < date.today():
        raise ValueError("GTFS expirado; preservada a base existente")
    args.output.parent.mkdir(parents=True,exist_ok=True)
    temporary=args.output.with_suffix(".tmp")
    temporary.write_text(json.dumps(candidate,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    temporary.replace(args.output)
    print(candidate["counts"],candidate["feedVersion"],candidate["sha256"])

if __name__=="__main__":
    main()
