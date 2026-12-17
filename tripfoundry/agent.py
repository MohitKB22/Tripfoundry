"""The travel-planning agent.

Two interchangeable brains share one Toolbox:

* GeminiAgent  — Google Gemini decides which tools to call (function calling),
                 loops until it has what it needs, then writes the answer.
* OfflineAgent — a rule-based planner used when no API key is configured or
                 Gemini is unavailable, so the app always works.

`run_turn` picks the brain, falls back automatically and returns the reply,
the tool trace and the latest plan.
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from datetime import date
from typing import Any, Callable

from . import data, nlu, planner
from .fmt import inr, inr_short
from .tools import TOOLS, Toolbox

# Model names change often, so none is hard-wired: the agent tries GEMINI_MODEL (if set),
# then these current Flash models in order, and finally asks the API which models exist.
DEFAULT_MODEL = ""
MODEL_CANDIDATES = ("gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash")
API_VERSION = "v1beta"
_NOT_CHAT_MODELS = ("image", "tts", "live", "audio", "embedding", "transcribe", "robotics", "computer-use", "omni")
_working_model: dict[str, str] = {}  # requested model -> preferred model (first one that exists)
_missing_models: set[str] = set()    # names that answered 404, skipped on later calls
_BUSY = (429, 503)                   # out of quota / overloaded: another model may still answer
_SLOW = 504                          # missed the REQUEST_TIMEOUT_S deadline (the SDK sends it to Google)
SLOW_COOLDOWN_S = 30 * 60            # a slow model goes to the back of the line for this long
_slow_until: dict[str, float] = {}   # model -> clock time its cooldown ends
MAX_MODEL_TRIES = 8                  # models tried for one call before giving up
MAX_TOOL_ROUNDS = 6
HISTORY_TURNS = 12
# Without these a stalled Gemini call leaves the app on "Planning…" forever. On a timeout
# the turn raises, and run_turn answers with the offline planner instead.
REQUEST_TIMEOUT_S = 45   # one generate_content / models.list call
TURN_BUDGET_S = 100      # no new Gemini round starts after this much of the turn has passed
_clock = time.monotonic  # swapped out in tests


@dataclass
class TurnResult:
    reply: str
    trace: list[dict] = field(default_factory=list)
    plan: dict | None = None
    mode: str = "offline"  # "gemini" | "offline"
    notice: str = ""  # e.g. why Gemini wasn't used
    model: str = ""  # the Gemini model that answered


def plan_context(plan: dict | None) -> dict:
    """The parameters of the plan on screen, used to resolve follow-ups like 'make it cheaper'."""
    if not plan:
        return {}
    return {
        "destination": plan["route"][0] if len(plan["route"]) == 1 else plan["country"],
        "country_id": plan["country_id"], "days": plan["days"], "travellers": plan["travellers"],
        "style": plan["style"], "start_date": plan["start_date"], "origin": plan["origin"],
        "budget_inr": plan["budget_inr"], "interests": plan["interests"],
    }


def system_prompt(defaults: dict, current_plan: dict | None) -> str:
    today = date.today()
    lines = [
        "You are Tripfoundry, an agentic travel planner for travellers flying from India.",
        f"Today is {today.strftime('%A %d %B %Y')}. All money is in Indian Rupees (₹); write large amounts "
        "Indian-style (₹1.5 lakh, ₹9,47,860).",
        "You can plan trips to these 40 countries only: " + ", ".join(c["name"] for c in data.countries()) + ".",
        "",
        "How to work:",
        "- Use the tools for every fact: prices, flights, hotels, weather, visas, attractions. Never invent numbers or names.",
        "- When the user wants a trip, call plan_trip. It renders the full itinerary in a panel beside the chat, "
        "so summarise it (route, total cost, flight, hotels, 2–3 highlights, visa) instead of repeating every day.",
        "- If the user gives a budget, pass budget_inr and style 'auto'. Say clearly whether the plan fits.",
        "- If they haven't chosen a destination, call recommend_destinations, then offer to plan the best fit.",
        "- To revise a plan ('make it cheaper', '5 days instead', 'add Kyoto'), call plan_trip again with the changed arguments.",
        "- Missing details: assume sensible defaults (6 days, the user's default party size and origin) and say what you assumed. "
        "Ask a question only if the request is truly ambiguous.",
        "- Unsupported destination: say so and suggest the closest supported alternative.",
        "- Keep replies short, friendly and scannable: a one-line summary, then a few bullets.",
        "- Mention that prices, ratings and fares are indicative demo data when you give totals for the first time.",
        "",
        "User defaults (use unless they say otherwise): "
        f"origin={data.ORIGINS.get(defaults.get('origin', ''), 'any Indian hub')}, "
        f"travellers={defaults.get('travellers', 2)}, style={defaults.get('style') or 'auto'}.",
    ]
    ctx = plan_context(current_plan)
    if ctx:
        lines.append(
            "Plan currently on screen: "
            f"{ctx['days']} days in {current_plan['country']} ({' → '.join(current_plan['route'])}), "
            f"{ctx['travellers']} travellers, {ctx['style']} style, starting {ctx['start_date']}, "
            f"total {inr(current_plan['cost']['total_inr'])}"
            + (f", budget {inr(ctx['budget_inr'])}" if ctx["budget_inr"] else "") + "."
        )
    return "\n".join(lines)


# --------------------------------------------------------------------------- Gemini


def http_options(api_version: str = API_VERSION) -> Any:
    from google.genai import types

    return types.HttpOptions(api_version=api_version or API_VERSION, timeout=REQUEST_TIMEOUT_S * 1000)  # ms


class GeminiAgent:
    def __init__(self, api_key: str, model: str = DEFAULT_MODEL, client: Any = None,
                 api_version: str = API_VERSION):
        from google import genai  # imported lazily so the offline mode needs no SDK

        self.requested = (model or "").strip()
        self.model = _working_model.get(self.requested, "")
        self.answered_by = ""  # model behind the latest reply (differs from self.model after a failover)
        self._deadline = 0.0   # clock time after which no new model is tried (set per turn by run)
        self.client = client or genai.Client(api_key=api_key, http_options=http_options(api_version))

    def _candidates(self) -> list[str]:
        names = [self.requested, *MODEL_CANDIDATES]
        return [n for i, n in enumerate(names) if n and n not in names[:i]]

    def _discover(self, exclude: list[str]) -> list[str]:
        """Ask the API for chat-capable Flash models, stable ones first."""
        found = []
        for m in self.client.models.list():
            name = (m.name or "").removeprefix("models/")
            actions = m.supported_actions or []
            if ("generateContent" in actions and "flash" in name and name not in exclude
                    and not any(tag in name for tag in _NOT_CHAT_MODELS)):
                found.append(name)
        return sorted(found, key=lambda n: ("preview" in n or "exp" in n, n))

    def _generate(self, contents: list, config: Any):
        """generate_content on the first model that answers.

        404 (unknown or retired name), 429/503 (out of quota or overloaded) and 504 (missed the
        deadline) move on to the next model; any other error is raised and run_turn falls back
        to the offline planner. The first model that exists stays preferred for later calls, so a
        busy spell on the newest model doesn't pin the app to an older one. A model that missed
        the deadline goes to the back of the line for SLOW_COOLDOWN_S, so later turns start with
        one that answers in time.
        """
        from google.genai import errors

        preferred = self.model
        now = _clock()
        cooling = {n for n, until in _slow_until.items() if until > now}
        names = [n for n in dict.fromkeys([preferred, *self._candidates()]) if n and n not in _missing_models]
        pending = [n for n in names if n not in cooling] + [n for n in names if n in cooling]
        tried: list[str] = []
        busy: Exception | None = None
        discovered = False
        try:
            while len(tried) < MAX_MODEL_TRIES:
                if not pending and not discovered:
                    discovered = True
                    pending = [n for n in self._discover(tried) if n not in _missing_models]
                if not pending:
                    break
                if tried and self._deadline and _clock() > self._deadline:
                    raise TimeoutError(f"no answer within {TURN_BUDGET_S} s (tried " + ", ".join(tried) + ")")
                name = pending.pop(0)
                tried.append(name)
                try:
                    response = self.client.models.generate_content(model=name, contents=contents, config=config)
                except errors.APIError as exc:
                    if exc.code == 404:
                        _missing_models.add(name)
                        if name == preferred:
                            preferred = ""
                        continue
                    if exc.code == _SLOW:
                        _slow_until[name] = _clock() + SLOW_COOLDOWN_S
                    elif exc.code not in _BUSY:
                        raise
                    busy = exc  # the model exists but can't answer right now: try another
                    preferred = preferred or name
                    continue
                preferred = preferred or name
                _slow_until.pop(name, None)
                self.answered_by = name
                return response
        finally:
            self.model = preferred
            if preferred:
                _working_model[self.requested] = preferred
            else:
                _working_model.pop(self.requested, None)
        if busy:
            raise busy
        raise RuntimeError("No Gemini model available to this API key (tried " + ", ".join(tried) + ")")

    def run(self, history: list[dict], message: str, toolbox: Toolbox, defaults: dict,
            current_plan: dict | None) -> str:
        from google.genai import types

        declarations = [
            types.FunctionDeclaration(name=name, description=desc, parameters_json_schema=schema)
            for name, (_, desc, schema) in TOOLS.items()
        ]
        config = types.GenerateContentConfig(
            system_instruction=system_prompt(defaults, current_plan),
            tools=[types.Tool(function_declarations=declarations)],
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            temperature=0.4,
        )
        contents: list = []
        for turn in history[-HISTORY_TURNS:]:
            role = "model" if turn["role"] == "assistant" else "user"
            if turn.get("content"):
                contents.append(types.Content(role=role, parts=[types.Part.from_text(text=turn["content"])]))
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=message)]))

        started = _clock()
        self._deadline = started + TURN_BUDGET_S
        for round_no in range(MAX_TOOL_ROUNDS + 1):
            if round_no and _clock() - started > TURN_BUDGET_S:
                raise TimeoutError(f"no answer within {TURN_BUDGET_S} s")
            if round_no == MAX_TOOL_ROUNDS:
                # Out of tool rounds: ask for a final answer from what has been gathered.
                config.tool_config = types.ToolConfig(
                    function_calling_config=types.FunctionCallingConfig(mode="NONE"))
            response = self._generate(contents, config)
            calls = response.function_calls or []
            if not calls:
                text = (response.text or "").strip()
                return text or "I couldn't produce an answer for that — could you rephrase?"
            contents.append(response.candidates[0].content)
            parts = []
            for call in calls:
                result = toolbox.call_for_model(call.name, dict(call.args or {}))
                parts.append(types.Part.from_function_response(name=call.name, response={"result": result}, id=call.id))
            contents.append(types.Content(role="user", parts=parts))
        return "I gathered the details but ran out of steps — please ask again."


# --------------------------------------------------------------------------- Offline


class OfflineAgent:
    """Deterministic agent: understands the message, calls the same tools, writes the reply."""

    def run(self, history: list[dict], message: str, toolbox: Toolbox, defaults: dict,
            current_plan: dict | None) -> str:
        p = nlu.parse(message)
        ctx = plan_context(current_plan)

        unknown = nlu.unknown_place(p.text, include_for=p.intent in ("visa", "weather", "flights", "hotels", "packing")) \
            if not p.has_destination else ""
        if unknown and p.intent in ("plan", "visa", "weather", "flights", "hotels", "packing", "budget", "unknown"):
            return (f"I don't have **{unknown}** in my dataset. I can plan trips to these 40 countries: "
                    + ", ".join(c["name"] for c in data.countries()) + ". Which one sounds good?")

        # Follow-ups about the plan on screen ("make it 5 days", "cheaper", "weather?").
        if not p.has_destination and ctx:
            replan = p.has_changes or (p.intent == "plan" and re.search(r"\b(it|that|this|same|again|yes)\b", p.text))
            if p.intent in ("unknown", "plan", "budget") and replan:
                return self._plan(p, toolbox, defaults, base=ctx)
            if p.intent in ("weather", "visa", "packing", "flights", "hotels", "budget"):
                p.country_id = ctx["country_id"]
                p.month = p.month or current_plan["month"]
                p.days = p.days or ctx["days"]
                p.travellers = p.travellers or ctx["travellers"]
                p.budget_inr = p.budget_inr or ctx["budget_inr"]

        handler = {
            "greeting": self._help, "help": self._help, "recommend": self._recommend,
            "compare": self._compare, "packing": self._packing, "visa": self._visa,
            "currency": self._currency, "weather": self._weather, "flights": self._flights,
            "hotels": self._hotels, "budget": self._budget, "plan": self._plan,
        }.get(p.intent)
        if p.intent in ("visa", "weather", "flights", "hotels", "packing", "budget", "plan") and not p.has_destination:
            return ("Which destination do you have in mind? I cover 40 countries — for example Japan, Bali, "
                    "Dubai, Switzerland or Vietnam. Or tell me a month, budget and interests and I'll suggest some.")
        if handler is None:
            return self._help(p, toolbox, defaults)
        if handler is self._plan:
            return handler(p, toolbox, defaults, base=ctx if ctx and ctx.get("country_id") == p.country_id else None)
        return handler(p, toolbox, defaults)

    # -- intents ----------------------------------------------------------------

    def _help(self, p, toolbox, defaults) -> str:
        s = data.summary()
        return (
            "Hi! I'm **Tripfoundry**, your travel-planning agent. I can:\n\n"
            "- **Plan a whole trip** — route, day-by-day itinerary, hotels, flight and costs (*\"7 days in Japan for 2\"*)\n"
            "- **Suggest destinations** for a month, budget and interests (*\"beach trip in December under ₹1 lakh\"*)\n"
            "- **Compare** places, check **visas**, **weather**, **flights**, **hotels**, **packing lists** and **currency**\n\n"
            f"I work from a dataset of {s['countries']} countries, {s['cities']} cities, {s['hotels']} hotels "
            f"and {s['flights']:,} fares from 6 Indian cities. Where shall we go?"
        )

    def _plan(self, p, toolbox, defaults, base: dict | None = None) -> str:
        base = base or {}
        style = p.style or base.get("style") or defaults.get("style") or "auto"
        at_limit = ""
        if p.style_shift and base.get("style"):
            order = list(data.STYLES)
            style = order[max(0, min(2, order.index(base["style"]) + p.style_shift))]
            if style == base["style"]:
                at_limit = ("This is already the cheapest style — to spend less, cut a day or two, "
                            "travel with fewer people or pick a cheaper destination."
                            if p.style_shift < 0 else "This is already the most luxurious style.")
                if not (p.days or p.travellers or p.budget_inr or p.month or p.origin or p.interests):
                    return at_limit
        budget = p.budget_inr or base.get("budget_inr", 0)
        if p.budget_inr and not p.style:
            style = "auto"
        start = nlu.start_date_for_month(p.month) if p.month else base.get("start_date", "")
        if start and start < date.today().isoformat():
            start = ""
        args = {
            "destination": data.city(p.city_id)["name"] if p.city_id else (
                data.country(p.country_id)["name"] if p.country_id else base.get("destination", "")),
            "days": p.days or base.get("days") or 6,
            "travellers": p.travellers or base.get("travellers") or defaults.get("travellers") or 2,
            "style": style,
            "interests": p.interests or base.get("interests") or [],
            "start_date": start,
            "origin": data.ORIGINS.get(p.origin or base.get("origin") or defaults.get("origin", ""), ""),
            "budget_inr": budget,
        }
        plan = toolbox.call("plan_trip", args)
        if "error" in plan:
            return plan["error"]
        if not base:  # first plan for a destination: also look at the weather
            toolbox.call("get_weather", {"destination": args["destination"], "month": plan["month"]})
        return self._describe_plan(plan, revised=bool(base), assumed=not (p.days or base.get("days")))

    def _describe_plan(self, plan: dict, revised: bool = False, assumed: bool = False) -> str:
        cost = plan["cost"]
        flight = plan["flight"]
        head = "Updated your plan" if revised else "Here's your plan"
        lines = [
            f"{head}: **{plan['days']} days in {plan['country']} {plan['flag']}** "
            f"({' → '.join(plan['route'])}) for {plan['travellers']} "
            f"{'traveller' if plan['travellers'] == 1 else 'travellers'}, {plan['style']} style — "
            f"**{inr(cost['total_inr'])}** total ({inr(cost['per_person_inr'])} per person).",
            "",
        ]
        if plan["budget_inr"]:
            gap = plan["budget_inr"] - cost["total_inr"]
            lines.append(f"- 💰 Budget {inr(plan['budget_inr'])}: " + (
                f"fits with {inr(gap)} to spare." if gap >= 0 else
                f"**{inr(-gap)} over** even at {plan['style']} style — try fewer days or another month."))
        if flight:
            lines.append(f"- ✈️ {flight['airline']} {flight['flight_number']} from {flight['origin_city']}, "
                         f"{inr(plan['flight_fare_inr'])} per person"
                         + (" (business)" if plan["style"] == "Luxury" else "")
                         + f", {'non-stop' if flight['stops'] == 0 else str(flight['stops']) + ' stop'}")
        hotels = [f"{s['hotel']['name']} ({s['city']}, {s['nights']}n)" for s in plan["stays"] if s["hotel"]]
        if hotels:
            lines.append("- 🏨 " + "; ".join(hotels))
        if plan["highlights"]:
            lines.append("- ⭐ Highlights: " + ", ".join(plan["highlights"][:3]))
        season = "in season" if plan["in_season"] else "outside the best months (" + ", ".join(
            data.MONTHS[m - 1][:3] for m in plan["best_months"]) + ")"
        lines.append(f"- 📅 {plan['start_date']} → {plan['end_date']}, {season}")
        if plan["visa"]:
            lines.append(f"- 🛂 Visa: {plan['visa']['visa_type']}"
                         + (f", ₹{plan['visa']['fee_inr']:,} per person" if plan["visa"]["fee_inr"] else ""))
        lines.append("")
        if assumed:
            lines.append("_I assumed 6 days — tell me the length you want._ ")
        lines.append("The full itinerary is in the plan panel. Ask me to make it cheaper, longer, or change cities.")
        return "\n".join(lines)

    def _recommend(self, p, toolbox, defaults) -> str:
        res = toolbox.call("recommend_destinations", {
            "interests": p.interests, "month": p.month, "days": p.days or 6,
            "travellers": p.travellers or defaults.get("travellers") or 2, "budget_inr": p.budget_inr,
            "origin": data.ORIGINS.get(p.origin or defaults.get("origin", ""), ""), "limit": 5,
        })
        brief = []
        if p.month:
            brief.append(data.MONTHS[p.month - 1])
        if p.interests:
            brief.append(", ".join(p.interests))
        if p.budget_inr:
            brief.append(f"under {inr_short(p.budget_inr)}")
        lines = [f"Top destinations{' for ' + ' · '.join(brief) if brief else ''} "
                 f"({res['brief']['days']} days, {res['brief']['travellers']} travellers):", "",
                 "| | Destination | Est. total | Why | Visa |", "|---|---|---|---|---|"]
        for i, d in enumerate(res["destinations"], 1):
            cost = f"{inr_short(d['estimate_total_inr'])} ({d['estimate_style'].lower()})"
            if d["fits_budget"] is False:
                cost += " ⚠️ over"
            lines.append(f"| {i} | {d['flag']} **{d['country']}** | {cost} | "
                         f"{'; '.join(d['reasons'])} | {d['visa']} |")
        top = res["destinations"][0]["country"]
        lines += ["", f"Want me to plan **{top}**? Just say *\"plan {top.lower()}\"*."]
        return "\n".join(lines)

    def _compare(self, p, toolbox, defaults) -> str:
        days = p.days or 6
        travellers = p.travellers or defaults.get("travellers") or 2
        rows = []
        for country_id in p.countries[:3]:
            name = data.country(country_id)["name"]
            info = toolbox.call("destination_info", {"destination": name})
            cost = toolbox.call("compare_budget_styles", {"destination": name, "days": days, "travellers": travellers})
            std = next(o for o in cost["options"] if o["style"] == "Standard")
            rows.append((info, std))
        lines = [f"**{' vs '.join(r[0]['country'] for r in rows)}** — {days} days, {travellers} travellers, standard style:", "",
                 "| | " + " | ".join(f"{r[0]['flag']} {r[0]['country']}" for r in rows) + " |",
                 "|---|" + "---|" * len(rows)]
        lines.append("| Est. total | " + " | ".join(inr_short(r[1]["total_inr"]) for r in rows) + " |")
        lines.append("| Daily spend pp | " + " | ".join(inr(r[0]["daily_budget_per_person_inr"]["Standard"]) for r in rows) + " |")
        lines.append("| Best months | " + " | ".join(", ".join(m[:3] for m in r[0]["best_months"]) for r in rows) + " |")
        lines.append("| Visa | " + " | ".join(r[0]["visa_for_indian_passport"]["type"] for r in rows) + " |")
        lines.append("| Safety /10 | " + " | ".join(str(r[0]["safety_index_out_of_10"]) for r in rows) + " |")
        lines.append("| Known for | " + " | ".join(", ".join(r[0]["tags"][:4]) for r in rows) + " |")
        cheaper = min(rows, key=lambda r: r[1]["total_inr"])[0]["country"]
        lines += ["", f"{cheaper} is the cheaper trip. Say *\"plan {cheaper.lower()}\"* to build it."]
        return "\n".join(lines)

    def _visa(self, p, toolbox, defaults) -> str:
        info = toolbox.call("destination_info", {"destination": data.country(p.country_id)["name"]})
        v = info["visa_for_indian_passport"]
        return (f"**{info['country']} {info['flag']} — visa for Indian passport holders: {v['type']}**\n\n"
                f"- Apply via: {v['apply_via']}\n- Processing: {v['processing_days']} days\n"
                f"- Fee: {inr(v['fee_inr'])}\n- Max stay: {v['max_stay_days'] or 'n/a'} days\n"
                f"- Passport valid for {v['passport_validity_months']}+ months"
                + ("; onward ticket required" if v["onward_ticket_required"] else "") + "\n"
                f"- {v['notes']}\n\n_Always confirm with the official embassy or consulate before booking._")

    def _weather(self, p, toolbox, defaults) -> str:
        args = {"destination": data.city(p.city_id)["name"] if p.city_id else data.country(p.country_id)["name"],
                "month": p.month}
        w = toolbox.call("get_weather", args)
        lines = [f"**Weather in {w['city']}, {w['country']}** — best months: {', '.join(w['best_months'])}.", ""]
        if "requested_month" in w:
            r = w["requested_month"]
            lines.append(f"In **{r['month']}**: {r['condition'].lower()}, {r['low_c']}–{r['high_c']}°C, "
                         f"{r['rain_mm']} mm rain, {r['crowds'].lower()} crowds — "
                         + ("a great time to go." if r["is_best_month"] else "not peak season.") + "")
            lines.append("")
        lines += ["| Month | °C | Rain | Conditions |", "|---|---|---|---|"]
        for m in w["climate_by_month"]:
            star = " ⭐" if m["month"] in [b[:3] for b in w["best_months"]] else ""
            lines.append(f"| {m['month']}{star} | {m['low_c']}–{m['high_c']} | {m['rain_mm']} mm | {m['condition']} |")
        return "\n".join(lines)

    def _flights(self, p, toolbox, defaults) -> str:
        origin = data.ORIGINS.get(p.origin or defaults.get("origin", ""), "")
        res = toolbox.call("search_flights", {
            "destination": data.city(p.city_id)["name"] if p.city_id else data.country(p.country_id)["name"],
            "origin": origin, "sort": "duration" if "fast" in p.text else "price", "limit": 5})
        if not res["flights"]:
            return f"I couldn't find flights to {res['destination']} in the dataset."
        lines = [f"**Flights to {res['destination']}** from {origin or 'Indian hubs'} (return, per person):", "",
                 "| Airline | Route | Time | Stops | Economy | Business |", "|---|---|---|---|---|---|"]
        for f in res["flights"]:
            lines.append(f"| {f['airline']} {f['flight']} | {f['route']} | {f['duration']} | {f['stops']} | "
                         f"{inr(f['economy_inr'])} | {inr(f['business_inr'])} |")
        return "\n".join(lines)

    def _hotels(self, p, toolbox, defaults) -> str:
        res = toolbox.call("search_hotels", {
            "destination": data.country(p.country_id)["name"],
            "city": data.city(p.city_id)["name"] if p.city_id else "",
            "style": p.style, "max_price_per_night_inr": 0,
            "sort": "price" if p.style == "Budget" else "rating", "limit": 6})
        if not res["hotels"]:
            return f"No hotels matched in {res['city']}, {res['destination']}."
        lines = [f"**Hotels in {res['city']}, {res['destination']}**" + (f" ({res['style']})" if res["style"] != "any" else "") + ":", "",
                 "| Hotel | City | ★ | Rating | Per night | Free cancel |", "|---|---|---|---|---|---|"]
        for h in res["hotels"]:
            lines.append(f"| {h['name']} | {h['city']} | {h['stars']} | {h['rating']} | {inr(h['price_per_night_inr'])} | "
                         f"{'✓' if h['free_cancellation'] else '—'} |")
        return "\n".join(lines)

    def _budget(self, p, toolbox, defaults) -> str:
        days = p.days or 6
        travellers = p.travellers or defaults.get("travellers") or 2
        res = toolbox.call("compare_budget_styles", {
            "destination": data.country(p.country_id)["name"], "days": days, "travellers": travellers,
            "budget_inr": p.budget_inr, "origin": data.ORIGINS.get(p.origin or defaults.get("origin", ""), "")})
        lines = [f"**{res['destination']}: {days} days for {travellers}** — estimated cost by style:", "",
                 "| Style | Total | Per person | Fits budget |", "|---|---|---|---|"]
        for o in res["options"]:
            fit = "—" if not res["budget_inr"] else ("✓" if o["fits_budget"] else "✗")
            lines.append(f"| {o['style']} | {inr(o['total_inr'])} | {inr(o['per_person_inr'])} | {fit} |")
        lines.append("")
        if res["budget_inr"]:
            lines.append(f"With {inr(res['budget_inr'])}, " + (
                f"**{res['recommended_style']}** is the most comfortable style that fits." if res["recommended_style"]
                else "none of the styles fit."))
        lines += [f"- {t}" for t in res["tips"]]
        lines.append(f"\nSay *\"plan it\"* or *\"plan {res['destination'].lower()} for {days} days\"* to build the itinerary.")
        return "\n".join(lines)

    def _packing(self, p, toolbox, defaults) -> str:
        res = toolbox.call("packing_list", {
            "destination": data.city(p.city_id)["name"] if p.city_id else data.country(p.country_id)["name"],
            "month": p.month, "days": p.days or 6, "interests": p.interests})
        lines = [f"**Packing list for {res['destination']} in {res['month']}**"
                 + (f" ({res['weather']})" if res["weather"] else "") + f" — clothes for a {res['clothing_days']}-day rotation:", ""]
        for g in res["groups"]:
            lines.append(f"**{g['category']}:** " + ", ".join(i["item"] + (" ⚑" if i["essential"] else "") for i in g["items"]))
        lines.append("\n⚑ = essential")
        return "\n".join(lines)

    def _currency(self, p, toolbox, defaults) -> str:
        if not p.amount:
            return "Tell me an amount and currencies, e.g. *\"how much is ₹50,000 in Thailand?\"* or *\"convert 100 USD to INR\"*."
        target = p.target_currency or (data.country(p.country_id)["currency_code"] if p.country_id else "USD")
        res = toolbox.call("convert_currency", {"amount": p.amount, "from_currency": p.amount_currency, "to_currency": target})
        if "error" in res:
            return res["error"]
        return (f"**{res['amount']:,.0f} {res['from']} ≈ {res['result']:,.2f} {res['to']}** ({res['rate']}).\n\n"
                f"_{res['note']}_")


# --------------------------------------------------------------------------- entry point


def run_turn(message: str, history: list[dict], *, api_key: str = "", model: str = DEFAULT_MODEL,
             defaults: dict | None = None, current_plan: dict | None = None,
             on_step: Callable[[dict], None] | None = None, gemini_client: Any = None) -> TurnResult:
    """Answer one user message. Uses Gemini when a key is set, else (or on failure) the offline agent."""
    defaults = defaults or {}
    toolbox = Toolbox(defaults=defaults, on_call=on_step)
    if api_key or gemini_client:
        try:
            agent = GeminiAgent(api_key, model, client=gemini_client)
            reply = agent.run(history, message, toolbox, defaults, current_plan)
            return TurnResult(reply, toolbox.trace, toolbox.plan, mode="gemini", model=agent.answered_by)
        except Exception as exc:  # network, quota, bad key, model name...
            notice = f"Gemini was unavailable ({type(exc).__name__}: {str(exc)[:160]}), so the offline planner answered."
            toolbox = Toolbox(defaults=defaults, on_call=on_step)
            reply = OfflineAgent().run(history, message, toolbox, defaults, current_plan)
            return TurnResult(reply, toolbox.trace, toolbox.plan, mode="offline", notice=notice)
    reply = OfflineAgent().run(history, message, toolbox, defaults, current_plan)
    return TurnResult(reply, toolbox.trace, toolbox.plan, mode="offline")
