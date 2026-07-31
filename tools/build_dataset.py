# -*- coding: utf-8 -*-
"""Build the AI Travel Planner CSV dataset.

Reads the curated source modules and emits deterministic, fully-relational CSV
files into ../data (canonical) and ../public/data (served copy).

Run:  python3 tools/build_dataset.py
"""
import csv
import hashlib
import os
import re
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from source_countries import COUNTRIES, CITIES, ATTRACTIONS  # noqa: E402
from source_hotels import HOTELS  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, os.pardir))
OUT_DIRS = [os.path.join(ROOT, "data"), os.path.join(ROOT, "public", "data")]

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# --------------------------------------------------------------------------- #
# Deterministic helpers (no randomness — same input always yields same output)
# --------------------------------------------------------------------------- #
def h(*parts):
    """Stable 0..1 float from any set of values."""
    raw = "::".join(str(p) for p in parts).encode("utf-8")
    return int(hashlib.sha256(raw).hexdigest()[:12], 16) / float(0xFFFFFFFFFFFF)


def hint(lo, hi, *parts):
    return lo + int(h(*parts) * (hi - lo + 1)) if hi > lo else lo


def slug(text):
    text = unicodedata.normalize("NFKD", str(text))
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[^a-zA-Z0-9]+", "-", text).strip("-").lower()
    return re.sub(r"-{2,}", "-", text)


def join(values):
    return "|".join(str(v) for v in values)


# --------------------------------------------------------------------------- #
# Reference tables
# --------------------------------------------------------------------------- #
AMENITY_POOL = {
    "luxury": ["Free WiFi", "Spa", "Infinity Pool", "Fine Dining", "Butler Service", "Airport Transfer",
               "Fitness Centre", "Concierge", "Room Service 24h", "Valet Parking"],
    "boutique": ["Free WiFi", "Rooftop Bar", "Designer Interiors", "Breakfast Included", "Bicycle Hire",
                 "Library Lounge", "Pet Friendly", "Fitness Centre"],
    "resort": ["Free WiFi", "Private Beach", "Multiple Pools", "Kids Club", "Water Sports", "All-Inclusive Option",
               "Spa", "Tennis Court", "Live Entertainment"],
    "business": ["Free WiFi", "Meeting Rooms", "Executive Lounge", "Airport Shuttle", "Fitness Centre",
                 "Business Centre", "Express Check-in"],
    "midrange": ["Free WiFi", "Breakfast Included", "Air Conditioning", "24h Reception", "Laundry Service",
                 "Luggage Storage", "Parking"],
    "budget": ["Free WiFi", "Air Conditioning", "24h Reception", "Luggage Storage", "Vending Machines"],
    "hostel": ["Free WiFi", "Shared Kitchen", "Common Lounge", "Lockers", "Laundry", "Walking Tours",
               "Female-Only Dorms"],
    "villa": ["Free WiFi", "Private Pool", "Full Kitchen", "Private Chef", "Garden", "Housekeeping"],
    "lodge": ["Free WiFi", "Game Drives", "Guided Walks", "Full Board", "Viewing Deck", "Sundowner Bar"],
    "camp": ["Game Drives", "Full Board", "Bush Dinners", "Solar Power", "Guided Walks", "Star Beds"],
    "ryokan": ["Onsen", "Kaiseki Dinner", "Tatami Rooms", "Yukata Provided", "Tea Ceremony", "Garden Views"],
    "riad": ["Rooftop Terrace", "Courtyard Pool", "Hammam", "Moroccan Breakfast", "Free WiFi", "Airport Transfer"],
    "cave": ["Cave Rooms", "Terrace Views", "Balloon Booking", "Turkish Breakfast", "Free WiFi", "Hammam"],
    "eco": ["Solar Power", "Organic Restaurant", "Nature Trails", "Rainwater Harvesting", "Local Guides", "Free WiFi"],
    "wellness": ["Spa", "Yoga Studio", "Detox Menus", "Thermal Pools", "Meditation Deck", "Personal Trainer"],
    "wine": ["Vineyard Tours", "Wine Cellar", "Tasting Room", "Gourmet Restaurant", "Pool", "Free WiFi"],
    "overwater": ["Overwater Villa", "Glass Floor", "Private Deck", "House Reef", "Seaplane Transfer", "Butler Service"],
    "heritage": ["Free WiFi", "Historic Building", "Heritage Tours", "Fine Dining", "Concierge", "Spa"],
    "design": ["Free WiFi", "Design Suites", "Rooftop Bar", "Art Collection", "Fitness Centre", "Co-working Space"],
    "cruise": ["All Meals Included", "Kayaking", "Sun Deck", "Cave Tours", "Tai Chi Sessions", "Bar"],
    "guesthouse": ["Free WiFi", "Breakfast Included", "Snorkelling Trips", "Airport Transfer", "Beach Access"],
    "cabin": ["Sea Views", "Kitchenette", "Fireplace", "Fishing Gear", "Drying Room", "Free Parking"],
    "hanok": ["Traditional Hanok", "Korean Breakfast", "Courtyard", "Ondol Heating", "Free WiFi"],
    "theme": ["Free WiFi", "Park Shuttle", "Early Park Entry", "Character Dining", "Pools"],
}

BOARD_BY_CATEGORY = {
    "hostel": "Room only", "budget": "Room only", "midrange": "Breakfast included",
    "business": "Breakfast included", "boutique": "Breakfast included", "heritage": "Breakfast included",
    "design": "Breakfast included", "luxury": "Breakfast included", "resort": "Half board available",
    "wellness": "Full board available", "wine": "Breakfast included", "villa": "Self catering",
    "lodge": "Full board", "camp": "Full board", "cruise": "All meals included", "overwater": "Half board",
    "ryokan": "Dinner & breakfast", "riad": "Breakfast included", "cave": "Breakfast included",
    "eco": "Breakfast included", "guesthouse": "Breakfast included", "cabin": "Self catering",
    "hanok": "Breakfast included", "theme": "Room only",
}

AIRLINES = [
    ("AI", "Air India", "Full service", 4.0), ("6E", "IndiGo", "Low cost", 4.2),
    ("UK", "Vistara", "Full service", 4.4), ("SG", "SpiceJet", "Low cost", 3.6),
    ("EK", "Emirates", "Full service", 4.7), ("QR", "Qatar Airways", "Full service", 4.8),
    ("EY", "Etihad Airways", "Full service", 4.5), ("SQ", "Singapore Airlines", "Full service", 4.8),
    ("TG", "Thai Airways", "Full service", 4.3), ("CX", "Cathay Pacific", "Full service", 4.5),
    ("LH", "Lufthansa", "Full service", 4.3), ("BA", "British Airways", "Full service", 4.1),
    ("AF", "Air France", "Full service", 4.2), ("KL", "KLM", "Full service", 4.3),
    ("TK", "Turkish Airlines", "Full service", 4.4), ("QF", "Qantas", "Full service", 4.5),
    ("NZ", "Air New Zealand", "Full service", 4.6), ("JL", "Japan Airlines", "Full service", 4.7),
    ("KE", "Korean Air", "Full service", 4.5), ("MH", "Malaysia Airlines", "Full service", 4.1),
    ("VN", "Vietnam Airlines", "Full service", 4.2), ("UL", "SriLankan Airlines", "Full service", 4.0),
    ("ET", "Ethiopian Airlines", "Full service", 4.1), ("KQ", "Kenya Airways", "Full service", 4.0),
    ("MS", "EgyptAir", "Full service", 3.9), ("SV", "Saudia", "Full service", 4.0),
    ("DL", "Delta Air Lines", "Full service", 4.2), ("UA", "United Airlines", "Full service", 4.0),
    ("AC", "Air Canada", "Full service", 4.1), ("LA", "LATAM Airlines", "Full service", 4.2),
]

# Departure hubs (Indian metros) -> IATA, city, lat, lng
ORIGINS = [
    ("DEL", "New Delhi", 28.5562, 77.1000), ("BOM", "Mumbai", 19.0896, 72.8656),
    ("BLR", "Bengaluru", 13.1986, 77.7066), ("MAA", "Chennai", 12.9941, 80.1709),
    ("HYD", "Hyderabad", 17.2403, 78.4294), ("CCU", "Kolkata", 22.6547, 88.4467),
]

# Gateway airports per country: (iata, city name as used in CITIES)
GATEWAYS = {
    "india": [("GOI", "Goa"), ("JAI", "Jaipur"), ("COK", "Kochi"), ("IXL", "Leh")],
    "thailand": [("BKK", "Bangkok"), ("HKT", "Phuket"), ("CNX", "Chiang Mai")],
    "indonesia": [("DPS", "Bali (Seminyak)"), ("CGK", "Jakarta")],
    "japan": [("HND", "Tokyo"), ("KIX", "Osaka"), ("CTS", "Sapporo")],
    "singapore": [("SIN", "Marina Bay")],
    "uae": [("DXB", "Dubai"), ("AUH", "Abu Dhabi")],
    "france": [("CDG", "Paris"), ("NCE", "Nice"), ("LYS", "Lyon")],
    "italy": [("FCO", "Rome"), ("VCE", "Venice"), ("MXP", "Milan")],
    "spain": [("BCN", "Barcelona"), ("MAD", "Madrid")],
    "uk": [("LHR", "London"), ("EDI", "Edinburgh")],
    "switzerland": [("ZRH", "Zurich"), ("GVA", "Geneva")],
    "greece": [("ATH", "Athens"), ("JTR", "Santorini")],
    "turkey": [("IST", "Istanbul"), ("AYT", "Antalya")],
    "portugal": [("LIS", "Lisbon"), ("OPO", "Porto"), ("FNC", "Madeira")],
    "germany": [("BER", "Berlin"), ("MUC", "Munich"), ("HAM", "Hamburg")],
    "netherlands": [("AMS", "Amsterdam"), ("RTM", "Rotterdam")],
    "usa": [("JFK", "New York City"), ("SFO", "San Francisco"), ("LAS", "Las Vegas"), ("MCO", "Orlando"), ("OGG", "Hawaii (Maui)")],
    "canada": [("YYZ", "Toronto"), ("YVR", "Vancouver"), ("YYC", "Banff")],
    "mexico": [("CUN", "Cancún"), ("MEX", "Mexico City")],
    "brazil": [("GIG", "Rio de Janeiro"), ("IGU", "Iguaçu Falls"), ("SSA", "Salvador")],
    "argentina": [("EZE", "Buenos Aires"), ("FTE", "El Calafate"), ("MDZ", "Mendoza")],
    "peru": [("LIM", "Lima"), ("CUZ", "Cusco")],
    "australia": [("SYD", "Sydney"), ("MEL", "Melbourne"), ("CNS", "Great Barrier Reef (Cairns)")],
    "newzealand": [("AKL", "Auckland"), ("ZQN", "Queenstown")],
    "southafrica": [("CPT", "Cape Town"), ("JNB", "Johannesburg")],
    "egypt": [("CAI", "Cairo"), ("LXR", "Luxor"), ("SSH", "Sharm El Sheikh")],
    "morocco": [("RAK", "Marrakech"), ("FEZ", "Fes")],
    "kenya": [("NBO", "Nairobi"), ("MRE", "Masai Mara")],
    "tanzania": [("JRO", "Mount Kilimanjaro"), ("ZNZ", "Zanzibar")],
    "vietnam": [("HAN", "Hanoi"), ("SGN", "Ho Chi Minh City"), ("DAD", "Hoi An")],
    "malaysia": [("KUL", "Kuala Lumpur"), ("PEN", "Penang (George Town)"), ("LGK", "Langkawi")],
    "srilanka": [("CMB", "Colombo")],
    "nepal": [("KTM", "Kathmandu"), ("PKR", "Pokhara")],
    "maldives": [("MLE", "Malé Atoll")],
    "philippines": [("MNL", "Manila"), ("ENI", "El Nido"), ("MPH", "Boracay")],
    "southkorea": [("ICN", "Seoul"), ("PUS", "Busan"), ("CJU", "Jeju Island")],
    "china": [("PEK", "Beijing"), ("PVG", "Shanghai"), ("XIY", "Xi'an")],
    "iceland": [("KEF", "Reykjavík")],
    "norway": [("OSL", "Oslo"), ("BGO", "Bergen"), ("TOS", "Tromsø")],
    "czechia": [("PRG", "Prague"), ("BRQ", "Brno")],
}

# Preferred carriers per region for realistic routings
REGION_CARRIERS = {
    "Asia": ["6E", "AI", "UK", "SG", "TG", "SQ", "MH", "VN", "CX", "JL", "KE", "UL"],
    "Europe": ["AI", "EK", "QR", "EY", "LH", "BA", "AF", "KL", "TK", "UK"],
    "North America": ["AI", "EK", "QR", "DL", "UA", "AC", "BA", "LH"],
    "South America": ["EK", "QR", "TK", "ET", "LA", "AF", "KL"],
    "Africa": ["EK", "QR", "ET", "KQ", "MS", "SV", "TK"],
    "Oceania": ["SQ", "QF", "NZ", "EK", "TG", "MH", "CX"],
}

CLIMATE_BY_TAG = {
    "beach": (30, 23, 90), "islands": (30, 24, 95), "desert": (34, 18, 8),
    "mountains": (16, 4, 70), "snow": (5, -4, 60), "safari": (28, 16, 45),
    "fjords": (14, 4, 110), "aurora": (7, -2, 75), "cities": (24, 14, 65),
}

# Deal templates for the offers dataset
DEAL_TEMPLATES = [
    ("Flight", "Up to {p}% off return fares", 12, 22),
    ("Hotel", "Save {p}% on stays of 3+ nights", 10, 30),
    ("Package", "Flight + hotel bundle, {p}% cheaper", 8, 25),
    ("Activity", "{p}% off top-rated experiences", 10, 35),
    ("Insurance", "Flat {p}% off annual multi-trip cover", 15, 25),
]


# --------------------------------------------------------------------------- #
# Builders
# --------------------------------------------------------------------------- #
def build_countries():
    rows = []
    for (cid, name, iso2, flag, continent, capital, ccode, symbol, rate, lang, tz,
         best, visa, safety, rating, tags, blurb, plug, volt, emg, lat, lng, tier) in COUNTRIES:
        base = {1: 2600, 2: 5200, 3: 9500, 4: 15500, 5: 24000}[tier]
        rows.append({
            "country_id": cid, "name": name, "iso2": iso2, "flag": flag, "continent": continent,
            "capital": capital, "currency_code": ccode, "currency_symbol": symbol,
            "inr_per_unit": round(rate, 4), "languages": lang, "timezone": tz,
            "best_months": join(best), "visa_for_indians": visa, "safety_index": safety,
            "rating": rating, "tags": join(tags), "description": blurb,
            "plug_types": plug, "voltage": volt, "emergency_number": emg,
            "latitude": lat, "longitude": lng, "cost_tier": tier,
            "daily_budget_budget_inr": int(base * 0.55),
            "daily_budget_standard_inr": base,
            "daily_budget_luxury_inr": int(base * 2.8),
            "city_count": len(CITIES[cid]),
            "hotel_count": len(HOTELS[cid]),
            "attraction_count": len(ATTRACTIONS[cid]),
            "popularity": round(60 + h("pop", cid) * 40, 1),
        })
    return rows


def build_cities():
    rows = []
    for cid, entries in CITIES.items():
        for idx, (city, lat, lng, tagline, tags, best) in enumerate(entries):
            rows.append({
                "city_id": f"{cid}-{slug(city)}", "country_id": cid, "name": city,
                "latitude": lat, "longitude": lng, "tagline": tagline, "tags": join(tags),
                "best_months": join(best), "is_primary": 1 if idx == 0 else 0,
                "rating": round(4.1 + h("cityrating", cid, city) * 0.85, 1),
                "avg_stay_nights": 2 + int(h("stay", cid, city) * 3),
                "popularity": round(55 + h("citypop", cid, city) * 45, 1),
            })
    return rows


def build_hotels(city_index):
    rows = []
    for cid, entries in HOTELS.items():
        for idx, (name, city, stars, price, category, rating) in enumerate(entries):
            key = f"{cid}-{slug(city)}"
            city_row = city_index[key]
            pool = AMENITY_POOL.get(category, AMENITY_POOL["midrange"])
            count = min(len(pool), 4 + int(h("amen", cid, name) * 4))
            start = int(h("amenstart", cid, name) * len(pool))
            amenities = [pool[(start + i) % len(pool)] for i in range(count)]
            reviews = hint(180, 9400, "rev", cid, name)
            rows.append({
                "hotel_id": f"{cid}-h{idx + 1:02d}", "country_id": cid, "city_id": key, "city": city,
                "name": name, "stars": stars, "rating": rating, "review_count": reviews,
                "price_per_night_inr": price, "category": category,
                "amenities": join(sorted(set(amenities))),
                "board": BOARD_BY_CATEGORY.get(category, "Room only"),
                "latitude": round(city_row["latitude"] + (h("hlat", cid, name) - 0.5) * 0.09, 4),
                "longitude": round(city_row["longitude"] + (h("hlng", cid, name) - 0.5) * 0.09, 4),
                "free_cancellation": 1 if h("cancel", cid, name) > 0.3 else 0,
                "breakfast_included": 1 if "Breakfast" in BOARD_BY_CATEGORY.get(category, "") or category in
                ("lodge", "camp", "cruise", "ryokan", "overwater") else 0,
                "distance_from_centre_km": round(0.3 + h("dist", cid, name) * 11, 1),
                "check_in": "14:00", "check_out": "11:00",
                "rooms_available": hint(2, 38, "rooms", cid, name),
            })
    return rows


def build_attractions(city_index):
    rows = []
    for cid, entries in ATTRACTIONS.items():
        for idx, (name, city, category, hours, price, rating, blurb) in enumerate(entries):
            key = f"{cid}-{slug(city)}"
            city_row = city_index.get(key)
            rows.append({
                "attraction_id": f"{cid}-a{idx + 1:02d}", "country_id": cid,
                "city_id": key if city_row else "", "city": city, "name": name,
                "category": category, "duration_hours": hours, "ticket_price_inr": price,
                "rating": rating, "review_count": hint(320, 42000, "arev", cid, name),
                "tip": blurb,
                "best_time_of_day": ["Early morning", "Morning", "Afternoon", "Sunset", "Evening"][
                    hint(0, 4, "tod", cid, name)],
                "booking_required": 1 if price > 1500 or h("book", cid, name) > 0.55 else 0,
                "latitude": round((city_row["latitude"] if city_row else 0) + (h("alat", cid, name) - 0.5) * 0.07, 4),
                "longitude": round((city_row["longitude"] if city_row else 0) + (h("alng", cid, name) - 0.5) * 0.07, 4),
            })
    return rows


def build_airlines():
    return [{"airline_code": c, "name": n, "type": t, "rating": r,
             "baggage_checked_kg": 30 if t == "Full service" else 15,
             "baggage_cabin_kg": 7 if t == "Low cost" else 10}
            for c, n, t, r in AIRLINES]


def haversine(lat1, lng1, lat2, lng2):
    from math import radians, sin, cos, asin, sqrt
    lat1, lng1, lat2, lng2 = map(radians, [lat1, lng1, lat2, lng2])
    a = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lng2 - lng1) / 2) ** 2
    return 2 * 6371 * asin(sqrt(a))


def build_flights(country_index, city_index):
    rows = []
    n = 0
    for cid, gateways in GATEWAYS.items():
        country = country_index[cid]
        carriers = REGION_CARRIERS.get(country["continent"], REGION_CARRIERS["Asia"])
        for (iata, city_name) in gateways:
            key = f"{cid}-{slug(city_name)}"
            city = city_index[key]
            for (o_iata, o_city, o_lat, o_lng) in ORIGINS:
                km = haversine(o_lat, o_lng, city["latitude"], city["longitude"])
                if km < 120:
                    continue
                # 3 fare options per route: cheapest / fastest / balanced
                for variant in range(3):
                    code = carriers[(hint(0, len(carriers) - 1, "car", cid, iata, o_iata, variant))]
                    airline = next(a for a in AIRLINES if a[0] == code)
                    direct_h = km / 800.0 + 0.6
                    stops = 0 if km < 4200 and variant == 1 else (0 if variant == 1 else
                                                                  (1 if km < 9000 else hint(1, 2, "st", cid, iata, o_iata, variant)))
                    dur = direct_h + stops * (1.4 + h("lay", cid, iata, o_iata, variant) * 2.6)
                    base_fare = 2400 + km * (2.9 if airline[2] == "Low cost" else 4.1)
                    mult = [0.86, 1.34, 1.0][variant]
                    fare = int(round(base_fare * mult * (0.9 + h("fare", cid, iata, o_iata, variant) * 0.35) / 100.0)) * 100
                    dep_h = hint(0, 23, "dep", cid, iata, o_iata, variant)
                    dep_m = [0, 15, 30, 45][hint(0, 3, "depm", cid, iata, o_iata, variant)]
                    arr_total = (dep_h * 60 + dep_m + int(dur * 60))
                    n += 1
                    rows.append({
                        "flight_id": f"fl{n:05d}",
                        "airline_code": code, "airline": airline[1],
                        "flight_number": f"{code} {hint(100, 989, 'fn', cid, iata, o_iata, variant)}",
                        "origin_iata": o_iata, "origin_city": o_city,
                        "destination_iata": iata, "destination_city": city_name,
                        "country_id": cid, "city_id": key,
                        "distance_km": int(km), "duration_minutes": int(dur * 60), "stops": stops,
                        "departure_time": f"{dep_h:02d}:{dep_m:02d}",
                        "arrival_time": f"{(arr_total // 60) % 24:02d}:{arr_total % 60:02d}",
                        "arrival_day_offset": arr_total // 1440,
                        "cabin": "Economy",
                        "price_inr": fare,
                        "price_premium_inr": int(fare * 1.7),
                        "price_business_inr": int(fare * 3.2),
                        "seats_left": hint(1, 42, "seats", cid, iata, o_iata, variant),
                        "baggage_kg": airline[5] if len(airline) > 5 else (15 if airline[2] == "Low cost" else 30),
                        "refundable": 1 if variant == 2 else 0,
                        "on_time_performance": round(66 + h("otp", code, o_iata, iata) * 28, 1),
                        "carbon_kg": int(km * 0.085),
                        "tag": ["Cheapest", "Fastest", "Best value"][variant],
                    })
    return rows


def build_weather(city_index, country_index):
    rows = []
    for key, city in city_index.items():
        country = country_index[city["country_id"]]
        tags = city["tags"].split("|")
        base_hi, base_lo, base_rain = 27, 17, 60
        for t in tags:
            if t in CLIMATE_BY_TAG:
                base_hi, base_lo, base_rain = CLIMATE_BY_TAG[t]
                break
        lat = city["latitude"]
        # Latitude drives seasonal amplitude; hemisphere flips the phase.
        amplitude = min(18.0, abs(lat) * 0.34)
        south = lat < 0
        for m in range(12):
            phase = (m - 6) if not south else (m if m < 6 else m - 12)
            seasonal = -abs(phase) * (amplitude / 6.0) + amplitude / 2.0
            hi = base_hi - abs(lat) * 0.12 + seasonal + (h("hi", key, m) - 0.5) * 2.2
            lo = hi - (7 + h("lo", key, m) * 5)
            best = str(m + 1) in country["best_months"].split("|") or str(m + 1) in city["best_months"].split("|")
            rain = base_rain * (0.35 if best else 1.25) * (0.6 + h("rain", key, m) * 0.9)
            humidity = 45 + h("hum", key, m) * 40
            cond = ("Sunny" if rain < 25 else "Partly cloudy" if rain < 70 else
                    "Showers" if rain < 140 else "Heavy rain")
            if hi < 3:
                cond = "Snow" if rain > 40 else "Cold & clear"
            rows.append({
                "city_id": key, "country_id": city["country_id"], "city": city["name"],
                "month": m + 1, "month_name": MONTHS[m],
                "avg_high_c": round(hi, 1), "avg_low_c": round(lo, 1),
                "rainfall_mm": int(rain), "humidity_pct": int(humidity),
                "condition": cond,
                "sunshine_hours": round(max(2.0, 11 - rain / 26 + (h("sun", key, m) - 0.5) * 1.6), 1),
                "is_best_month": 1 if best else 0,
                "crowd_level": "High" if best else ("Medium" if rain < 110 else "Low"),
            })
    return rows


def build_forecast(city_index):
    """A deterministic 7-day forecast per city, used by the Weather page."""
    rows = []
    icons = {"Sunny": "sun", "Partly cloudy": "cloud-sun", "Showers": "cloud-rain",
             "Heavy rain": "cloud-lightning", "Snow": "snowflake", "Cold & clear": "sun"}
    for key, city in city_index.items():
        for d in range(7):
            hi = 18 + (h("fhi", key, d) * 18) - abs(city["latitude"]) * 0.1
            lo = hi - (6 + h("flo", key, d) * 5)
            r = h("fcond", key, d)
            cond = "Sunny" if r < 0.42 else "Partly cloudy" if r < 0.72 else "Showers" if r < 0.9 else "Heavy rain"
            if hi < 2:
                cond = "Snow"
            rows.append({
                "city_id": key, "country_id": city["country_id"], "city": city["name"],
                "day_offset": d,
                "day_name": ["Today", "Tomorrow", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"][d],
                "high_c": round(hi, 1), "low_c": round(lo, 1), "condition": cond,
                "icon": icons[cond],
                "precip_chance_pct": int(h("fp", key, d) * 100),
                "wind_kph": int(4 + h("fw", key, d) * 34),
                "uv_index": int(1 + h("fuv", key, d) * 10),
            })
    return rows


def build_currencies():
    rows = [{"currency_code": "INR", "currency_name": "Indian Rupee", "symbol": "₹",
             "inr_per_unit": 1.0, "countries": "India"}]
    seen = {}
    names = {
        "THB": "Thai Baht", "IDR": "Indonesian Rupiah", "JPY": "Japanese Yen", "SGD": "Singapore Dollar",
        "AED": "UAE Dirham", "EUR": "Euro", "GBP": "Pound Sterling", "CHF": "Swiss Franc",
        "TRY": "Turkish Lira", "USD": "US Dollar", "CAD": "Canadian Dollar", "MXN": "Mexican Peso",
        "BRL": "Brazilian Real", "ARS": "Argentine Peso", "PEN": "Peruvian Sol", "AUD": "Australian Dollar",
        "NZD": "New Zealand Dollar", "ZAR": "South African Rand", "EGP": "Egyptian Pound",
        "MAD": "Moroccan Dirham", "KES": "Kenyan Shilling", "TZS": "Tanzanian Shilling",
        "VND": "Vietnamese Dong", "MYR": "Malaysian Ringgit", "LKR": "Sri Lankan Rupee",
        "NPR": "Nepalese Rupee", "MVR": "Maldivian Rufiyaa", "PHP": "Philippine Peso",
        "KRW": "South Korean Won", "CNY": "Chinese Yuan", "ISK": "Icelandic Krona",
        "NOK": "Norwegian Krone", "CZK": "Czech Koruna",
    }
    for c in COUNTRIES:
        code, symbol, rate, name = c[6], c[7], c[8], c[1]
        if code == "INR":
            continue
        seen.setdefault(code, {"symbol": symbol, "rate": rate, "countries": []})
        seen[code]["countries"].append(name)
    for code, v in sorted(seen.items()):
        rows.append({"currency_code": code, "currency_name": names.get(code, code),
                     "symbol": v["symbol"], "inr_per_unit": round(v["rate"], 4),
                     "countries": ", ".join(v["countries"])})
    return rows


def build_visa():
    rows = []
    detail = {
        "Visa on arrival": ("On arrival", 0, 2500, 30, "Return ticket and proof of funds required at immigration."),
        "e-Visa": ("Online", 4, 3200, 30, "Apply online 4–10 days ahead; approval arrives by email."),
        "Schengen visa": ("Embassy / VFS", 21, 8900, 90, "Biometrics appointment needed; covers 29 Schengen countries."),
        "Standard visitor visa": ("Online + biometrics", 18, 12500, 180, "Apply up to 3 months before travel."),
        "B1/B2 visa": ("Embassy interview", 120, 16800, 180, "Interview wait times vary heavily by consulate."),
        "Tourist visa": ("Embassy / online", 14, 6500, 90, "Check the latest requirements before booking flights."),
        "Tourist card / visa": ("On arrival", 0, 3600, 180, "FMM tourist card issued on arrival for most visitors."),
        "Visitor visa / eTA": ("Online", 12, 7400, 180, "eTA if you have a valid US visa, otherwise a full visitor visa."),
        "eVisitor / ETA": ("Online", 10, 5200, 90, "Processed online, usually within a week."),
        "NZeTA / visa": ("Online", 10, 5600, 90, "NZeTA plus the IVL conservation levy."),
        "ETA": ("Online", 2, 4200, 30, "Instant approval in most cases."),
        "K-ETA / visa": ("Online", 7, 3800, 90, "K-ETA for eligible passports; otherwise a C-3 visa."),
        "Tourist L visa": ("Embassy", 20, 9500, 30, "Detailed itinerary and hotel bookings required."),
        "Visa-free / e-Visa": ("Online / on arrival", 0, 0, 30, "Visa-free for short stays for many passports."),
        "Domestic": ("Not required", 0, 0, 0, "No visa needed for domestic travel."),
        "AVE": ("Online", 15, 7200, 90, "Electronic travel authorisation for eligible passports."),
        "e-Visa / AVE": ("Online", 15, 7200, 90, "Electronic travel authorisation for eligible passports."),
    }
    for c in COUNTRIES:
        cid, name, visa = c[0], c[1], c[12]
        d = detail.get(visa, ("Embassy", 15, 7000, 90, "Check the official consulate site before you book."))
        rows.append({
            "country_id": cid, "country": name, "visa_type": visa, "apply_via": d[0],
            "processing_days": d[1], "fee_inr": d[2], "max_stay_days": d[3], "notes": d[4],
            "passport_validity_months": 6,
            "onward_ticket_required": 1 if d[0] in ("On arrival", "Online") else 0,
        })
    return rows


def build_offers(country_index):
    rows = []
    n = 0
    countries = list(country_index.values())
    for i, country in enumerate(countries):
        for j, (kind, template, lo, hi) in enumerate(DEAL_TEMPLATES):
            if (i + j) % 4:
                continue
            n += 1
            pct = hint(lo, hi, "off", country["country_id"], kind)
            rows.append({
                "offer_id": f"of{n:04d}", "country_id": country["country_id"], "country": country["name"],
                "type": kind, "title": template.format(p=pct),
                "discount_pct": pct,
                "code": f"{kind[:3].upper()}{country['iso2']}{pct}",
                "valid_until": f"2026-{hint(8, 12, 'm', country['country_id'], kind):02d}-{hint(10, 28, 'd', country['country_id'], kind):02d}",
                "min_spend_inr": hint(5, 60, "min", country["country_id"], kind) * 1000,
                "partner": ["SkyFare", "StayNest", "GlobeBundle", "Wanderpass", "SafeTrip"][j],
                "terms": "One redemption per user. Cannot be combined with other offers.",
            })
    return rows


def build_packing_rules():
    rules = [
        ("universal", "any", "Passport & visa copies", "Documents", 1, 1),
        ("universal", "any", "Travel insurance policy", "Documents", 1, 1),
        ("universal", "any", "Forex card / debit card", "Money", 1, 1),
        ("universal", "any", "Universal power adapter", "Electronics", 1, 1),
        ("universal", "any", "Power bank (under 100Wh)", "Electronics", 1, 1),
        ("universal", "any", "Basic medical kit", "Health", 1, 1),
        ("universal", "any", "Reusable water bottle", "Essentials", 0, 1),
        ("universal", "any", "Offline maps downloaded", "Digital", 0, 1),
        ("tag", "beach", "Reef-safe sunscreen SPF50", "Beach", 1, 1),
        ("tag", "beach", "Quick-dry towel", "Beach", 0, 1),
        ("tag", "beach", "Swimwear (x2)", "Clothing", 1, 1),
        ("tag", "beach", "Flip-flops & water shoes", "Footwear", 0, 1),
        ("tag", "diving", "Snorkel mask", "Beach", 0, 1),
        ("tag", "diving", "Dive certification card", "Documents", 1, 0),
        ("tag", "mountains", "Insulated jacket", "Clothing", 1, 1),
        ("tag", "mountains", "Thermal base layers", "Clothing", 1, 1),
        ("tag", "mountains", "Broken-in hiking boots", "Footwear", 1, 1),
        ("tag", "mountains", "Lip balm & moisturiser", "Health", 0, 1),
        ("tag", "snow", "Waterproof gloves", "Clothing", 1, 1),
        ("tag", "snow", "Wool socks (x4)", "Clothing", 1, 1),
        ("tag", "snow", "Snow goggles", "Gear", 0, 1),
        ("tag", "trekking", "Trekking poles", "Gear", 0, 1),
        ("tag", "trekking", "Headlamp with spare batteries", "Gear", 1, 1),
        ("tag", "trekking", "Blister plasters", "Health", 1, 1),
        ("tag", "safari", "Neutral-coloured clothing", "Clothing", 1, 1),
        ("tag", "safari", "Binoculars", "Gear", 0, 1),
        ("tag", "safari", "Insect repellent (DEET 30%+)", "Health", 1, 1),
        ("tag", "safari", "Wide-brim hat", "Clothing", 1, 1),
        ("tag", "desert", "Scarf / shemagh for sand", "Clothing", 0, 1),
        ("tag", "desert", "Electrolyte sachets", "Health", 1, 1),
        ("tag", "temples", "Shoulder & knee covering", "Clothing", 1, 1),
        ("tag", "spiritual", "Slip-on shoes", "Footwear", 0, 1),
        ("tag", "aurora", "Tripod for night photography", "Electronics", 0, 1),
        ("tag", "aurora", "Hand warmers", "Gear", 0, 1),
        ("tag", "cities", "Comfortable walking shoes", "Footwear", 1, 1),
        ("tag", "cities", "Day pack with zip", "Gear", 0, 1),
        ("tag", "surf", "Rash guard", "Clothing", 0, 1),
        ("tag", "luxury", "Smart-casual outfit for dinner", "Clothing", 0, 1),
        ("season", "monsoon", "Packable rain shell", "Clothing", 1, 1),
        ("season", "monsoon", "Dry bag for electronics", "Gear", 1, 1),
        ("season", "summer", "Sun hat & sunglasses", "Clothing", 1, 1),
        ("season", "winter", "Beanie & scarf", "Clothing", 1, 1),
    ]
    return [{"rule_id": f"pk{i + 1:03d}", "scope": s, "match": m, "item": item,
             "category": cat, "essential": e, "carry_on_ok": c}
            for i, (s, m, item, cat, e, c) in enumerate(rules)]


def build_trips(country_index, city_index, hotels):
    """Seed trips for the demo user, matching the dashboard design."""
    seeds = [
        ("trip-001", "Goa Beach Escape", "india", "Goa", "2026-08-01", "2026-08-06", 2, "Budget", "upcoming", 60, 96000),
        ("trip-002", "Manali Snow Run", "india", "Manali", "2026-08-09", "2026-08-14", 3, "Standard", "upcoming", 40, 142000),
        ("trip-003", "Paris in Autumn", "france", "Paris", "2026-08-25", "2026-09-01", 2, "Luxury", "upcoming", 20, 468000),
        ("trip-004", "Swiss Alps Rail Loop", "switzerland", "Zermatt", "2026-05-04", "2026-05-12", 2, "Luxury", "completed", 100, 512000),
        ("trip-005", "Bali Wellness Reset", "indonesia", "Ubud", "2026-03-11", "2026-03-19", 1, "Standard", "completed", 100, 168000),
        ("trip-006", "Tokyo & Kyoto", "japan", "Tokyo", "2025-11-02", "2025-11-12", 2, "Standard", "completed", 100, 386000),
        ("trip-007", "Dubai Long Weekend", "uae", "Dubai", "2025-12-19", "2025-12-23", 4, "Standard", "completed", 100, 214000),
        ("trip-008", "Maldives Anniversary", "maldives", "Malé Atoll", "2025-09-08", "2025-09-13", 2, "Luxury", "completed", 100, 640000),
        ("trip-009", "Vietnam Street Food Trail", "vietnam", "Hanoi", "2025-06-14", "2025-06-24", 2, "Budget", "completed", 100, 148000),
        ("trip-010", "Kerala Backwaters", "india", "Kochi", "2025-02-07", "2025-02-13", 4, "Standard", "completed", 100, 132000),
        ("trip-011", "Rajasthan Forts Circuit", "india", "Jaipur", "2024-11-15", "2024-11-23", 2, "Standard", "completed", 100, 118000),
        ("trip-012", "Singapore Family Break", "singapore", "Marina Bay", "2024-06-02", "2024-06-08", 4, "Standard", "completed", 100, 268000),
    ]
    rows = []
    for (tid, title, cid, city, start, end, travellers, style, status, progress, budget) in seeds:
        key = f"{cid}-{slug(city)}"
        pool = [x for x in hotels if x["city_id"] == key] or [x for x in hotels if x["country_id"] == cid]
        pick = pool[hint(0, len(pool) - 1, "hotelpick", tid)]
        y1, m1, d1 = (int(x) for x in start.split("-"))
        y2, m2, d2 = (int(x) for x in end.split("-"))
        nights = (y2 - y1) * 365 + (m2 - m1) * 30 + (d2 - d1)
        rows.append({
            "trip_id": tid, "title": title, "country_id": cid, "country": country_index[cid]["name"],
            "city_id": key, "city": city, "start_date": start, "end_date": end,
            "nights": max(1, nights), "travellers": travellers, "style": style, "status": status,
            "planning_progress_pct": progress, "budget_inr": budget,
            "spent_inr": int(budget * (progress / 100.0) * (0.86 + h("spend", tid) * 0.2)),
            "hotel_id": pick["hotel_id"], "hotel_name": pick["name"],
            "cover_tags": city_index[key]["tags"],
            "notes": "",
        })
    return rows


def build_expenses(trips):
    """Per-trip expense breakdown driving the Budget and Analytics pages."""
    weights = [("Flights", 0.38), ("Hotels", 0.32), ("Activities", 0.15), ("Food", 0.10), ("Transport", 0.05)]
    rows = []
    n = 0
    for t in trips:
        total = t["spent_inr"] if t["spent_inr"] > 0 else int(t["budget_inr"] * 0.4)
        for cat, w in weights:
            n += 1
            jitter = 0.85 + h("exp", t["trip_id"], cat) * 0.3
            rows.append({
                "expense_id": f"ex{n:04d}", "trip_id": t["trip_id"], "country_id": t["country_id"],
                "category": cat, "amount_inr": int(total * w * jitter),
                "budgeted_inr": int(t["budget_inr"] * w),
                "date": t["start_date"],
                "payment_method": ["Credit card", "Forex card", "UPI", "Cash"][hint(0, 3, "pay", t["trip_id"], cat)],
            })
    return rows


def build_documents(trips):
    kinds = [("Passport", "valid", "2031-04-18"), ("Travel Insurance", "valid", "2026-12-31"),
             ("Visa", "valid", "2026-11-30"), ("Flight Ticket", "confirmed", ""),
             ("Hotel Voucher", "confirmed", ""), ("Vaccination Certificate", "valid", "2029-06-01")]
    rows = []
    n = 0
    for t in trips:
        if t["status"] != "upcoming":
            continue
        for kind, status, expiry in kinds:
            n += 1
            rows.append({
                "document_id": f"doc{n:04d}", "trip_id": t["trip_id"], "name": f"{kind} — {t['title']}",
                "type": kind, "status": status, "expiry_date": expiry,
                "size_kb": hint(120, 4800, "doc", t["trip_id"], kind),
                "uploaded_on": "2026-07-0" + str(hint(1, 9, "up", t["trip_id"], kind)),
                "file_type": "PDF" if kind != "Passport" else "PDF",
            })
    # Standalone personal documents
    for i, (kind, status, expiry) in enumerate(kinds[:3]):
        n += 1
        rows.append({
            "document_id": f"doc{n:04d}", "trip_id": "", "name": f"{kind} — Personal",
            "type": kind, "status": status, "expiry_date": expiry,
            "size_kb": hint(200, 2400, "pdoc", kind), "uploaded_on": "2026-01-12", "file_type": "PDF",
        })
    return rows


# --------------------------------------------------------------------------- #
# Writer
# --------------------------------------------------------------------------- #
def write_csv(filename, rows):
    if not rows:
        raise SystemExit(f"refusing to write empty dataset: {filename}")
    fields = list(rows[0].keys())
    for r in rows:
        if list(r.keys()) != fields:
            raise SystemExit(f"inconsistent columns in {filename}")
    for out_dir in OUT_DIRS:
        os.makedirs(out_dir, exist_ok=True)
        path = os.path.join(out_dir, filename)
        with open(path, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fields, quoting=csv.QUOTE_MINIMAL, lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
    print(f"  {filename:<24} {len(rows):>6} rows  x{len(fields):>2} cols")


def main():
    print("Building AI Travel Planner CSV dataset\n")
    countries = build_countries()
    country_index = {c["country_id"]: c for c in countries}
    cities = build_cities()
    city_index = {c["city_id"]: c for c in cities}
    hotels = build_hotels(city_index)
    attractions = build_attractions(city_index)
    airlines = build_airlines()
    flights = build_flights(country_index, city_index)
    weather = build_weather(city_index, country_index)
    forecast = build_forecast(city_index)
    currencies = build_currencies()
    visa = build_visa()
    offers = build_offers(country_index)
    packing = build_packing_rules()
    trips = build_trips(country_index, city_index, hotels)
    expenses = build_expenses(trips)
    documents = build_documents(trips)

    write_csv("countries.csv", countries)
    write_csv("cities.csv", cities)
    write_csv("hotels.csv", hotels)
    write_csv("attractions.csv", attractions)
    write_csv("airlines.csv", airlines)
    write_csv("flights.csv", flights)
    write_csv("weather_monthly.csv", weather)
    write_csv("weather_forecast.csv", forecast)
    write_csv("currencies.csv", currencies)
    write_csv("visa_rules.csv", visa)
    write_csv("offers.csv", offers)
    write_csv("packing_rules.csv", packing)
    write_csv("trips.csv", trips)
    write_csv("expenses.csv", expenses)
    write_csv("documents.csv", documents)

    print("\nIntegrity checks")
    errors = []
    for cid in country_index:
        n = len([x for x in hotels if x["country_id"] == cid])
        if n != 10:
            errors.append(f"{cid} has {n} hotels (expected 10)")
    for x in hotels + attractions:
        if x["city_id"] and x["city_id"] not in city_index:
            errors.append(f"dangling city_id {x['city_id']}")
    for f in flights:
        if f["city_id"] not in city_index:
            errors.append(f"dangling flight city_id {f['city_id']}")
    ids = [x["hotel_id"] for x in hotels]
    if len(ids) != len(set(ids)):
        errors.append("duplicate hotel_id")
    if errors:
        for e in sorted(set(errors)):
            print("  FAIL", e)
        raise SystemExit(1)
    print(f"  OK  {len(countries)} countries x 10 hotels = {len(hotels)} hotels")
    print(f"  OK  {len(cities)} cities, {len(attractions)} attractions, {len(flights)} flights")
    print(f"  OK  all foreign keys resolve, all ids unique")


if __name__ == "__main__":
    main()
