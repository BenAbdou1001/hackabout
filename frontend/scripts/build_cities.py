# /// script
# requires-python = ">=3.12"
# ///
"""Builds src/data/cities.json, used to put a pin on the city of an event, and
backend/app/data/cities.json, used to find the country of a city.

Run from frontend/: uv run scripts/build_cities.py [cities5000.zip]
Data: GeoNames (https://www.geonames.org/), licensed under CC BY 4.0.

Shapes: {country: {"names": {searched name: index}, "places": [[name, lon, lat], ...]}}
and {searched name: [[country, name], ...]}, the largest city first.
"""

import io
import json
import re
import sys
import unicodedata
import urllib.request
import zipfile
from pathlib import Path

URL = "https://download.geonames.org/export/dump/cities5000.zip"
OUT = Path(__file__).parents[1] / "src" / "data" / "cities.json"
COUNTRIES_OUT = Path(__file__).parents[2] / "backend" / "app" / "data" / "cities.json"
# Some lists of hackathons name the cities in Chinese.
CHINESE = re.compile(r"[\u4e00-\u9fff]{2,}")
# Other languages are only useful where local sources write in them.
READABLE = re.compile(r"[a-z0-9 \u0621-\u064a]+")

NO_ACCENT_FORM = str.maketrans("łŁđĐøØı", "lLdDoOi")


def simplify(name: str) -> str:
    """Same rule as `simplifyName` in src/lib/cities.ts."""
    plain = "".join(c for c in unicodedata.normalize("NFD", name) if not unicodedata.combining(c))
    plain = plain.translate(NO_ACCENT_FORM)
    return " ".join(re.sub(r"[\W_]+", " ", plain.lower()).split())


def countries_of(rows: list[list[str]]) -> dict[str, list[list[str]]]:
    found: dict[str, list[list[str]]] = {}
    for row in rows:
        if int(row[14]) < 10_000:
            break
        chinese = [n for n in row[3].split(",") if CHINESE.fullmatch(n)]
        for key in dict.fromkeys(simplify(n) for n in (row[1], row[2], *chinese)):
            places = found.setdefault(key, [])
            if len(places) < 4 and row[8] not in (code for code, _ in places):
                places.append([row[8], row[1]])
    return found


def main() -> None:
    if len(sys.argv) > 1:
        raw = Path(sys.argv[1]).read_bytes()
    else:
        with urllib.request.urlopen(URL) as response:
            raw = response.read()
    text = zipfile.ZipFile(io.BytesIO(raw)).read("cities5000.txt").decode()
    rows = [line.split("\t") for line in text.splitlines()]
    # The largest city first: it wins when two cities share a name.
    rows.sort(key=lambda r: -int(r[14]))
    out: dict[str, dict] = {}
    position: dict[str, int] = {}
    for official in (True, False):
        for row in rows:
            name, ascii_name, others, lat, lon, code = row[1], row[2], row[3], row[4], row[5], row[8]
            if not official and int(row[14]) < 50_000:
                continue
            country = out.setdefault(code, {"names": {}, "places": []})
            wanted = (name, ascii_name) if official else others.split(",")
            keys = {simplify(n) for n in wanted if len(n) > 3 or official}
            keys = {k for k in keys if READABLE.fullmatch(k) and k not in country["names"]}
            if not keys:
                continue
            if row[0] not in position:
                position[row[0]] = len(country["places"])
                country["places"].append([name, round(float(lon), 2), round(float(lat), 2)])
            for key in keys:
                country["names"][key] = position[row[0]]
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    COUNTRIES_OUT.parent.mkdir(exist_ok=True)
    COUNTRIES_OUT.write_text(
        json.dumps(countries_of(rows), ensure_ascii=False, separators=(",", ":")) + "\n"
    )
    print(f"{len(rows)} cities, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
