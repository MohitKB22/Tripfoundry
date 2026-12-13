"""The agent's tools.

Each tool is a plain function over the dataset that returns compact,
JSON-serialisable results. The same tools serve both agents: Gemini calls
them through function calling, and the offline agent calls them directly.
`Toolbox` runs them, records every call for the UI's "agent steps" view and
keeps the most recent trip plan so the plan panel can show it.
"""

from __future__ import annotations

import json
from datetime import date
from typing import Any, Callable

from . import data, planner, vocab
from .fmt import duration


class ToolError(ValueError):
    """A recoverable problem with the arguments; the message is shown to the model."""


def _destination(destination: str) -> tuple[dict, str]:
    country_id, city_id = vocab.resolve(destination or "")
    if not country_id:
        names = ", ".join(c["name"] for c in data.countries())
        raise ToolError(f"Unknown destination '{destination}'. Supported countries: {names}.")
    return data.country(country_id), city_id


def _city_id(country_id: str, city: str) -> str:
    if not city:
        return ""
    _, city_id = vocab.resolve(city)
    if city_id and data.city(city_id)["country_id"] == country_id:
        return city_id
    for c in data.cities_of(country_id):
        if city.lower() in c["name"].lower():
            return c["city_id"]
    return ""


def _month(value: Any) -> int:
    try:
        month = int(value or 0)
    except (TypeError, ValueError):
        return 0
    return month if 1 <= month <= 12 else 0


def _flight_row(f: dict) -> dict:
    return {
        "airline": f["airline"], "flight": f["flight_number"],
        "route": f"{f['origin_iata']} → {f['destination_iata']} ({f['destination_city']})",
        "departs": f["departure_time"], "arrives": f["arrival_time"] + (f" +{f['arrival_day_offset']}d" if f["arrival_day_offset"] else ""),
        "duration": duration(f["duration_minutes"]), "stops": f["stops"],
        "economy_inr": f["price_inr"], "business_inr": f["price_business_inr"],
        "baggage_kg": f["baggage_kg"], "refundable": f["refundable"], "on_time_pct": f["on_time_performance"],
    }


def _hotel_row(h: dict) -> dict:
    return {
        "name": h["name"], "city": h["city"], "stars": h["stars"], "rating": h["rating"],
        "price_per_night_inr": h["price_per_night_inr"], "type": h["category"], "board": h["board"],
        "free_cancellation": h["free_cancellation"], "amenities": h["amenities"][:5],
    }


# --------------------------------------------------------------------------- tools


def recommend_destinations(interests: list[str] | None = None, month: int = 0, days: int = 6,
                           travellers: int = 2, budget_inr: int = 0, origin: str = "", limit: int = 5) -> dict:
    results = planner.recommend(interests or [], _month(month), int(days or 6), int(travellers or 2),
                                int(budget_inr or 0), vocab.resolve_origin(origin), int(limit or 5))
    return {"brief": {"interests": interests or [], "month": data.MONTHS[_month(month) - 1] if _month(month) else None,
                      "days": int(days or 6), "travellers": int(travellers or 2), "budget_inr": int(budget_inr or 0)},
            "destinations": results}


def destination_info(destination: str) -> dict:
    country, _ = _destination(destination)
    visa = data.visa(country["country_id"])
    return {
        "country": country["name"], "flag": country["flag"], "continent": country["continent"],
        "capital": country["capital"], "description": country["description"],
        "languages": country["languages"], "timezone": country["timezone"],
        "currency": f"{country['currency_code']} ({country['currency_symbol']}), 1 {country['currency_code']} ≈ ₹{country['inr_per_unit']}",
        "best_months": [data.MONTHS[m - 1] for m in country["best_months"]],
        "safety_index_out_of_10": country["safety_index"], "rating": country["rating"],
        "tags": country["tags"],
        "daily_budget_per_person_inr": {"Budget": country["daily_budget_budget_inr"],
                                        "Standard": country["daily_budget_standard_inr"],
                                        "Luxury": country["daily_budget_luxury_inr"]},
        "power": f"Plug types {country['plug_types']}, {country['voltage']}",
        "emergency_number": country["emergency_number"],
        "visa_for_indian_passport": {
            "type": visa["visa_type"], "apply_via": visa["apply_via"], "processing_days": visa["processing_days"],
            "fee_inr": visa["fee_inr"], "max_stay_days": visa["max_stay_days"], "notes": visa["notes"],
            "passport_validity_months": visa["passport_validity_months"],
            "onward_ticket_required": visa["onward_ticket_required"],
        } if visa else None,
        "cities": [{"name": c["name"], "tagline": c["tagline"], "tags": c["tags"]} for c in data.cities_of(country["country_id"])],
        "top_attractions": [{"name": a["name"], "city": a["city"], "category": a["category"],
                             "ticket_inr": a["ticket_price_inr"], "rating": a["rating"]}
                            for a in sorted(data.attractions_of(country["country_id"]), key=lambda a: -a["rating"])[:6]],
        "deals": [{"title": o["title"], "code": o["code"], "valid_until": o["valid_until"]}
                  for o in data.offers_for(country["country_id"])][:3],
    }


def search_flights(destination: str, origin: str = "", sort: str = "price", limit: int = 5) -> dict:
    country, city_id = _destination(destination)
    origin_code = vocab.resolve_origin(origin)
    rows = planner.search_flights(country["country_id"], city_id, origin_code, sort or "price")
    if not rows and city_id:
        rows = planner.search_flights(country["country_id"], "", origin_code, sort or "price")
    return {
        "destination": country["name"], "origin": origin_code or "any Indian hub",
        "note": "Fares are per person, return, in INR.",
        "available_origins": data.ORIGINS,
        "flights": [_flight_row(f) for f in rows[: max(1, min(10, int(limit or 5)))]],
    }


def search_hotels(destination: str, city: str = "", style: str = "", max_price_per_night_inr: int = 0,
                  sort: str = "rating", limit: int = 5) -> dict:
    country, city_id = _destination(destination)
    city_id = _city_id(country["country_id"], city) or city_id
    if style:
        band = planner.hotel_band(country["country_id"], style)
        rows = [h for h in band if not city_id or h["city_id"] == city_id]
        if max_price_per_night_inr:
            rows = [h for h in rows if h["price_per_night_inr"] <= max_price_per_night_inr]
        rows.sort(key=lambda h: (h["price_per_night_inr"], -h["rating"]) if sort == "price" else (-h["rating"], h["price_per_night_inr"]))
    else:
        rows = planner.search_hotels(country["country_id"], city_id, int(max_price_per_night_inr or 0), sort or "rating")
    return {
        "destination": country["name"], "city": data.city(city_id)["name"] if city_id else "all cities",
        "style": planner.normalise_style(style) if style else "any",
        "hotels": [_hotel_row(h) for h in rows[: max(1, min(10, int(limit or 5)))]],
    }


def get_weather(destination: str, city: str = "", month: int = 0) -> dict:
    country, city_id = _destination(destination)
    city_id = _city_id(country["country_id"], city) or city_id or data.primary_city(country["country_id"])["city_id"]
    month = _month(month)
    climate = data.climate(city_id)
    result = {
        "city": data.city(city_id)["name"], "country": country["name"],
        "best_months": [data.MONTHS[m - 1] for m in country["best_months"]],
        "climate_by_month": [{"month": r["month_name"], "high_c": r["avg_high_c"], "low_c": r["avg_low_c"],
                              "rain_mm": r["rainfall_mm"], "condition": r["condition"], "crowds": r["crowd_level"]}
                             for r in climate],
    }
    if month:
        r = data.monthly_weather(city_id, month)
        result["requested_month"] = {"month": data.MONTHS[month - 1], "high_c": r["avg_high_c"], "low_c": r["avg_low_c"],
                                     "rain_mm": r["rainfall_mm"], "humidity_pct": r["humidity_pct"],
                                     "condition": r["condition"], "crowds": r["crowd_level"],
                                     "is_best_month": month in country["best_months"]}
    return result


def plan_trip(destination: str, days: int = 6, travellers: int = 2, style: str = "auto",
              interests: list[str] | None = None, start_date: str = "", origin: str = "",
              budget_inr: int = 0) -> dict:
    country, city_id = _destination(destination)
    days = max(1, min(21, int(days or 6)))
    travellers = max(1, min(12, int(travellers or 2)))
    origin_code = vocab.resolve_origin(origin)
    budget_inr = int(budget_inr or 0)
    if start_date:
        try:
            if date.fromisoformat(start_date) < date.today():
                raise ToolError(f"start_date {start_date} is in the past; today is {date.today().isoformat()}.")
        except ValueError as exc:
            if isinstance(exc, ToolError):
                raise
            raise ToolError(f"start_date must be YYYY-MM-DD, got '{start_date}'.") from None
    if not style or style.lower() == "auto":
        style = planner.choose_style(country["country_id"], days, travellers, budget_inr, origin_code) if budget_inr else "Standard"
    plan = planner.build_plan(country["country_id"], city_id, days, travellers, style, interests or [],
                              start_date, origin_code, budget_inr)
    return plan


def compare_budget_styles(destination: str, days: int = 6, travellers: int = 2, budget_inr: int = 0, origin: str = "") -> dict:
    country, _ = _destination(destination)
    result = planner.compare_styles(country["country_id"], max(1, min(21, int(days or 6))),
                                    max(1, int(travellers or 2)), int(budget_inr or 0), vocab.resolve_origin(origin))
    return {"destination": country["name"], "days": int(days or 6), "travellers": int(travellers or 2), **result}


def packing_list(destination: str, month: int = 0, days: int = 6, interests: list[str] | None = None) -> dict:
    country, city_id = _destination(destination)
    result = planner.packing_list(country["country_id"], _month(month), int(days or 6), interests or [], city_id)
    label = f"{data.city(city_id)['name']}, {country['name']}" if city_id else country["name"]
    return {"destination": label, **result}


def convert_currency(amount: float, from_currency: str = "INR", to_currency: str = "INR") -> dict:
    def code(value: str) -> str:
        value = (value or "").strip()
        if data.currency(value):
            return value.upper()
        country_id, _ = vocab.resolve(value)
        if country_id:
            return data.country(country_id)["currency_code"]
        raise ToolError(f"Unknown currency '{value}'. Known codes: {', '.join(c['currency_code'] for c in data.currencies())}.")

    src, dst = code(from_currency), code(to_currency)
    rate_src, rate_dst = data.currency(src)["inr_per_unit"], data.currency(dst)["inr_per_unit"]
    converted = float(amount) * rate_src / rate_dst
    return {"amount": float(amount), "from": src, "to": dst, "result": round(converted, 2),
            "rate": f"1 {src} = {rate_src / rate_dst:.4g} {dst}",
            "note": "Indicative rates from the app's dataset, not live market rates."}


# --------------------------------------------------------------------------- registry

_STR = {"type": "string"}
_INT = {"type": "integer"}
_DEST = {"type": "string", "description": "Country or city name, e.g. 'Japan', 'Kyoto', 'Bali', 'Dubai'."}
_ORIGIN = {"type": "string", "description": "Departure city in India: New Delhi, Mumbai, Bengaluru, Chennai, Hyderabad or Kolkata."}
_INTERESTS = {"type": "array", "items": _STR,
              "description": "Lower-case interest tags, e.g. beach, food, heritage, mountains, nightlife, wildlife, romance, trekking, snow."}

TOOLS: dict[str, tuple[Callable[..., dict], str, dict]] = {
    "recommend_destinations": (recommend_destinations,
        "Rank the 40 supported countries for a traveller brief (interests, month, days, party size, budget). "
        "Use when the user hasn't picked a destination.",
        {"type": "object", "properties": {
            "interests": _INTERESTS, "month": {**_INT, "description": "Travel month 1-12, 0 if unknown."},
            "days": _INT, "travellers": _INT, "budget_inr": {**_INT, "description": "Total trip budget in INR, 0 if none."},
            "origin": _ORIGIN, "limit": _INT}}),
    "destination_info": (destination_info,
        "Facts about a country: description, cities, top attractions, best months, currency, safety, "
        "daily budgets, power plugs, emergency number, visa rules for Indian passport holders and deals.",
        {"type": "object", "properties": {"destination": _DEST}, "required": ["destination"]}),
    "search_flights": (search_flights,
        "Search return flights from Indian hubs to a destination. Fares per person in INR.",
        {"type": "object", "properties": {
            "destination": _DEST, "origin": _ORIGIN,
            "sort": {"type": "string", "enum": ["price", "duration", "departure", "rating"]}, "limit": _INT},
         "required": ["destination"]}),
    "search_hotels": (search_hotels,
        "Search hotels in a destination, optionally a city, a style (Budget/Standard/Luxury price band) or a max nightly price.",
        {"type": "object", "properties": {
            "destination": _DEST, "city": _STR,
            "style": {"type": "string", "enum": ["Budget", "Standard", "Luxury"]},
            "max_price_per_night_inr": _INT,
            "sort": {"type": "string", "enum": ["rating", "price"]}, "limit": _INT},
         "required": ["destination"]}),
    "get_weather": (get_weather,
        "Monthly climate for a destination city (all 12 months, plus detail for one month) and its best months.",
        {"type": "object", "properties": {"destination": _DEST, "city": _STR,
                                          "month": {**_INT, "description": "1-12, optional."}},
         "required": ["destination"]}),
    "plan_trip": (plan_trip,
        "Build a complete costed day-by-day itinerary with route, hotels, flight, visa and cost breakdown. "
        "The plan is shown to the user in the plan panel. Call again to revise it.",
        {"type": "object", "properties": {
            "destination": _DEST,
            "days": {**_INT, "description": "Trip length in days (1-21)."},
            "travellers": _INT,
            "style": {"type": "string", "enum": ["auto", "Budget", "Standard", "Luxury"],
                      "description": "'auto' picks the most comfortable style that fits budget_inr."},
            "interests": _INTERESTS,
            "start_date": {"type": "string", "description": "YYYY-MM-DD, optional; must not be in the past."},
            "origin": _ORIGIN,
            "budget_inr": {**_INT, "description": "Total budget in INR for the whole group, 0 if none."}},
         "required": ["destination"]}),
    "compare_budget_styles": (compare_budget_styles,
        "Cost of a trip at Budget, Standard and Luxury styles and which one a budget supports.",
        {"type": "object", "properties": {"destination": _DEST, "days": _INT, "travellers": _INT,
                                          "budget_inr": _INT, "origin": _ORIGIN},
         "required": ["destination"]}),
    "packing_list": (packing_list,
        "Packing checklist for a destination, month, trip length and interests.",
        {"type": "object", "properties": {"destination": _DEST, "month": _INT, "days": _INT, "interests": _INTERESTS},
         "required": ["destination"]}),
    "convert_currency": (convert_currency,
        "Convert an amount between currencies (codes like INR, USD, THB, or a country name).",
        {"type": "object", "properties": {"amount": {"type": "number"}, "from_currency": _STR, "to_currency": _STR},
         "required": ["amount", "from_currency", "to_currency"]}),
}


def compact_plan(plan: dict) -> dict:
    """What the model sees after plan_trip: enough to describe the plan without the full payload."""
    cost = plan["cost"]
    flight = plan["flight"]
    return {
        "destination": f"{plan['country']} {plan['flag']}",
        "route": " → ".join(plan["route"]),
        "dates": f"{plan['start_date']} to {plan['end_date']}",
        "days": plan["days"], "travellers": plan["travellers"], "style": plan["style"],
        "in_season": plan["in_season"],
        "best_months": [data.MONTHS[m - 1][:3] for m in plan["best_months"]],
        "total_inr": cost["total_inr"], "per_person_inr": cost["per_person_inr"],
        "budget_inr": plan["budget_inr"] or None, "within_budget": plan["within_budget"],
        "cost_breakdown_inr": {b["category"]: b["amount_inr"] for b in cost["breakdown"]},
        "flight": {"airline": flight["airline"], "flight": flight["flight_number"],
                   "from": flight["origin_city"], "duration": duration(flight["duration_minutes"]),
                   "stops": flight["stops"], "fare_per_person_inr": plan["flight_fare_inr"]} if flight else None,
        "stays": [{"city": s["city"], "nights": s["nights"],
                   "hotel": s["hotel"]["name"] if s["hotel"] else f"no {plan['style']} hotel in dataset; budgeted",
                   "nightly_inr": s["nightly_inr"]} for s in plan["stays"]],
        "days_outline": [f"Day {d['day']} {d['city']}: " + "; ".join(
            s["title"] for s in d["slots"] if s["kind"] in ("activity", "free", "transit")) for d in plan["itinerary"]],
        "visa": f"{plan['visa']['visa_type']} (fee ₹{plan['visa']['fee_inr']:,})" if plan["visa"] else None,
        "note": "The full plan is now shown in the plan panel next to the chat.",
    }


def _summary(name: str, result: dict) -> str:
    """One-line description of a tool result for the agent-steps view."""
    if "error" in result:
        return f"⚠️ {result['error'][:120]}"
    if name == "plan_trip":
        return f"{result['days']}-day {result['style']} plan for {result['country']} · ₹{result['cost']['total_inr']:,}"
    if name == "recommend_destinations":
        return "Top picks: " + ", ".join(d["country"] for d in result["destinations"])
    if name == "search_flights":
        f = result["flights"]
        return f"{len(f)} flights, from ₹{min(x['economy_inr'] for x in f):,}" if f else "No flights found"
    if name == "search_hotels":
        return f"{len(result['hotels'])} hotels in {result['city']}"
    if name == "get_weather":
        return f"Climate for {result['city']}; best months {', '.join(m[:3] for m in result['best_months'])}"
    if name == "compare_budget_styles":
        return "; ".join(f"{o['style']} ₹{o['total_inr']:,}" for o in result["options"])
    if name == "convert_currency":
        return f"{result['amount']:,} {result['from']} = {result['result']:,} {result['to']}"
    if name == "packing_list":
        return f"{sum(len(g['items']) for g in result['groups'])} items for {result['destination']}"
    if name == "destination_info":
        return f"{result['country']}: {len(result['cities'])} cities, visa {result['visa_for_indian_passport']['type'] if result['visa_for_indian_passport'] else 'n/a'}"
    return "done"


class Toolbox:
    """Runs tools, applies the user's defaults, records a trace and keeps the latest plan."""

    def __init__(self, defaults: dict | None = None, on_call: Callable[[dict], None] | None = None):
        self.defaults = {k: v for k, v in (defaults or {}).items() if v}
        self.on_call = on_call
        self.trace: list[dict] = []
        self.plan: dict | None = None

    def call(self, name: str, args: dict | None = None) -> dict:
        args = {k: v for k, v in dict(args or {}).items() if v not in (None, "", [])}
        entry = TOOLS.get(name)
        if not entry:
            result: dict = {"error": f"Unknown tool '{name}'. Available: {', '.join(TOOLS)}."}
        else:
            fn = entry[0]
            params = entry[2]["properties"]
            for key in ("origin", "travellers"):
                if key in params and key not in args and key in self.defaults:
                    args[key] = self.defaults[key]
            if name == "plan_trip" and "style" not in args and self.defaults.get("style"):
                args["style"] = self.defaults["style"]
            unknown = [k for k in args if k not in params]
            for key in unknown:
                args.pop(key)
            try:
                result = fn(**args)
            except ToolError as exc:
                result = {"error": str(exc)}
            except (TypeError, ValueError) as exc:
                result = {"error": f"Bad arguments for {name}: {exc}"}
        if name == "plan_trip" and "error" not in result:
            self.plan = result
        step = {"tool": name, "args": args, "ok": "error" not in result, "summary": _summary(name, result)}
        self.trace.append(step)
        if self.on_call:
            self.on_call(step)
        return result

    def call_for_model(self, name: str, args: dict | None = None) -> dict:
        """Like call(), but returns the compact JSON-safe view the model should read."""
        result = self.call(name, args)
        if name == "plan_trip" and "error" not in result:
            result = compact_plan(result)
        return json.loads(json.dumps(result, default=str))
