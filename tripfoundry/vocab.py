"""Place vocabulary: resolves free text like "bali", "nyc" or "the uk" to dataset ids."""

from __future__ import annotations

import re
from functools import lru_cache

from . import data

COUNTRY_ALIASES = {
    "uae": ["uae", "u.a.e", "emirates", "dubai", "abu dhabi"],
    "uk": ["uk", "u.k", "britain", "great britain", "england", "scotland", "united kingdom"],
    "usa": ["usa", "u.s.a", "america", "united states", "the states"],
    "southkorea": ["south korea", "korea", "s korea", "republic of korea"],
    "newzealand": ["new zealand", "aotearoa"],
    "southafrica": ["south africa", "rsa"],
    "netherlands": ["netherlands", "holland", "the netherlands", "dutch"],
    "czechia": ["czechia", "czech republic", "czech", "prague"],
    "turkey": ["turkey", "turkiye", "türkiye"],
    "srilanka": ["sri lanka", "srilanka", "ceylon"],
    "indonesia": ["indonesia", "bali", "java"],
    "maldives": ["maldives", "the maldives"],
    "switzerland": ["switzerland", "swiss", "the alps"],
    "japan": ["japan", "nippon"],
    "thailand": ["thailand", "siam"],
    "vietnam": ["vietnam", "viet nam"],
    "greece": ["greece", "greek islands", "hellas"],
    "tanzania": ["tanzania", "zanzibar"],
    "china": ["china", "prc"],
    "india": ["india", "bharat"],
    "singapore": ["singapore"],
    "australia": ["australia", "aus"],
    "brazil": ["brazil", "brasil"],
    "argentina": ["argentina", "patagonia"],
    "philippines": ["philippines", "the philippines"],
    "france": ["france", "paris"],
    "italy": ["italy", "italia"],
    "spain": ["spain", "espana", "españa"],
    "germany": ["germany", "deutschland"],
    "norway": ["norway", "norge"],
}

CITY_ALIASES = {
    "usa-new-york-city": ["new york", "nyc", "new york city", "manhattan"],
    "uae-dubai": ["dubai"],
    "india-new-delhi": ["delhi", "new delhi"],
    "india-leh": ["leh", "ladakh"],
    "indonesia-bali-seminyak": ["bali", "seminyak", "canggu"],
    "thailand-bangkok": ["bangkok"],
    "uk-london": ["london"],
    "france-paris": ["paris"],
    "italy-rome": ["rome", "roma"],
    "greece-santorini": ["santorini", "oia"],
    "turkey-cappadocia": ["cappadocia", "goreme", "göreme"],
    "switzerland-zermatt": ["zermatt", "matterhorn"],
    "peru-machu-picchu": ["machu picchu"],
    "tanzania-serengeti": ["serengeti"],
    "kenya-masai-mara": ["masai mara", "maasai mara"],
    "nepal-everest-base-camp": ["everest", "ebc", "everest base camp"],
    "vietnam-ha-long-bay": ["ha long", "halong", "ha long bay"],
    "australia-great-barrier-reef-cairns": ["great barrier reef", "cairns"],
    "usa-grand-canyon": ["grand canyon"],
    "canada-banff": ["banff", "lake louise"],
}

# Too short or too ambiguous to match on their own ("us", "in", "it", ...).
BLOCKED = {"us", "sa", "sg", "oz", "nz", "in", "it", "id", "no", "my", "a", "an", "go"}


def _aliases(base: str, extra: list[str]) -> list[str]:
    found: set[str] = set()

    def add(value: str) -> None:
        value = (value or "").lower().strip()
        if len(value) >= 2 and value not in BLOCKED:
            found.add(value)

    add(base)
    for value in extra:
        add(value)
    paren = re.match(r"^(.+?)\s*\((.+?)\)\s*$", base)
    if paren:  # "Bali (Seminyak)" -> "bali", "seminyak"
        add(paren.group(1))
        add(paren.group(2))
    if "&" in base:  # "Guilin & Yangshuo" -> both halves
        for part in base.split("&"):
            add(part)
    return sorted(found, key=len, reverse=True)


@lru_cache(maxsize=None)
def _index() -> tuple[list[tuple], list[tuple]]:
    country_entries = [
        (c["country_id"], _aliases(c["name"], COUNTRY_ALIASES.get(c["country_id"], [])))
        for c in data.countries()
    ]
    city_entries = [
        (c["city_id"], c["country_id"], _aliases(c["name"], CITY_ALIASES.get(c["city_id"], [])))
        for c in data.cities()
    ]
    return country_entries, city_entries


def _contains(text: str, alias: str) -> bool:
    return re.search(rf"(^|[^a-z]){re.escape(alias)}([^a-z]|$)", text) is not None


def find_places(text: str) -> dict:
    """All countries and cities mentioned in `text`, longest match first."""
    text = " " + (text or "").lower().replace("’", "'") + " "
    countries_found: list[tuple[str, str]] = []
    cities_found: list[tuple[str, str, str]] = []
    country_entries, city_entries = _index()
    for country_id, aliases in country_entries:
        for alias in aliases:
            if _contains(text, alias):
                countries_found.append((country_id, alias))
                break
    for city_id, country_id, aliases in city_entries:
        for alias in aliases:
            if _contains(text, alias):
                cities_found.append((city_id, country_id, alias))
                break
    countries_found.sort(key=lambda x: (-len(x[1]), text.find(x[1])))
    cities_found.sort(key=lambda x: (-len(x[2]), text.find(x[2])))
    return {
        "countries": [c[0] for c in countries_found],
        "cities": [(c[0], c[1]) for c in cities_found],
        "order": sorted(
            {c[0]: text.find(c[1]) for c in countries_found}.items(), key=lambda kv: kv[1]
        ),
    }


def resolve(text: str) -> tuple[str, str]:
    """Resolve a destination name to (country_id, city_id). Empty strings when unknown."""
    if not text:
        return "", ""
    raw = text.strip().lower()
    if data.country(raw):
        return raw, ""
    if data.city(raw):
        return data.city(raw)["country_id"], raw
    places = find_places(raw)
    city_hits = places["cities"]
    country_hits = places["countries"]
    if city_hits:
        city_id, country_id = city_hits[0]
        # A country named explicitly wins over a city in a different country.
        if country_hits and country_hits[0] != country_id:
            return country_hits[0], ""
        return country_id, city_id
    if country_hits:
        return country_hits[0], ""
    return "", ""


def resolve_origin(text: str) -> str:
    """Map 'Mumbai', 'bom', 'bombay' etc. to an origin IATA code, or ''."""
    value = (text or "").strip().lower()
    if not value:
        return ""
    if value.upper() in data.ORIGINS:
        return value.upper()
    extra = {"delhi": "DEL", "bombay": "BOM", "bangalore": "BLR", "madras": "MAA", "calcutta": "CCU"}
    for name, code in extra.items():
        if name in value:
            return code
    for code, name in data.ORIGINS.items():
        if name.lower() in value:
            return code
    return ""
