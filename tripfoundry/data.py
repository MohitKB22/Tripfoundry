"""Read-only access to the CSV dataset in /data.

Every table is parsed once and cached. Values are typed on load:
pipe-separated columns become lists, 0/1 flag columns become booleans and
numeric strings become int/float, so callers never deal with raw strings.
"""

from __future__ import annotations

import csv
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

LIST_COLUMNS = {"tags", "best_months", "amenities"}
BOOL_COLUMNS = {
    "is_primary",
    "free_cancellation",
    "breakfast_included",
    "booking_required",
    "refundable",
    "is_best_month",
    "onward_ticket_required",
    "essential",
    "carry_on_ok",
}
# Columns that look numeric but are identifiers or labels.
TEXT_COLUMNS = {"flight_number", "iso2", "emergency_number", "airline_code", "code", "voltage"}

ORIGINS = {
    "DEL": "New Delhi",
    "BOM": "Mumbai",
    "BLR": "Bengaluru",
    "MAA": "Chennai",
    "HYD": "Hyderabad",
    "CCU": "Kolkata",
}

STYLES = ("Budget", "Standard", "Luxury")

MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def _convert(column: str, raw: str):
    if column in LIST_COLUMNS:
        items = [part.strip() for part in raw.split("|") if part.strip()]
        if column == "best_months":
            return [int(m) for m in items if m.isdigit()]
        return items
    if column in BOOL_COLUMNS:
        return raw.strip() == "1"
    if column in TEXT_COLUMNS:
        return raw
    try:
        return int(raw)
    except ValueError:
        pass
    try:
        return float(raw)
    except ValueError:
        return raw


@lru_cache(maxsize=None)
def table(name: str) -> tuple[dict, ...]:
    """Return every row of data/<name>.csv as typed dicts (cached)."""
    path = DATA_DIR / f"{name}.csv"
    with path.open(encoding="utf-8", newline="") as handle:
        rows = csv.DictReader(handle)
        return tuple({col: _convert(col, val) for col, val in row.items()} for row in rows)


def countries() -> tuple[dict, ...]:
    return table("countries")


def cities() -> tuple[dict, ...]:
    return table("cities")


def hotels() -> tuple[dict, ...]:
    return table("hotels")


def attractions() -> tuple[dict, ...]:
    return table("attractions")


def flights() -> tuple[dict, ...]:
    return table("flights")


def offers() -> tuple[dict, ...]:
    return table("offers")


def packing_rules() -> tuple[dict, ...]:
    return table("packing_rules")


def currencies() -> tuple[dict, ...]:
    return table("currencies")


@lru_cache(maxsize=None)
def _by(name: str, key: str) -> dict:
    return {row[key]: row for row in table(name)}


def country(country_id: str) -> dict | None:
    return _by("countries", "country_id").get(country_id)


def city(city_id: str) -> dict | None:
    return _by("cities", "city_id").get(city_id)


def visa(country_id: str) -> dict | None:
    return _by("visa_rules", "country_id").get(country_id)


def currency(code: str) -> dict | None:
    return _by("currencies", "currency_code").get((code or "").upper())


def cities_of(country_id: str) -> list[dict]:
    """Cities of a country, primary city first, then by popularity."""
    rows = [c for c in cities() if c["country_id"] == country_id]
    return sorted(rows, key=lambda c: (not c["is_primary"], -c["popularity"]))


def primary_city(country_id: str) -> dict | None:
    rows = cities_of(country_id)
    return rows[0] if rows else None


def hotels_of(country_id: str, city_id: str = "") -> list[dict]:
    return [
        h for h in hotels()
        if h["country_id"] == country_id and (not city_id or h["city_id"] == city_id)
    ]


def attractions_of(country_id: str) -> list[dict]:
    return [a for a in attractions() if a["country_id"] == country_id]


def offers_for(country_id: str) -> list[dict]:
    return [o for o in offers() if o["country_id"] == country_id]


def flights_to(country_id: str, city_id: str = "", origin: str = "") -> list[dict]:
    origin = (origin or "").upper()
    return [
        f for f in flights()
        if f["country_id"] == country_id
        and (not city_id or f["city_id"] == city_id)
        and (not origin or f["origin_iata"] == origin)
    ]


@lru_cache(maxsize=None)
def _weather_index() -> dict:
    return {(r["city_id"], r["month"]): r for r in table("weather_monthly")}


def monthly_weather(city_id: str, month: int) -> dict | None:
    return _weather_index().get((city_id, month))


def climate(city_id: str) -> list[dict]:
    return sorted((r for r in table("weather_monthly") if r["city_id"] == city_id), key=lambda r: r["month"])


def forecast(city_id: str) -> list[dict]:
    return sorted((r for r in table("weather_forecast") if r["city_id"] == city_id), key=lambda r: r["day_offset"])


def summary() -> dict:
    return {
        "countries": len(countries()),
        "cities": len(cities()),
        "hotels": len(hotels()),
        "attractions": len(attractions()),
        "flights": len(flights()),
    }
