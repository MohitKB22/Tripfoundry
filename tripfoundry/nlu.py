"""Rule-based understanding for the offline agent (used when no Gemini key is set).

Pulls an intent plus entities — destination, duration, party size, budget
("₹1.5 lakh", "80k", "under 50,000"), month, interests, style, origin and
currency amounts — out of a single message.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, timedelta

from . import data, vocab

INTENT_RULES = [
    ("greeting", r"^\s*(hi|hey|hello|yo|namaste|good (morning|afternoon|evening))\b[\s!.]*$"),
    ("help", r"(^\s*help\s*[?!.]*$|what can you do|how do you work|who are you)"),
    ("compare", r"\b(vs\.?|versus|compare|or better|which is better)\b"),
    ("packing", r"\b(pack|packing|what should i (bring|carry|take)|luggage)\b"),
    ("currency", r"\b(currency|exchange rate|forex|convert|how much is [₹$€£\d])"),
    ("visa", r"\b(visa|entry requirements?|immigration|e-?visa)\b"),
    ("weather", r"\b(weather|temperature|climate|rain|best time|when to (visit|go)|best months?|season)\b"),
    ("recommend", r"\b(where should i|where can i|where to go|recommend|suggest|ideas for|somewhere|destinations?)\b"),
    ("plan", r"\b(plan|itinerary|organi[sz]e)\b"),
    ("flights", r"\b(flights?|fly|airfares?|airlines?|air tickets?)\b"),
    ("hotels", r"\b(hotels?|stays?|accommodation|resorts?|hostels?|where to stay)\b"),
    ("budget", r"\b(budget|cost|how much|expensive|afford|price)\b"),
    ("plan", r"\b(trip|holiday|vacation|days? in|nights? in|visit|go to|travel to)\b"),
]

INTEREST_KEYWORDS = {
    "beach": ["beach", "sea", "coast", "island", "sun"],
    "mountains": ["mountain", "alps", "himalaya", "hill"],
    "snow": ["snow", "ski", "skiing"],
    "heritage": ["heritage", "history", "historic", "ruins", "monument"],
    "culture": ["culture", "museum", "art"],
    "temples": ["temple"],
    "food": ["food", "cuisine", "eat", "street food", "foodie"],
    "nightlife": ["nightlife", "party", "club", "bars"],
    "adventure": ["adventure", "rafting", "bungee", "paraglid"],
    "trekking": ["trek", "hike", "hiking"],
    "diving": ["dive", "diving", "snorkel"],
    "wildlife": ["wildlife", "safari", "animal", "jungle"],
    "romance": ["honeymoon", "romantic", "anniversary"],
    "family": ["family", "kids", "children"],
    "wellness": ["wellness", "spa", "yoga", "retreat"],
    "shopping": ["shopping", "market", "souk", "bazaar"],
    "nature": ["nature", "waterfall", "lake", "national park", "scenic", "aurora", "northern lights"],
    "spiritual": ["spiritual", "pilgrimage", "monastery", "ashram"],
}

STYLE_KEYWORDS = {
    "Budget": ["budget", "cheap", "backpack", "shoestring", "affordable", "hostel", "low cost"],
    "Luxury": ["luxury", "luxurious", "premium", "five star", "5 star", "5-star", "splurge", "business class"],
    "Standard": ["standard", "mid-range", "midrange", "comfortable"],
}

MONTH_WORDS = {name.lower(): i + 1 for i, name in enumerate(data.MONTHS)}
MONTH_WORDS.update({name[:3].lower(): i + 1 for i, name in enumerate(data.MONTHS) if name[:3].lower() != "may"})
MONTH_WORDS["sept"] = 9

WORD_NUMBERS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
                "nine": 9, "ten": 10, "twelve": 12, "fourteen": 14, "a": 1, "a couple of": 2, "couple of": 2}

CURRENCY_SYMBOLS = {"₹": "INR", "rs": "INR", "inr": "INR", "rupees": "INR", "$": "USD", "usd": "USD",
                    "dollars": "USD", "€": "EUR", "eur": "EUR", "euros": "EUR", "£": "GBP", "gbp": "GBP",
                    "pounds": "GBP", "yen": "JPY", "baht": "THB", "dirhams": "AED"}


@dataclass
class Parsed:
    intent: str = "unknown"
    text: str = ""
    country_id: str = ""
    city_id: str = ""
    countries: list[str] = field(default_factory=list)
    days: int = 0
    travellers: int = 0
    budget_inr: int = 0
    month: int = 0
    interests: list[str] = field(default_factory=list)
    style: str = ""
    style_shift: int = 0  # -1 "cheaper", +1 "more luxurious"
    origin: str = ""
    amount: float = 0.0
    amount_currency: str = ""
    target_currency: str = ""

    @property
    def has_destination(self) -> bool:
        return bool(self.country_id)

    @property
    def has_changes(self) -> bool:
        return bool(self.days or self.travellers or self.budget_inr or self.month or self.style
                    or self.style_shift or self.interests or self.origin)


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").lower().replace("’", "'")).strip()


def _origin(text: str) -> tuple[str, str]:
    """Find 'from <city>' and remove it so it isn't mistaken for the destination."""
    m = re.search(r"\b(?:from|flying from|leaving from|departing)\s+([a-z ]{3,20}?)(?=$|[,.!?]| to | in | for | on | with | under | and )", text)
    if m:
        code = vocab.resolve_origin(m.group(1))
        if code:
            return code, text[: m.start()] + " " + text[m.end():]
    return "", text


def _days(text: str) -> int:
    m = re.search(r"(\d{1,2})\s*-?\s*(day|night|week)s?\b", text)
    if m:
        n = int(m.group(1))
        return n * 7 if m.group(2) == "week" else n + (1 if m.group(2) == "night" else 0)
    m = re.search(r"\b(" + "|".join(sorted(WORD_NUMBERS, key=len, reverse=True)) + r")\s+(day|night|week)s?\b", text)
    if m:
        n = WORD_NUMBERS[m.group(1)]
        return n * 7 if m.group(2) == "week" else n + (1 if m.group(2) == "night" else 0)
    if "fortnight" in text:
        return 14
    if re.search(r"\bweek\b", text):  # "a week", "a luxury week"
        return 7
    if "long weekend" in text:
        return 4
    if "weekend" in text:
        return 3
    return 0


def _travellers(text: str) -> int:
    m = re.search(r"\b(\d{1,2})\s*(people|persons?|travell?ers?|adults?|pax|of us|friends|guests)\b", text)
    if m:
        return max(1, min(12, int(m.group(1))))
    m = re.search(r"\bfor (\d{1,2})\b(?!\s*(day|night|week|k\b|lakh|thousand|%))", text)
    if m:
        return max(1, min(12, int(m.group(1))))
    m = re.search(r"\bfamily of (\d{1,2})\b", text)
    if m:
        return int(m.group(1))
    if re.search(r"\b(solo|alone|by myself|just me)\b", text):
        return 1
    if re.search(r"\b(couple|honeymoon|my (wife|husband|partner|girlfriend|boyfriend)|two of us)\b", text):
        return 2
    if re.search(r"\bfamily\b", text):
        return 4
    return 0


def _money(raw: str, unit: str) -> int:
    base = float(raw.replace(",", ""))
    unit = (unit or "").lower()
    if unit in ("k", "thousand"):
        base *= 1_000
    elif unit in ("l", "lakh", "lakhs", "lac", "lacs"):
        base *= 100_000
    elif unit in ("cr", "crore", "crores"):
        base *= 10_000_000
    return int(round(base))


def _budget(text: str) -> int:
    unit = r"(lakhs?|lacs?|l|crores?|cr|k|thousand)?"
    patterns = [
        rf"(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*{unit}\b",
        r"([\d,]+(?:\.\d+)?)\s*(lakhs?|lacs?|crores?|cr|k|thousand)\b",
        rf"\b(?:under|below|within|max|upto|up to|around|about|budget of|budget)\s*([\d,]+(?:\.\d+)?)\s*{unit}\b",
    ]
    for pattern in patterns:
        m = re.search(pattern, text)
        if m:
            value = _money(m.group(1), m.group(2))
            if value >= 1000:  # ignore things like "budget 2" that are not money
                return value
    return 0


def _month(text: str) -> int:
    for word, month in sorted(MONTH_WORDS.items(), key=lambda kv: -len(kv[0])):
        if re.search(rf"(^|[^a-z]){word}([^a-z]|$)", text):
            if word == "mar" and "mar " in text and "march" not in text:
                continue
            return month
    if "next month" in text:
        return date.today().month % 12 + 1
    for word, month in (("summer", 5), ("winter", 12), ("monsoon", 7), ("spring", 3), ("autumn", 10)):
        if word in text:
            return month
    return 0


def _interests(text: str) -> list[str]:
    return [tag for tag, words in INTEREST_KEYWORDS.items() if any(w in text for w in words)]


def _style(text: str) -> tuple[str, int]:
    # "a budget of 2 lakh" / "within my budget" name an amount, not the Budget style.
    text = re.sub(r"\b(my |a |the |total |our )?budget (of|is|around|about|:)?\s*(₹|rs\.?|inr)?\s*[\d]", " ", text)
    text = re.sub(r"\b(within|under|over|in) (my |our |the )?budget\b", " ", text)
    if re.search(r"\b(cheaper|less expensive|lower (the )?(cost|budget)|save money|downgrade)\b", text):
        return "", -1
    if re.search(r"\b(more luxurious|upgrade|fancier|nicer hotels?|more comfortable)\b", text):
        return "", 1
    for style, words in STYLE_KEYWORDS.items():
        if any(re.search(rf"\b{re.escape(w)}\b", text) for w in words):
            return style, 0
    return "", 0


def _currency(text: str) -> tuple[float, str, str]:
    """'how much is ₹50,000 in thailand' -> (50000, 'INR', 'THB')."""
    m = re.search(r"(₹|\$|€|£|rs\.?|inr|usd|eur|gbp)?\s*([\d,]+(?:\.\d+)?)\s*(k|lakhs?|l\b)?\s*(rupees|dollars|euros|pounds|yen|baht|dirhams|[a-z]{3}\b)?", text)
    if not m or not m.group(2):
        return 0.0, "", ""
    amount = float(_money(m.group(2), m.group(3) or ""))
    symbol = (m.group(1) or m.group(4) or "").strip(". ").lower()
    source = CURRENCY_SYMBOLS.get(symbol, symbol.upper() if data.currency(symbol) else "")
    target = ""
    t = re.search(r"\b(?:to|into|in)\s+([a-z ]+?)(?:\?|$|\.|,)", text[m.end():] + " ")
    if t:
        word = t.group(1).strip()
        if data.currency(word):
            target = word.upper()
        elif word in CURRENCY_SYMBOLS:
            target = CURRENCY_SYMBOLS[word]
        else:
            country_id, _ = vocab.resolve(word)
            if country_id:
                target = data.country(country_id)["currency_code"]
    return amount, source or "INR", target


def unknown_place(text: str, include_for: bool = False) -> str:
    """Place-like words after 'to/in/visit' (and 'for' if asked) that matched nothing: 'trip to atlantis' -> 'Atlantis'."""
    lead = r"to|in|visit|visiting" + (r"|for" if include_for else "")
    m = re.search(rf"\b(?:{lead})\s+(?:the\s+)?([a-z][a-z' -]{{2,30}}?)(?=$|[,.!?]| for | in | from | with | under | on | next | this )", text)
    if not m:
        return ""
    words = m.group(1).strip()
    ignore = {"it", "go", "plan", "travel", "trip", "visit", "budget", "my", "our", "a", "an", "me", "us", "two",
              "three", "four", "family", "couple", "honeymoon", "friends", "beach", "beaches", "cheap", "summer",
              "winter", "spring", "autumn", "monsoon", "kids", "solo", "adventure", "food", "next", "this"}
    if words in ignore or words.split()[0] in ignore or _days(words) or _month(words) or _interests(words):
        return ""
    return words.title()


def start_date_for_month(month: int, today: date | None = None) -> str:
    """First sensible start date in the requested month (next occurrence)."""
    today = today or date.today()
    if month == today.month:
        return (today + timedelta(days=7)).isoformat()
    year = today.year if month > today.month else today.year + 1
    return date(year, month, 10).isoformat()


def parse(message: str) -> Parsed:
    text = _norm(message)
    origin, text_wo_origin = _origin(text)
    places = vocab.find_places(text_wo_origin)
    country_id, city_id = vocab.resolve(text_wo_origin)
    ordered = [cid for cid, _ in places["order"]] or places["countries"]
    style, shift = _style(text)

    p = Parsed(
        text=text,
        country_id=country_id,
        city_id=city_id,
        countries=ordered,
        days=_days(text),
        travellers=_travellers(text),
        budget_inr=_budget(text),
        month=_month(text),
        interests=_interests(text),
        style=style,
        style_shift=shift,
        origin=origin,
    )
    matches = [intent for intent, pattern in INTENT_RULES if re.search(pattern, text)]
    # "Recommend hotels in Paris" / "suggest an itinerary for Japan": with a place named,
    # the more specific intent wins over generic recommendation.
    if matches and matches[0] == "recommend" and p.has_destination:
        matches = [m for m in matches if m != "recommend"] or ["plan"]
    if matches:
        p.intent = matches[0]
    else:
        if p.has_destination:
            p.intent = "plan"
        elif p.month or p.interests or p.budget_inr:
            p.intent = "recommend"

    # "where should I go in December" mentions no place: recommend, even if "go to" matched plan.
    if p.intent == "plan" and not p.has_destination and (p.month or p.interests or p.budget_inr):
        p.intent = "recommend"
    # Budget words with a destination and a duration mean "plan it within this budget".
    if p.intent == "budget" and p.has_destination and p.days and re.search(r"\b(plan|trip|itinerary)\b", text):
        p.intent = "plan"
    if p.intent == "currency":
        p.amount, p.amount_currency, p.target_currency = _currency(text)
    if p.intent == "compare" and len(ordered) < 2:
        p.intent = "plan" if p.has_destination else "recommend"
    return p
