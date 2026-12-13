"""Plain-text export of a plan (Markdown), for the download button."""

from __future__ import annotations

from datetime import date

from . import data
from .fmt import duration, inr


def plan_markdown(plan: dict) -> str:
    cost = plan["cost"]
    lines = [
        f"# {plan['days']} days in {plan['country']} {plan['flag']}",
        "",
        f"**Route:** {' → '.join(plan['route'])}  ",
        f"**Dates:** {plan['start_date']} to {plan['end_date']}  ",
        f"**Travellers:** {plan['travellers']} · **Style:** {plan['style']}  ",
        f"**Total:** {inr(cost['total_inr'])} ({inr(cost['per_person_inr'])} per person)",
    ]
    if plan["budget_inr"]:
        lines.append(f"**Budget:** {inr(plan['budget_inr'])} — "
                     + ("within budget" if plan["within_budget"] else "over budget"))
    flight = plan["flight"]
    if flight:
        lines += ["", "## Flight", f"{flight['airline']} {flight['flight_number']}: {flight['origin_city']} → "
                  f"{flight['destination_city']}, departs {flight['departure_time']}, {duration(flight['duration_minutes'])}, "
                  f"{flight['stops']} stop(s). {inr(plan['flight_fare_inr'])} per person."]
    lines += ["", "## Stays"]
    for s in plan["stays"]:
        if s["hotel"]:
            h = s["hotel"]
            lines.append(f"- {s['city']} ({s['nights']} nights): {h['name']}, {h['stars']}★, {inr(h['price_per_night_inr'])}/night")
        elif s["nights"]:
            lines.append(f"- {s['city']} ({s['nights']} nights): choose a {plan['style'].lower()} stay, budgeted {inr(s['nightly_inr'])}/night")
    lines += ["", "## Day by day"]
    for d in plan["itinerary"]:
        day = date.fromisoformat(d["date"]).strftime("%a %d %b")
        weather = f" — {d['weather']['condition']}, {d['weather']['low_c']}–{d['weather']['high_c']}°C" if d["weather"] else ""
        lines += ["", f"### Day {d['day']} · {d['city']} · {day}{weather}"]
        for s in d["slots"]:
            extra = f" ({inr(s['cost_inr'])})" if s["cost_inr"] else ""
            lines.append(f"- **{s['time']}:** {s['title']}{extra} — {s['detail']}")
    lines += ["", "## Cost breakdown"] + [f"- {b['category']}: {inr(b['amount_inr'])}" for b in cost["breakdown"]]
    if plan["visa"]:
        v = plan["visa"]
        lines += ["", "## Visa (Indian passport)", f"{v['visa_type']} via {v['apply_via']}; fee {inr(v['fee_inr'])}; "
                  f"processing {v['processing_days']} days. {v['notes']}"]
    lines += ["", "---", "_Planned with Tripfoundry. Prices, fares and ratings are indicative demo data — "
              "confirm before booking. Best months: " + ", ".join(data.MONTHS[m - 1] for m in plan["best_months"]) + "._"]
    return "\n".join(lines) + "\n"
