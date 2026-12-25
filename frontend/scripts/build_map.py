# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely>=2.1"]
# ///
"""Builds the map data of the site from Natural Earth (public domain).

Run from frontend/: uv run scripts/build_map.py [countries.geojson]

- src/data/world.json: the puzzle map of the home page (Equal Earth projection)
- public/map-detail.json: the same map with finer outlines, loaded for zooming
- src/data/geo.json: raw outlines, projected on the server for zoomed maps and silhouettes
"""

import json
import math
import sys
import urllib.request
from pathlib import Path

from shapely import affinity
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polylabel, unary_union

URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
    "ne_50m_admin_0_countries.geojson"
)
ROOT = Path(__file__).parents[1]
OUT = ROOT / "src" / "data"
A1, A2, A3, A4 = 1.340264, -0.081106, 0.000893, 0.003796
WIDTH = 1344
# No ISO code in Natural Earth: attached to the ISO country they belong to in our database.
NO_CODE = {"Somaliland": "SO", "Northern Cyprus": "CY"}


def equal_earth(lon: float, lat: float, center: float) -> tuple[float, float]:
    t = math.asin(math.sqrt(3) / 2 * math.sin(math.radians(lat)))
    t2 = t * t
    t6 = t2**3
    x = 2 * math.sqrt(3) * math.radians(lon - center) * math.cos(t)
    x /= 3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1)
    return x, -t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))


def polygons(shape) -> list[Polygon]:
    parts = getattr(shape, "geoms", [shape])
    return [p for p in parts if p.geom_type == "Polygon" and not p.is_empty]


def path(shape, tolerance: float, digits: int = 1) -> str:
    out = []
    for polygon in polygons(shape):
        for ring in (polygon.exterior, *polygon.interiors):
            points = list(ring.simplify(tolerance).coords)[:-1]
            if len(points) > 2:
                out.append("M" + "L".join(f"{x:.{digits}f} {y:.{digits}f}" for x, y in points) + "Z")
    return "".join(out)


def cut(shape, k: float):
    """Round the corners and leave a gap around the piece, unless it would vanish."""
    piece = shape.buffer(-2 * k).buffer(k)
    return piece if piece.area > 0.45 * shape.area else shape.buffer(-0.15)


def load(source: str | None) -> list[tuple[str, str, str, list]]:
    if source:
        data = json.loads(Path(source).read_text())
    else:
        with urllib.request.urlopen(URL) as response:
            data = json.load(response)
    found = []
    for feature in data["features"]:
        p = feature["properties"]
        if p["ADMIN"] == "Antarctica":
            continue
        code = NO_CODE.get(p["ADMIN"]) or p["ISO_A2_EH"]
        if code == "-99":
            print("skipped, no code:", p["ADMIN"])
            continue
        g = feature["geometry"]
        parts = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for part in parts:
            ring = part[0]
            # French Guiana is part of France in Natural Earth, a country of its own on our map.
            guiana = code == "FR" and -56 < ring[0][0] < -50
            name = "French Guiana" if guiana else p["NAME_LONG"]
            found.append(("GF" if guiana else code, name, p["CONTINENT"], part))
    return found


def project(part: list, center: float, scale: float) -> Polygon:
    rings = [[equal_earth(a, b, center) for a, b in ring] for ring in part]
    shape = Polygon(rings[0], rings[1:]).buffer(0)
    return affinity.scale(shape, scale, scale, origin=(0, 0))


def build_world(parts) -> tuple[dict, dict]:
    """The map, and its finer outlines."""
    groups: dict[str, list] = {}
    names = {}
    for code, name, _, part in parts:
        if max(x for x, _ in part[0]) < -169.9:
            continue  # the tip of Russia across the date line would land on the far left
        groups.setdefault(code, []).append(project(part, 10, 272))
        names.setdefault(code, name)
    shapes = {}
    for code, found in groups.items():
        main = max(found, key=lambda s: s.area)
        shapes[code] = unary_union([s for s in found if s.area >= 1.5 or s is main])
    # Only what is worth showing: far islands would shrink the whole map.
    x0, y0, x1, y1 = unary_union([s for s in shapes.values() if s.area > 60]).bounds
    k = WIDTH / (x1 - x0)
    height = math.ceil((y1 - y0) * k + 24)

    def place(shape):
        moved = affinity.translate(shape, -x0, -y0)
        return affinity.translate(affinity.scale(moved, k, k, origin=(0, 0)), 0, 8)

    shapes = {code: place(shape) for code, shape in shapes.items()}
    countries = []
    fine = {}
    for code, shape in sorted(shapes.items(), key=lambda t: -t[1].area):
        main = max(polygons(shape), key=lambda p: p.area)
        spot = polylabel(main, 0.5) if main.area > 4 else main.centroid
        # Width available for two lines of text around the label point.
        widths = []
        for dy in (-10, 0, 10):
            line = LineString([(-50, spot.y + dy), (WIDTH + 50, spot.y + dy)])
            crossing = main.intersection(line)
            pieces = [g for g in getattr(crossing, "geoms", [crossing]) if g.length]
            near = [g for g in pieces if g.distance(Point(spot.x, spot.y + dy)) < 0.5]
            half = min((min(spot.x - g.bounds[0], g.bounds[2] - spot.x) for g in near), default=0)
            widths.append(2 * half)
        fine[code] = path(cut(shape, 0.12), 0.06, 2) or path(main.centroid.buffer(0.6), 0.03, 2)
        countries.append(
            {
                "code": code,
                "name": names[code],
                # A microstate would vanish: it gets a small round piece.
                "d": path(cut(shape, 0.5), 0.4) or path(main.centroid.buffer(1.2), 0.05),
                "x": round(spot.x, 1),
                "y": round(spot.y, 1),
                "room": round(min(widths)),
                "box": [round(v, 1) for v in main.bounds],
            }
        )
    land = path(unary_union([s.buffer(0.15) for s in shapes.values()]), 0.4)
    fine_land = path(unary_union([s.buffer(0.05) for s in shapes.values()]), 0.06, 2)
    world = {"width": WIDTH, "height": height, "land": land, "countries": countries}
    return world, {"land": fine_land, "countries": fine}


def build_geo(parts) -> dict:
    """Outer rings only, 2 decimals (about 1 km), flattened to [lon, lat, lon, lat...]."""
    out: dict[str, list] = {}
    for code, _, _, part in parts:
        ring = []
        for x, y in part[0][:-1]:
            point = [round(x, 2), round(y, 2)]
            if ring[-2:] != point:
                ring += point
        if len(ring) >= 6:
            out.setdefault(code, []).append(ring)
    return out


def main() -> None:
    parts = load(sys.argv[1] if len(sys.argv) > 1 else None)
    OUT.mkdir(parents=True, exist_ok=True)
    world, detail = build_world(parts)
    for file, data in (
        (OUT / "world.json", world),
        (ROOT / "public" / "map-detail.json", detail),
        (OUT / "geo.json", build_geo(parts)),
    ):
        file.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
        print(f"{file.name}: {file.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
