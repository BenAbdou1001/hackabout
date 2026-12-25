"""Find the country of a city written by hand: "Cambridge, MA", "Toronto", "旧金山"."""

import json
import re
import unicodedata
from functools import cache
from pathlib import Path

import pycountry

from app.services.collect.extract import parse_country

# GeoNames (CC BY 4.0), written by frontend/scripts/build_cities.py.
FILE = Path(__file__).parents[2] / "data" / "cities.json"
CANADA = set("AB BC MB NB NL NS NT NU ON PE QC SK YT".split())
STATES = set(
    "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ "
    "NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR".split()
)
NO_ACCENT_FORM = str.maketrans("łŁđĐøØı", "lLdDoOi")


def simplify(name: str) -> str:
    """Same rule as `simplify` in build_cities.py."""
    plain = "".join(c for c in unicodedata.normalize("NFD", name) if not unicodedata.combining(c))
    return " ".join(re.sub(r"[\W_]+", " ", plain.translate(NO_ACCENT_FORM).lower()).split())


@cache
def _cities() -> dict[str, list[list[str]]]:
    return json.loads(FILE.read_text())


def state_country(code: str) -> str | None:
    return "CA" if code in CANADA else "US" if code in STATES else None


def locate(
    text: str, likely: tuple[str, ...] = (), sure: str | None = None
) -> tuple[str | None, str | None]:
    """(country, city in English).

    `likely`: countries preferred when several cities match. `sure`: the only possible one.
    """
    parts = [p.strip(" .") for p in re.split(r"[,，(（）)]", text) if p.strip(" .")]
    if not parts:
        return sure, None
    written = (state_country(p) or parse_country(p) for p in reversed(parts[1:]))
    country = sure or next(filter(None, written), None)
    for part in parts:
        places = _cities().get(simplify(part), [])
        for code, name in places:
            if code == country or (country is None and code in likely):
                return code, name
        if places and country is None and not likely:
            return places[0][0], places[0][1]
        if places and country:
            # A town too small for the table, known through its larger namesake.
            return country, places[0][1]
    latin = parts[0] if parts[0].isascii() else None
    if country:
        return country, latin
    return parse_country(parts[0]), None


@cache
def _country_names() -> re.Pattern[str]:
    names = {c.name for c in pycountry.countries if "," not in c.name} | {"USA", "UK", "Vietnam"}
    return re.compile(rf"\b({'|'.join(sorted(map(re.escape, names), key=len, reverse=True))})\b")


def mentioned_country(text: str) -> str | None:
    """The country named in a sentence, if there is only one."""
    codes = {parse_country(name) for name in _country_names().findall(text)}
    return codes.pop() if len(codes) == 1 else None
