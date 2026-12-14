"""Deterministic trip-planning engine over the CSV dataset.

Same inputs always give the same plan, so plans are testable and the agent's
answers are grounded in real rows rather than invented numbers.
All money is INR.
"""

from __future__ import annotations

import hashlib
from datetime import date, timedelta

from . import data

STYLE_CONFIG = {
    "Budget": {"food": 0.16, "local": 0.07, "misc": 0.05, "flight_sort": "price", "per_day": 2},
    "Standard": {"food": 0.26, "local": 0.12, "misc": 0.08, "flight_sort": "price", "per_day": 3},
    "Luxury": {"food": 0.42, "local": 0.20, "misc": 0.14, "flight_sort": "duration", "per_day": 3},
}

MEALS = {
    "Budget": ["Street-food dinner near the hotel", "Local canteen dinner", "Night-market dinner"],
    "Standard": ["Neighbourhood bistro dinner", "Well-reviewed local dinner", "Regional speciality dinner"],
    "Luxury": ["Chef's tasting menu (book ahead)", "Fine-dining dinner", "Rooftop dinner with a view"],
}

DAY_HOURS_LIMIT = 9
# Day trips only to sights within roughly 250 km (lat/long degrees).
DAY_TRIP_DEGREES = 2.3


def _stable_index(seed: str, length: int) -> int:
    if length <= 0:
        return 0
    return int(hashlib.sha256(seed.encode()).hexdigest(), 16) % length


def normalise_style(style: str | None) -> str:
    style = (style or "").strip().title()
    return style if style in STYLE_CONFIG else "Standard"


def daily_base(country: dict, style: str) -> int:
    return {
        "Budget": country["daily_budget_budget_inr"],
        "Luxury": country["daily_budget_luxury_inr"],
    }.get(style, country["daily_budget_standard_inr"])


# --------------------------------------------------------------------------- hotels & flights


def hotel_band(country_id: str, style: str = "Standard") -> list[dict]:
    """The style's slice of the country's hotel price distribution.

    Bands are disjoint, so Budget < Standard < Luxury holds for every country,
    however skewed its inventory is.
    """
    by_price = sorted(data.hotels_of(country_id), key=lambda h: (h["price_per_night_inr"], h["hotel_id"]))
    n = len(by_price)
    if not n:
        return []
    bands = {
        "Budget": (0, max(0, int(n * 0.3))),
        "Standard": (min(n - 1, -(-n * 35 // 100)), max(0, int(n * 0.75))),
        "Luxury": (min(n - 1, -(-n * 80 // 100)), n - 1),
    }
    lo, hi = bands.get(normalise_style(style), bands["Standard"])
    band = by_price[lo : max(lo + 1, hi + 1)]
    if normalise_style(style) == "Budget":
        band = [h for h in band if h["category"] != "hostel"] or band
    return band


def band_nightly(country_id: str, style: str) -> int:
    """Typical nightly rate for the style: the band's median price."""
    band = hotel_band(country_id, style)
    if not band:
        return 0
    prices = sorted(h["price_per_night_inr"] for h in band)
    return prices[len(prices) // 2]


def pick_hotel(country_id: str, city_id: str = "", style: str = "Standard", max_nightly: int = 0) -> dict | None:
    """Best-rated hotel in the style's band (in `city_id` when given). None if the city has none."""
    band = hotel_band(country_id, style)
    if city_id:
        band = [h for h in band if h["city_id"] == city_id]
    if max_nightly:
        band = [h for h in band if h["price_per_night_inr"] <= max_nightly] or band
    if not band:
        return None
    return sorted(band, key=lambda h: (-h["rating"], -h["stars"], h["hotel_id"]))[0]


def search_hotels(country_id: str, city_id: str = "", max_nightly: int = 0, sort: str = "rating") -> list[dict]:
    rows = data.hotels_of(country_id, city_id)
    if max_nightly:
        rows = [h for h in rows if h["price_per_night_inr"] <= max_nightly]
    keys = {
        "rating": lambda h: (-h["rating"], h["price_per_night_inr"]),
        "price": lambda h: (h["price_per_night_inr"], -h["rating"]),
    }
    return sorted(rows, key=keys.get(sort, keys["rating"]))


def search_flights(country_id: str, city_id: str = "", origin: str = "", sort: str = "price") -> list[dict]:
    rows = data.flights_to(country_id, city_id, origin)
    keys = {
        "price": lambda f: (f["price_inr"], f["duration_minutes"]),
        "duration": lambda f: (f["duration_minutes"], f["price_inr"]),
        "departure": lambda f: f["departure_time"],
        "rating": lambda f: (-f["on_time_performance"], f["price_inr"]),
    }
    return sorted(rows, key=keys.get(sort, keys["price"]))


def pick_flight(country_id: str, city_id: str = "", origin: str = "", style: str = "Standard") -> dict | None:
    sort = STYLE_CONFIG[normalise_style(style)]["flight_sort"]
    for args in ((country_id, city_id, origin), (country_id, "", origin), (country_id, "", "")):
        rows = search_flights(*args, sort=sort)
        if rows:
            return rows[0]
    return None


def flight_fare(flight: dict | None, style: str) -> int:
    """Per-person return-trip fare for the style (business class for Luxury)."""
    if not flight:
        return 0
    return flight["price_business_inr"] if normalise_style(style) == "Luxury" else flight["price_inr"]


# --------------------------------------------------------------------------- costs


def cost_breakdown(country: dict, days: int, travellers: int, style: str,
                   stays: list[dict], flight: dict | None) -> dict:
    """Itemised trip cost from the actual stays and flight in the plan."""
    style = normalise_style(style)
    cfg = STYLE_CONFIG[style]
    base = daily_base(country, style)
    rooms = max(1, -(-travellers // 2))
    visa_row = data.visa(country["country_id"])

    stay = sum(s["nightly_inr"] * s["nights"] for s in stays) * rooms
    items = [
        ("Flights", flight_fare(flight, style) * travellers),
        ("Hotels", stay),
        ("Activities", base * 0.34 * days * travellers),
        ("Food", base * cfg["food"] * 4 * days * travellers),
        ("Local transport", base * cfg["local"] * 3 * days * travellers),
        ("Visa & insurance", (visa_row["fee_inr"] if visa_row else 0) * travellers + base * cfg["misc"] * 3 * days * travellers * 0.4),
        ("Miscellaneous", base * cfg["misc"] * 3 * days * travellers * 0.6),
    ]
    breakdown = [{"category": k, "amount_inr": int(round(v))} for k, v in items if v > 0]
    total = sum(b["amount_inr"] for b in breakdown)
    return {
        "total_inr": total,
        "per_person_inr": int(round(total / max(1, travellers))),
        "per_day_inr": int(round(total / max(1, days))),
        "nights": sum(s["nights"] for s in stays),
        "rooms": rooms,
        "breakdown": breakdown,
    }


def estimate(country_id: str, days: int = 6, travellers: int = 2, style: str = "Standard", origin: str = "") -> dict:
    """Cost of a trip without the itinerary detail (same numbers build_plan would give)."""
    if not data.country(country_id):
        return {}
    plan = build_plan(country_id, days=days, travellers=travellers, style=style, origin=origin,
                      start_date=date.today().replace(day=1).isoformat(), with_itinerary=False)
    return {**plan["cost"], "style": plan["style"], "stays": plan["stays"], "flight": plan["flight"]}


def compare_styles(country_id: str, days: int = 6, travellers: int = 2, budget_inr: int = 0, origin: str = "") -> dict:
    """Cost of the trip at every style, and which style the budget supports."""
    options = []
    for style in data.STYLES:
        est = estimate(country_id, days, travellers, style, origin)
        options.append({
            "style": style,
            "total_inr": est["total_inr"],
            "per_person_inr": est["per_person_inr"],
            "hotels": [s["hotel"]["name"] for s in est["stays"] if s["hotel"]],
            "fits_budget": bool(budget_inr) and est["total_inr"] <= budget_inr,
        })
    if budget_inr:
        fitting = [o for o in options if o["fits_budget"]]
        recommended = fitting[-1]["style"] if fitting else None
    else:
        recommended = "Standard"
    tips = []
    if budget_inr and not recommended:
        gap = options[0]["total_inr"] - budget_inr
        per_day = max(1, options[0]["total_inr"] // max(1, days))
        tips.append(f"Even the budget style is about ₹{gap:,} over. Cutting {max(1, -(-gap // per_day))} "
                    "day(s), fewer travellers or an off-season month would close the gap.")
    tips.append("Book flights 6–8 weeks ahead; that window is usually the cheapest.")
    tips.append("Prefer hotels with free cancellation so you can rebook if prices drop.")
    return {"budget_inr": budget_inr, "options": options, "recommended_style": recommended, "tips": tips}


def choose_style(country_id: str, days: int, travellers: int, budget_inr: int, origin: str = "") -> str:
    """Most comfortable style the budget supports (Budget if nothing fits)."""
    return compare_styles(country_id, days, travellers, budget_inr, origin)["recommended_style"] or "Budget"


# --------------------------------------------------------------------------- itinerary

FREE_TIME_IDEAS = [
    ({"food"}, "Food walk through local markets"),
    ({"beach", "islands", "coast", "lagoons"}, "Beach time and sunset"),
    ({"heritage", "history", "culture", "temples", "ruins", "museums", "architecture", "castles"}, "Old-town and heritage walk"),
    ({"nature", "hiking", "trekking", "mountains", "national-parks", "waterfalls", "lakes", "scenic"}, "Scenic hike or nature walk"),
    ({"shopping", "bazaar", "souks"}, "Markets and shopping"),
    ({"nightlife"}, "Evening out in the nightlife district"),
    ({"wellness", "relax", "spiritual"}, "Slow morning: spa, yoga or a café"),
]


def _free_time(city: dict, seed: str, used: set[str]) -> dict:
    ideas = [title for tags, title in FREE_TIME_IDEAS if tags & set(city["tags"])]
    ideas = [i for i in ideas if f"{city['city_id']}:{i}" not in used] or [f"Explore {city['name']} at your own pace"]
    title = ideas[_stable_index(seed, len(ideas))] if len(ideas) > 1 else ideas[0]
    used.add(f"{city['city_id']}:{title}")
    return {"time": "Daytime", "kind": "free", "title": title,
            "detail": f"Free time — {city['tagline'][0].lower() + city['tagline'][1:]}.",
            "hours": 3, "cost_inr": 0}


def _distance(a: dict, b: dict) -> float:
    return ((a["latitude"] - b["latitude"]) ** 2 + (a["longitude"] - b["longitude"]) ** 2) ** 0.5


def _route(country_id: str, city_id: str, days: int, interests: list[str], month: int) -> list[dict]:
    """Cities to visit (at least two days in each), ordered so each hop goes to the nearest next city."""
    all_cities = data.cities_of(country_id)
    if not all_cities:
        return []
    sights = {}
    for a in data.attractions_of(country_id):
        sights[a["city_id"]] = sights.get(a["city_id"], 0) + 1
    # days // 2 (not rounded up) so no city gets a single day — otherwise the last stop
    # would be "arrive, then fly home" on the same day.
    count = max(1, min(len(all_cities), days // 2))

    def score(c: dict) -> float:
        s = c["popularity"] / 10 + c["rating"] * 4 + 5 * sights.get(c["city_id"], 0)
        s += 9 * len(set(c["tags"]) & set(interests))
        if month in c["best_months"]:
            s += 6
        return s

    requested = data.city(city_id) if city_id else None
    first = requested if requested and requested["country_id"] == country_id else data.primary_city(country_id)
    others = sorted((c for c in all_cities if c["city_id"] != first["city_id"]),
                    key=lambda c: (-score(c), c["city_id"]))[: count - 1]
    route = [first]
    while others:
        nxt = min(others, key=lambda c: (_distance(route[-1], c), c["city_id"]))
        route.append(nxt)
        others.remove(nxt)
    return route


def build_plan(country_id: str, city_id: str = "", days: int = 6, travellers: int = 2,
               style: str = "Standard", interests: list[str] | None = None,
               start_date: str = "", origin: str = "", budget_inr: int = 0,
               with_itinerary: bool = True) -> dict:
    """Complete costed day-by-day plan. Raises ValueError for an unknown country."""
    country = data.country(country_id)
    if not country:
        raise ValueError(f"Unknown country id '{country_id}'")
    interests = [i.lower() for i in (interests or [])]
    days = max(1, min(21, int(days or 6)))
    travellers = max(1, min(12, int(travellers or 2)))
    style = normalise_style(style)
    try:
        start = date.fromisoformat(start_date) if start_date else date.today() + timedelta(days=21)
    except ValueError:
        start = date.today() + timedelta(days=21)
    month = start.month

    route = _route(country_id, city_id, days, interests, month)
    days_in = [days // len(route)] * len(route)
    for i in range(days - sum(days_in)):
        days_in[i % len(route)] += 1

    # Stays: one per city; the last city has one night fewer (you fly home on the last day).
    stays = []
    fallback_rate = band_nightly(country_id, style)
    for idx, city in enumerate(route):
        nights = days_in[idx] - (1 if idx == len(route) - 1 else 0)
        if nights <= 0:
            continue
        hotel = pick_hotel(country_id, city["city_id"], style)
        stays.append({
            "city": city["name"],
            "nights": nights,
            "hotel": hotel,
            "nightly_inr": hotel["price_per_night_inr"] if hotel else fallback_rate,
        })
    if not stays:  # one-day trip: no nights
        stays = [{"city": route[0]["name"], "nights": 0, "hotel": pick_hotel(country_id, route[0]["city_id"], style),
                  "nightly_inr": 0}]

    flight = pick_flight(country_id, route[0]["city_id"], origin, style)
    cost = cost_breakdown(country, days, travellers, style, stays, flight)

    itinerary = []
    if with_itinerary:
        itinerary = _days(country, route, days_in, start, travellers, style, interests)

    return {
        "country_id": country_id,
        "country": country["name"],
        "flag": country["flag"],
        "route": [c["name"] for c in route],
        "start_date": start.isoformat(),
        "end_date": (start + timedelta(days=days - 1)).isoformat(),
        "month": month,
        "days": days,
        "travellers": travellers,
        "style": style,
        "interests": interests,
        "origin": (flight["origin_iata"] if flight else origin) or "",
        "in_season": month in country["best_months"],
        "best_months": country["best_months"],
        "itinerary": itinerary,
        "stays": stays,
        "flight": flight,
        "flight_fare_inr": flight_fare(flight, style),
        "visa": data.visa(country_id),
        "cost": cost,
        "budget_inr": int(budget_inr or 0),
        "within_budget": (cost["total_inr"] <= budget_inr) if budget_inr else None,
        "highlights": [s["title"] for s in sorted(
            (s for d in itinerary for s in d["slots"] if s["kind"] == "activity"),
            key=lambda s: -s.get("rating", 0))[:5]],
    }


def _days(country: dict, route: list[dict], days_in: list[int], start: date,
          travellers: int, style: str, interests: list[str]) -> list[dict]:
    days = sum(days_in)
    per_day = STYLE_CONFIG[style]["per_day"]
    base_standard = country["daily_budget_standard_inr"]
    food_share = STYLE_CONFIG[style]["food"]
    pool = data.attractions_of(country["country_id"])
    route_ids = {c["city_id"] for c in route}
    used: set[str] = set()

    def score(a: dict) -> float:
        s = a["rating"] * 12
        if interests and any(i in a["category"].lower() for i in interests):
            s += 15
        if style == "Budget" and a["ticket_price_inr"] == 0:
            s += 8
        if style == "Luxury" and a["ticket_price_inr"] > 5000:
            s += 6
        return s

    itinerary = []
    day_no = 0
    for idx, city in enumerate(route):
        weather = data.monthly_weather(city["city_id"], start.month)
        for d in range(days_in[idx]):
            day_no += 1
            slots = []
            if day_no == 1:
                slots.append({"time": "Arrival", "kind": "transit", "title": f"Arrive in {city['name']}",
                              "detail": "Airport transfer, hotel check-in and a short orientation walk.",
                              "hours": 3, "cost_inr": 0})
            elif d == 0:
                slots.append({"time": "Morning", "kind": "transit", "title": f"Travel to {city['name']}",
                              "detail": f"Move on from {route[idx - 1]['name']}; allow half a day.",
                              "hours": 4, "cost_inr": int(base_standard * 0.3 * travellers)})

            want = per_day - (1 if slots else 0)
            # This city's own sights first; on the last day here (but never on the day you
            # fly home), a sight from a nearby city not on the route can be done as a day trip.
            local = sorted((a for a in pool if a["city_id"] == city["city_id"] and a["attraction_id"] not in used),
                           key=lambda a: (-score(a), a["attraction_id"]))
            if d == days_in[idx] - 1 and day_no != days and len(local) < want:
                nearby = (a for a in pool if a["city_id"] not in route_ids and a["attraction_id"] not in used
                          and _distance(city, a) <= DAY_TRIP_DEGREES)
                local += sorted(nearby, key=lambda a: (-score(a), a["attraction_id"]))[:1]
            hours = sum(s["hours"] for s in slots)
            picked = 0
            for a in local:
                if picked >= want or hours + a["duration_hours"] > DAY_HOURS_LIMIT:
                    continue
                used.add(a["attraction_id"])
                picked += 1
                hours += a["duration_hours"]
                day_trip = a["city_id"] != city["city_id"]
                slots.append({
                    "time": a["best_time_of_day"] or "Daytime",
                    "kind": "activity",
                    "title": a["name"] + (f" (day trip to {a['city']})" if day_trip else ""),
                    "detail": a["tip"],
                    "category": a["category"],
                    "hours": a["duration_hours"],
                    "cost_inr": a["ticket_price_inr"] * travellers,
                    "rating": a["rating"],
                    "booking_required": a["booking_required"],
                })
            if not any(s["kind"] == "activity" for s in slots) and day_no != days:
                slots.append(_free_time(city, f"{city['city_id']}-{day_no}", used))

            meals = MEALS[style]
            slots.append({"time": "Evening", "kind": "meal",
                          "title": meals[_stable_index(f"{city['city_id']}-{day_no}-meal", len(meals))],
                          "detail": f"Roughly ₹{int(base_standard * food_share):,} per person.",
                          "hours": 1.5, "cost_inr": int(base_standard * food_share * travellers)})
            if day_no == days:
                slots.append({"time": "Departure", "kind": "transit", "title": "Check out and fly home",
                              "detail": "Leave 3 hours for an international departure.", "hours": 3, "cost_inr": 0})
            itinerary.append({
                "day": day_no,
                "date": (start + timedelta(days=day_no - 1)).isoformat(),
                "city": city["name"],
                "weather": {"high_c": weather["avg_high_c"], "low_c": weather["avg_low_c"],
                            "condition": weather["condition"], "rain_mm": weather["rainfall_mm"]} if weather else None,
                "slots": slots,
                "cost_inr": sum(s["cost_inr"] for s in slots),
            })
    return itinerary


# --------------------------------------------------------------------------- discovery


def recommend(interests: list[str] | None = None, month: int = 0, days: int = 6, travellers: int = 2,
              budget_inr: int = 0, origin: str = "", limit: int = 5) -> list[dict]:
    """Rank destinations against a brief."""
    interests = [i.lower() for i in (interests or [])]
    results = []
    for country in data.countries():
        reasons = []
        city_tags = {t for c in data.cities_of(country["country_id"]) for t in c["tags"]}
        if interests:
            hits = sum(1 if i in country["tags"] else 0.6 if i in city_tags else 0 for i in interests)
            match = min(1.0, hits / len(interests))
            matched = [i for i in interests if i in country["tags"] or i in city_tags]
            if matched:
                reasons.append("Great for " + ", ".join(matched[:3]))
        else:
            match = 0.5
        score = match * 42
        if month:
            if month in country["best_months"]:
                score += 24
                reasons.append(f"{data.MONTHS[month - 1]} is peak season")
            else:
                score -= 14
        score += country["rating"] / 5 * 14 + country["popularity"] / 100 * 8 + country["safety_index"] / 10 * 6
        est = estimate(country["country_id"], days, travellers, "Standard", origin)
        style = "Standard"
        if budget_inr and est["total_inr"] > budget_inr:
            cheaper = estimate(country["country_id"], days, travellers, "Budget", origin)
            if cheaper["total_inr"] < est["total_inr"]:
                est, style = cheaper, "Budget"
        if budget_inr:
            ratio = est["total_inr"] / budget_inr
            if ratio <= 0.75:
                score += 18
                reasons.append("Comfortably within budget")
            elif ratio <= 1:
                score += 10
                reasons.append("Fits the budget")
            elif ratio <= 1.25:
                score -= 8
            else:
                score -= 34
        results.append({
            "country_id": country["country_id"],
            "country": country["name"],
            "flag": country["flag"],
            "score": round(score, 1),
            "reasons": reasons[:3] or [country["description"].split("—")[0].strip()],
            "estimate_total_inr": est["total_inr"],
            "estimate_per_person_inr": est["per_person_inr"],
            "estimate_style": style,
            "fits_budget": (est["total_inr"] <= budget_inr) if budget_inr else None,
            "_ratio": est["total_inr"] / budget_inr if budget_inr else 0,
            "visa": data.visa(country["country_id"])["visa_type"],
            "best_months": [data.MONTHS[m - 1][:3] for m in country["best_months"]],
        })
    results.sort(key=lambda r: (-r["score"], r["country_id"]))
    if budget_inr:
        # Don't recommend trips far beyond the budget when enough options are close to it.
        close = [r for r in results if r["_ratio"] <= 1.3]
        if len(close) >= 3:
            results = close
    for r in results:
        r.pop("_ratio", None)
    return results[: max(1, min(10, limit))]


def packing_list(country_id: str, month: int = 0, days: int = 6, interests: list[str] | None = None,
                 city_id: str = "") -> dict:
    country = data.country(country_id)
    if not country:
        return {"groups": []}
    city = data.city(city_id) if city_id else data.primary_city(country_id)
    month = month or (country["best_months"][0] if country["best_months"] else date.today().month)
    weather = data.monthly_weather(city["city_id"], month) if city else None
    # A named city's own tags are more precise than the whole country's (Ladakh is not a beach trip).
    tags = (set(city["tags"]) if city_id and city else set(country["tags"]) | set(city["tags"] if city else []))
    tags |= set(interests or [])
    seasons = set()
    if weather:
        if weather["rainfall_mm"] > 110:
            seasons.add("monsoon")
        if weather["avg_high_c"] >= 28:
            seasons.add("summer")
        if weather["avg_low_c"] <= 8:
            seasons.add("winter")
    picked = [
        r for r in data.packing_rules()
        if r["scope"] == "universal" or (r["scope"] == "tag" and r["match"] in tags)
        or (r["scope"] == "season" and r["match"] in seasons)
    ]
    order = ["Documents", "Money", "Clothing", "Footwear", "Health", "Electronics", "Gear", "Beach", "Essentials"]
    groups: dict[str, list] = {}
    for r in picked:
        groups.setdefault(r["category"], []).append({"item": r["item"], "essential": r["essential"]})
    ordered = sorted(groups.items(), key=lambda kv: order.index(kv[0]) if kv[0] in order else 99)
    return {
        "month": data.MONTHS[month - 1],
        "weather": f"{weather['condition']}, {weather['avg_low_c']}–{weather['avg_high_c']}°C" if weather else "",
        "clothing_days": min(7, max(3, -(-days * 7 // 10))),
        "groups": [{"category": k, "items": sorted(v, key=lambda x: (not x["essential"], x["item"]))}
                   for k, v in ordered],
    }


def best_time(country_id: str) -> dict:
    country = data.country(country_id)
    city = data.primary_city(country_id)
    if not country or not city:
        return {}
    months = []
    for m in range(1, 13):
        w = data.monthly_weather(city["city_id"], m)
        months.append({
            "month": data.MONTHS[m - 1][:3],
            "high_c": w["avg_high_c"], "low_c": w["avg_low_c"], "rain_mm": w["rainfall_mm"],
            "condition": w["condition"], "crowds": w["crowd_level"], "best": m in country["best_months"],
        })
    return {"city": city["name"], "best_months": [data.MONTHS[m - 1] for m in country["best_months"]], "months": months}
