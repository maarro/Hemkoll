#!/usr/bin/env python3
"""
Hemkoll – Skola24 till kalenderfil (.ics)

Hämtar en klass schema från Skola24:s öppna schemavisare och skriver det som en
iCal-fil. Home Assistant läser filen med Fjärrkalender (Remote Calendar), och då
syns schemat i Hemkoll som en vanlig kalender.

Fungerar bara för scheman som går att se UTAN inloggning, t.ex.
https://web.skola24.se/timetable/timetable-viewer/falkenberg.skola24.se/Falkenbergs%20gymnasieskola/class/26FS/

Bara Pythons standardbibliotek används, så skriptet går att köra direkt i Home Assistant
(shell_command). Exempel:

  python3 /config/hemkoll/skola24_ics.py \
      --host falkenberg.skola24.se --unit "Falkenbergs gymnasieskola" --klass 26FS \
      --namn "Schema Gry" --out /config/www/hemkoll/schema_gry.ics --veckor 4
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

API = "https://web.skola24.se/api"
# Fast nyckel som Skola24:s egen webbsida skickar med i varje anrop
HEADERS = {
    "X-Scope": "8a22163c-8662-4535-9050-bc5e1923df48",
    "X-Requested-With": "XMLHttpRequest",
    "Content-Type": "application/json",
    "User-Agent": "Mozilla/5.0 (Hemkoll)",
}
TZ = ZoneInfo("Europe/Stockholm")


def post(path: str, body) -> dict:
    data = json.dumps(body).encode() if body is not None else b"null"
    req = urllib.request.Request(f"{API}{path}", data=data, headers=HEADERS, method="POST")
    with urllib.request.urlopen(req, timeout=20) as r:
        res = json.loads(r.read().decode("utf-8"))
    if res.get("error") or res.get("exception"):
        raise RuntimeError(f"Skola24 svarade med fel på {path}: {res.get('error') or res.get('exception')}")
    return res.get("data") or {}


def find_unit(host: str, name: str) -> str:
    data = post("/services/skola24/get/timetable/viewer/units", {"getTimetableViewerUnitsRequest": {"hostName": host}})
    units = data.get("getTimetableViewerUnitsResponse", {}).get("units", [])
    for u in units:
        if u.get("unitId", "").strip().lower() == name.strip().lower():
            return u["unitGuid"]
    names = ", ".join(u.get("unitId", "?") for u in units)
    raise SystemExit(f"Hittar inte skolan '{name}' på {host}. Finns: {names}")


def find_class(host: str, unit: str, klass: str) -> str:
    filters = {k: k == "class" for k in ("class", "course", "group", "period", "room", "student", "subject", "teacher")}
    data = post("/get/timetable/selection", {"hostName": host, "unitGuid": unit, "filters": filters})
    for c in data.get("classes", []):
        if c.get("groupName", "").strip().lower() == klass.strip().lower():
            return c["groupGuid"]
    raise SystemExit(f"Hittar inte klassen '{klass}'. Finns: {', '.join(c.get('groupName', '?') for c in data.get('classes', []))}")


def school_year(host: str) -> str | None:
    """Aktivt läsår. Nyare versioner av Skola24 kräver det i varje schemaanrop."""
    try:
        data = post("/get/active/school/years", {"hostName": host, "checkSchoolYearsFeatures": False})
    except Exception as e:  # äldre installationer saknar anropet
        print(f"Läsår: {e}", file=sys.stderr)
        return None
    years = data.get("activeSchoolYears") or []
    return years[0].get("guid") if years else None


def week_lessons(host: str, unit: str, group: str, year: int, week: int, school_year_guid: str | None) -> list[dict]:
    key = post("/get/timetable/render/key", "").get("key", "")
    data = post(
        "/render/timetable",
        {
            "renderKey": key,
            "host": host,
            "unitGuid": unit,
            "startDate": None,
            "endDate": None,
            "scheduleDay": 0,
            "blackAndWhite": False,
            "width": 1200,
            "height": 800,
            "selectionType": 0,  # 0 = klass
            "selection": group,
            "showHeader": False,
            "periodText": "",
            "week": week,
            "year": year,
            "privateFreeTextMode": False,
            "privateSelectionMode": None,
            "customerKey": "",
            "schoolYear": school_year_guid,
        },
    )
    lessons = data.get("lessonInfo") or []
    if not lessons:
        # Visa vad Skola24 svarade, så att det går att felsöka
        info = {k: v for k, v in data.items() if k in ("validation", "boxList", "textList", "lessonInfo") and v}
        print(f"Vecka {week}: inga lektioner. Svar: {json.dumps(data)[:600] if not info else list(info)}", file=sys.stderr)
    return lessons


def esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def utc(d: date, hhmmss: str) -> str:
    h, m, *_ = (int(x) for x in hhmmss.split(":"))
    local = datetime(d.year, d.month, d.day, h, m, tzinfo=TZ)
    return local.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def main() -> int:
    ap = argparse.ArgumentParser(description="Skola24-schema till .ics")
    ap.add_argument("--host", required=True, help="t.ex. falkenberg.skola24.se")
    ap.add_argument("--unit", required=True, help="skolans namn som i schemavisaren")
    ap.add_argument("--klass", required=True, help="klassens namn, t.ex. 26FS")
    ap.add_argument("--namn", default="Schema", help="kalenderns namn")
    ap.add_argument("--out", required=True, help="var filen ska sparas")
    ap.add_argument("--veckor", type=int, default=4, help="antal veckor framåt, inklusive denna")
    a = ap.parse_args()

    unit = find_unit(a.host, a.unit)
    group = find_class(a.host, unit, a.klass)
    sy = school_year(a.host)

    today = date.today()
    monday = today - timedelta(days=today.weekday())
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Hemkoll//Skola24//SV",
        "CALSCALE:GREGORIAN",
        f"X-WR-CALNAME:{esc(a.namn)}",
        "X-WR-TIMEZONE:Europe/Stockholm",
    ]
    count = 0
    for i in range(a.veckor):
        wk_monday = monday + timedelta(weeks=i)
        year, week, _ = wk_monday.isocalendar()
        try:
            lessons = week_lessons(a.host, unit, group, year, week, sy)
        except Exception as e:  # en vecka som strular ska inte stoppa resten
            print(f"Vecka {week}: {e}", file=sys.stderr)
            continue
        for le in lessons:
            day_no = le.get("dayOfWeekNumber")
            if not day_no or not le.get("timeStart") or not le.get("timeEnd"):
                continue
            d = wk_monday + timedelta(days=int(day_no) - 1)
            texts = [t.strip() for t in (le.get("texts") or []) if t and t.strip()]
            # Hoppa över bakgrundsblock (t.ex. "ARX" över hela dagen med interna #-koder)
            start_h = int(le["timeStart"][:2]) + int(le["timeStart"][3:5]) / 60
            end_h = int(le["timeEnd"][:2]) + int(le["timeEnd"][3:5]) / 60
            if end_h - start_h >= 5 or any("#" in t for t in texts):
                continue
            summary = texts[0] if texts else "Lektion"
            room = texts[-1] if len(texts) >= 3 else ""
            teacher = texts[1] if len(texts) >= 3 else (texts[1] if len(texts) == 2 else "")
            uid = f"{le.get('guidId', summary)}-{d.isoformat()}-{le['timeStart']}@hemkoll"
            lines += [
                "BEGIN:VEVENT",
                f"UID:{esc(uid)}",
                f"DTSTAMP:{stamp}",
                f"DTSTART:{utc(d, le['timeStart'])}",
                f"DTEND:{utc(d, le['timeEnd'])}",
                f"SUMMARY:{esc(summary)}",
            ]
            if room:
                lines.append(f"LOCATION:{esc(room)}")
            desc = " · ".join(x for x in (teacher, a.klass) if x)
            if desc:
                lines.append(f"DESCRIPTION:{esc(desc)}")
            lines.append("TRANSP:TRANSPARENT")
            lines.append("END:VEVENT")
            count += 1
    lines.append("END:VCALENDAR")

    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".tmp")
    tmp.write_text("\r\n".join(lines) + "\r\n", encoding="utf-8")
    tmp.replace(out)
    print(f"{count} lektioner sparade i {out}")
    # Noll lektioner på flera veckor = något är fel; ge felkod så att HA visar en avisering
    return 0 if count or a.veckor < 2 else 2


if __name__ == "__main__":
    sys.exit(main())
