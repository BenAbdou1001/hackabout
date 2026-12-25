"""Renders the logo: a black metal globe whose continents only show by the direction of their ribs.

    uv run --no-project --with numpy --with pillow python scripts/render_logo.py

Writes public/brand/*, src/app/icon.png, apple-icon.png and opengraph-image.png in about two minutes.
The land comes from Natural Earth (public domain).
"""

import json
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from functools import cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LAND = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson"
)
FRONT = Path(__file__).parent.parent
CACHE = FRONT / "node_modules" / ".cache" / "land.json"
MAP = 4096  # width of the land mask
FRAMES = 40
F = np.float32


@cache
def land_mask(smallest: float, smooth: float) -> np.ndarray:
    """1 on land. Small islands and the poles are left out: they would only be noise."""
    image = Image.new("L", (MAP, MAP // 2), 0)
    draw = ImageDraw.Draw(image)
    for feature in json.loads(CACHE.read_text())["features"]:
        shape = feature["geometry"]
        polygons = [shape["coordinates"]] if shape["type"] == "Polygon" else shape["coordinates"]
        for ring, *_ in polygons:
            pairs = zip(ring, ring[1:], strict=False)
            area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in pairs)) / 2
            south, north = min(y for _, y in ring), max(y for _, y in ring)
            if area >= smallest and north > -60 and south < 57:
                draw.polygon([((x + 180) / 360 * MAP, (90 - y) / 360 * MAP) for x, y in ring], 255)
    image = image.filter(ImageFilter.GaussianBlur(smooth)).point(lambda v: 255 if v > 127 else 0)
    mask = np.asarray(image.filter(ImageFilter.GaussianBlur(7)), dtype=F) / 255
    return mask * mask * (3 - 2 * mask)


def unit(*v: float) -> np.ndarray:
    return np.array(v, F) / np.linalg.norm(v)


def smooth(x: np.ndarray, low: float, high: float) -> np.ndarray:
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def rib(phase: np.ndarray, width: float) -> np.ndarray:
    d = np.abs(phase % 1 - 0.5) * 2 / width
    return np.sqrt(np.clip(1 - d * d, 0, 1)) ** 0.7


def view(lon: float, lat: float) -> np.ndarray:
    a, b, c = np.radians([-lon, lat, -14])
    y = [[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]
    x = [[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]]
    z = [[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]]
    return (np.array(z) @ np.array(x) @ np.array(y)).astype(F)


def globe(size: int, ribs: float, lon: float = 15, lat: float = 15) -> Image.Image:
    """Ray-marched at twice the size, then reduced. `ribs`: from pole to pole, halved."""
    mask = land_mask(40, 14)
    turn, full = view(lon, lat), size * 2
    density, thick, fold = ribs / np.pi * 2, 26 / ribs, np.pi / 7

    def height(p: np.ndarray) -> np.ndarray:
        r = np.sqrt((p * p).sum(-1))
        q = (p @ turn) / r[..., None]
        la, lo = np.arcsin(np.clip(q[..., 1], -1, 1)), np.arctan2(q[..., 0], q[..., 2])
        col = ((lo / np.pi + 1) / 2 * MAP).astype(np.int32) % MAP
        row = np.clip((0.5 - la / np.pi) * MAP / 2, 0, MAP // 2 - 1).astype(np.int32)
        m = mask[row, col]
        # The relief melts away near the edge, for a clean outline.
        front = smooth(p[..., 2] / r, 0.12, 0.52)
        sea = 0.024 * thick * rib(density * la, 0.74) + 0.012 * (1 - front)
        chevron = la + np.abs((lo / fold) % 2 - 1) * fold * 1.1
        relief = 0.032 * thick * (0.4 + 0.6 * front) * rib(density * chevron, 0.8)
        return np.maximum((1 - m) * sea, m * (0.012 + 0.022 * front + relief))

    def outside(p: np.ndarray) -> np.ndarray:
        return np.sqrt((p * p).sum(-1)) - 1 - height(p)

    axis = ((np.arange(full, dtype=F) + 0.5) / full * 2 - 1) * 1.12
    gx, gy = np.meshgrid(axis, -axis)
    inside = np.hypot(gx, gy) < 1.1
    x, y = gx[inside], gy[inside]
    p = np.stack([x, y, np.sqrt(np.maximum(1.21 - x * x - y * y, 0))], -1).astype(F)
    for _ in range(260):
        p[:, 2] -= np.clip(outside(p) * 0.3, -0.008, 0.03)
    solid = (np.abs(outside(p)) < 0.006) & (p[:, 2] > -0.35)
    steps = np.eye(3, dtype=F) * 0.0022
    n = np.stack([outside(p + s) - outside(p - s) for s in steps], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True).clip(1e-6)

    key = unit(-0.62, 0.70, 0.42)
    lit = np.ones(len(p), F)
    for i in range(1, 22):
        gap = outside(p + n * 0.004 + key * (0.006 * i))
        lit = np.minimum(lit, np.clip(0.5 + gap / (0.0035 * i), 0, 1))
    mirror = 2 * n[:, 2:3] * n - np.array([0, 0, 1], F)

    def lamp(low: float, high: float, *at: float) -> np.ndarray:
        return smooth(mirror @ unit(*at), low, high)

    h = height(p)
    light = 0.006 + 0.035 * np.clip(n @ key, 0, 1) * lit
    light += (1.9 * lamp(0.80, 0.995, -0.80, 0.58, 0.10) + 0.75 * lamp(0.88, 1, -0.3, 0.88, 0.35)) * lit
    light += 0.45 * lamp(0.86, 0.99, 0.94, 0.05, -0.32) + 0.10 * lamp(0.90, 0.99, 0.15, -0.95, 0)
    light += (1 - np.clip(n[:, 2], 0, 1)) ** 3 * 0.10
    light *= 0.22 + 0.78 * np.clip((h - h.min()) / 0.05, 0, 1)
    tone = np.clip(1 - np.exp(-light * 2.3), 0, 1) ** (1 / 1.75)
    tone = np.clip(tone * 1.06 - 0.035, 0, 1) * 0.985 + 0.015

    grey, alpha = np.zeros((full, full), F), np.zeros((full, full), F)
    grey[inside], alpha[inside] = tone, solid
    # Premultiplied while reducing: no dark or light fringe around the globe.
    small = [
        np.asarray(Image.fromarray(a).resize((size, size), Image.Resampling.BOX))
        for a in (grey * alpha, alpha)
    ]
    grey = np.clip(small[0] / np.maximum(small[1], 1e-3), 0, 1)
    layers = [Image.fromarray((a * 255).round().astype("uint8")) for a in (grey, small[1])]
    return Image.merge("LA", layers).convert("RGBA")


def crop(image: Image.Image, size: int) -> Image.Image:
    """The globe fills the square."""
    margin = round(image.width * 0.024)
    box = (margin, margin, image.width - margin, image.height - margin)
    return image.crop(box).resize((size, size), Image.Resampling.LANCZOS)


def frame(i: int) -> Image.Image:
    return crop(globe(176, 16, lon=15 - 360 / FRAMES * i), 80)


def main() -> None:
    if not CACHE.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        CACHE.write_bytes(urllib.request.urlopen(LAND, timeout=60).read())
    brand, app = FRONT / "public" / "brand", FRONT / "src" / "app"
    brand.mkdir(exist_ok=True)
    with ProcessPoolExecutor(8) as pool:
        large = pool.submit(globe, 1200, 24, 15, 16)
        mark = pool.submit(globe, 560, 16)
        frames = list(pool.map(frame, range(FRAMES)))
        big, small = crop(large.result(), 1080), crop(mark.result(), 512)
    small.resize((160, 160), Image.Resampling.LANCZOS).save(brand / "mark.webp", quality=90)
    strip = Image.new("RGBA", (80 * FRAMES, 80))
    for i, image in enumerate(frames):
        strip.paste(image, (80 * i, 0))
    strip.save(brand / "spin.webp", quality=80)
    small.resize((96, 96), Image.Resampling.LANCZOS).save(app / "icon.png")
    apple = Image.new("RGB", (180, 180), "white")
    globe_180 = small.resize((148, 148), Image.Resampling.LANCZOS)
    apple.paste(globe_180, (16, 16), globe_180)
    apple.save(app / "apple-icon.png")
    # Shared links: the globe rises from the bottom edge, without text.
    card = Image.new("RGB", (1200, 630), "black")
    card.paste(big.resize((1040, 1040), Image.Resampling.LANCZOS), (80, 40), big.resize((1040, 1040)))
    card.convert("L").save(app / "opengraph-image.png")
    if len(sys.argv) > 1:  # full size copies, for design tools
        big.save(Path(sys.argv[1]) / "globe.png")
        small.save(Path(sys.argv[1]) / "mark.png")


if __name__ == "__main__":
    main()
