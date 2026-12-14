"""Tripfoundry — agentic AI travel planner (Streamlit app).

Chat with the agent on the left; the trip plan it builds updates on the right.
With a GEMINI_API_KEY secret the agent is Google Gemini using tool calling;
without one, a built-in offline planner answers using the same tools.

Run locally:  streamlit run streamlit_app.py
"""

from __future__ import annotations

import os
from datetime import date

import altair as alt
import pandas as pd
import streamlit as st

from tripfoundry import data, planner
from tripfoundry.agent import DEFAULT_MODEL, run_turn
from tripfoundry.export import plan_markdown
from tripfoundry.fmt import duration, inr, inr_short

st.set_page_config(
    page_title="Tripfoundry · Agentic AI Travel Planner",
    page_icon="✈️",
    layout="wide",
    initial_sidebar_state="auto",
)

st.html(
    """
    <style>
      [data-testid="stMainBlockContainer"] { padding-top: 3rem; padding-bottom: 1rem; }
      @media (max-width: 640px) { [data-testid="stMainBlockContainer"] { padding-top: 4.2rem; } }
      .tf-title { font-size: 2rem !important; font-weight: 750 !important; letter-spacing: -0.02em;
                  line-height: 1.2 !important; margin: 0 !important; }
      .tf-sub { color: #64748b; margin: 0.2rem 0 0.9rem !important; }
      .tf-pill { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 0.78rem;
                 font-weight: 600; margin-left: 8px; vertical-align: middle; }
      .tf-pill.ai { background: #dbeafe; color: #1d4ed8; }
      .tf-pill.off { background: #f1f5f9; color: #475569; }
      .tf-day { font-weight: 650; margin: 0.2rem 0 0.1rem; }
      .tf-muted { color: #64748b; font-size: 0.86rem; }

      /* Responsive: the layout reacts to its own width (sidebar included), not the window's. */
      .st-key-tf_layout, .st-key-tf_metrics { container-type: inline-size; }
      @container (max-width: 760px) {
        .st-key-tf_layout > [data-testid="stLayoutWrapper"] > [data-testid="stHorizontalBlock"] {
          flex-direction: column; gap: 1.5rem;
        }
        .st-key-tf_layout > [data-testid="stLayoutWrapper"] > [data-testid="stHorizontalBlock"] > [data-testid="stColumn"] {
          width: 100% !important; min-width: 100% !important; flex: 1 1 auto !important;
        }
      }
      @container (max-width: 520px) {
        .st-key-tf_metrics > [data-testid="stLayoutWrapper"] > [data-testid="stHorizontalBlock"] {
          flex-wrap: wrap; row-gap: 0.5rem;
        }
        .st-key-tf_metrics > [data-testid="stLayoutWrapper"] > [data-testid="stHorizontalBlock"] > [data-testid="stColumn"] {
          min-width: calc(50% - 1rem) !important; flex: 1 1 calc(50% - 1rem) !important;
        }
      }
    </style>
    """
)

SUGGESTIONS = [
    "Plan 7 days in Japan for 2 from Mumbai under ₹6 lakh",
    "Where should I go in December for beaches under ₹1.5 lakh?",
    "A luxury week in Switzerland for our honeymoon",
    "Japan vs South Korea for 6 days",
    "Packing list for Ladakh in October",
    "Do I need a visa for Vietnam?",
]
SLOT_ICONS = {"transit": "🚆", "activity": "📍", "free": "🧭", "meal": "🍽️"}


# --------------------------------------------------------------------------- settings


def secret(*names: str) -> str:
    for name in names:
        try:
            value = st.secrets.get(name, "")
        except Exception:  # no secrets file configured
            value = ""
        value = value or os.environ.get(name, "")
        if value:
            return str(value).strip()
    return ""


state = st.session_state
state.setdefault("messages", [])
state.setdefault("plan", None)

with st.sidebar:
    st.markdown("### ⚙️ Agent")
    app_key = secret("GEMINI_API_KEY", "GOOGLE_API_KEY")
    model = secret("GEMINI_MODEL") or DEFAULT_MODEL
    model_label = f"`{model}`" if model else "newest Flash model"
    if app_key:
        api_key = app_key
        st.success(f"Gemini agent is on · {model_label}")
    else:
        st.info("Running the **offline planner**. Add a Gemini API key to switch on the AI agent.")
        api_key = st.text_input(
            "Gemini API key (optional)", type="password",
            help="Get a free key at aistudio.google.com/apikey. It's used only in this browser session.",
        ).strip()
        if api_key:
            st.success(f"Gemini agent is on · {model_label}")

    st.markdown("### 🧳 Trip defaults")
    origin_names = list(data.ORIGINS.values())
    origin_name = st.selectbox("Flying from", origin_names, index=0)
    origin = next(code for code, name in data.ORIGINS.items() if name == origin_name)
    travellers = st.number_input("Travellers", min_value=1, max_value=12, value=2, step=1)
    style_choice = st.selectbox("Travel style", ["Auto", *data.STYLES], index=0,
                                help="Auto picks the most comfortable style that fits your budget.")
    defaults = {"origin": origin, "travellers": int(travellers),
                "style": "" if style_choice == "Auto" else style_choice}

    st.divider()
    if st.button("🗑️ New conversation", width="stretch"):
        state.messages = []
        state.plan = None
        st.rerun()
    s = data.summary()
    st.caption(f"Dataset: {s['countries']} countries · {s['cities']} cities · {s['hotels']} hotels · "
               f"{s['attractions']} attractions · {s['flights']:,} fares from 6 Indian cities. "
               "Prices, fares and ratings are indicative demo data — confirm before booking.")


# --------------------------------------------------------------------------- chat


def render_message(msg: dict) -> None:
    with st.chat_message(msg["role"], avatar="🧑" if msg["role"] == "user" else "✈️"):
        st.markdown(msg["content"])
        if msg["role"] == "assistant":
            trace = msg.get("trace") or []
            label = (f"Gemini ({msg['model']})" if msg.get("model") else "Gemini") \
                if msg.get("mode") == "gemini" else "offline planner"
            if trace:
                with st.expander(f"🔧 {len(trace)} agent step{'s' if len(trace) != 1 else ''} · {label}"):
                    for step in trace:
                        args = ", ".join(f"{k}={v}" for k, v in step["args"].items())
                        st.markdown(f"{'✅' if step['ok'] else '⚠️'} `{step['tool']}({args})`  \n"
                                    f"<span class='tf-muted'>{step['summary']}</span>", unsafe_allow_html=True)
            if msg.get("notice"):
                st.caption(f"⚠️ {msg['notice']}")


def answer(prompt: str, box) -> None:
    history = [{"role": m["role"], "content": m["content"]} for m in state.messages]
    state.messages.append({"role": "user", "content": prompt})
    with box:
        render_message(state.messages[-1])
        with st.chat_message("assistant", avatar="✈️"):
            with st.status("Planning…", expanded=True) as status:
                def on_step(step: dict) -> None:
                    status.write(f"{'🔧' if step['ok'] else '⚠️'} **{step['tool']}** — {step['summary']}")

                result = run_turn(prompt, history, api_key=api_key, model=model, defaults=defaults,
                                  current_plan=state.plan, on_step=on_step)
                status.update(label=f"Done · {len(result.trace)} tool call{'s' if len(result.trace) != 1 else ''}",
                              state="complete", expanded=False)
    state.messages.append({"role": "assistant", "content": result.reply, "trace": result.trace,
                           "mode": result.mode, "notice": result.notice, "model": result.model})
    if result.plan:
        state.plan = result.plan
    st.rerun()


# --------------------------------------------------------------------------- plan panel


def donut(breakdown: list[dict]):
    df = pd.DataFrame(breakdown)
    df["label"] = df["amount_inr"].map(inr)
    return (
        alt.Chart(df)
        .mark_arc(innerRadius=62, outerRadius=105, cornerRadius=3, padAngle=0.01)
        .encode(
            theta=alt.Theta("amount_inr:Q"),
            color=alt.Color("category:N", legend=alt.Legend(title=None, orient="bottom", columns=2,
                                                            labelLimit=160),
                            scale=alt.Scale(scheme="tableau10")),
            tooltip=[alt.Tooltip("category:N", title="Category"), alt.Tooltip("label:N", title="Amount")],
        )
        .properties(height=320)
    )


def climate_chart(city_id: str, months_in_trip: set[int]):
    rows = data.climate(city_id)
    df = pd.DataFrame([{"Month": r["month_name"], "m": r["month"], "High °C": r["avg_high_c"],
                        "Low °C": r["avg_low_c"], "Rain mm": r["rainfall_mm"]} for r in rows])
    order = list(df["Month"])
    long = df.melt(id_vars=["Month", "m"], value_vars=["High °C", "Low °C"], var_name="Series", value_name="°C")
    lines = alt.Chart(long).mark_line(point=True).encode(
        x=alt.X("Month:N", sort=order, title=None),
        y=alt.Y("°C:Q", title="°C"),
        color=alt.Color("Series:N", legend=alt.Legend(title=None, orient="top"),
                        scale=alt.Scale(range=["#f97316", "#3b82f6"])),
        tooltip=["Month", "Series", "°C"],
    )
    rain = alt.Chart(df).mark_bar(opacity=0.25, color="#0ea5e9").encode(
        x=alt.X("Month:N", sort=order), y=alt.Y("Rain mm:Q", title="Rain (mm)"),
        tooltip=["Month", "Rain mm"])
    return alt.layer(rain, lines).resolve_scale(y="independent").properties(height=230)


def render_plan(plan: dict | None) -> None:
    if not plan:
        st.markdown("### 🗺️ Your trip")
        with st.container(border=True):
            st.markdown(
                "Your plan will appear here as soon as the agent builds one — **route, day-by-day itinerary, "
                "hotels, flight, costs, weather, visa and a packing list**.\n\n"
                "Try a suggestion on the left, or describe your trip in your own words: where, how long, "
                "who's going and your budget."
            )
            c1, c2, c3 = st.columns(3)
            c1.metric("Countries", s["countries"])
            c2.metric("Hotels", s["hotels"])
            c3.metric("Flight fares", f"{s['flights']:,}")
        return

    cost = plan["cost"]
    start = date.fromisoformat(plan["start_date"])
    end = date.fromisoformat(plan["end_date"])
    st.markdown(f"### {plan['flag']} {plan['country']} · {plan['days']} days")
    st.markdown(
        f"<div class='tf-muted'>{' → '.join(plan['route'])} &nbsp;·&nbsp; {start:%d %b} – {end:%d %b %Y} "
        f"&nbsp;·&nbsp; {plan['travellers']} traveller{'s' if plan['travellers'] != 1 else ''} "
        f"&nbsp;·&nbsp; {plan['style']}</div>", unsafe_allow_html=True)

    m1, m2, m3, m4 = st.container(key="tf_metrics").columns(4)
    m1.metric("Total", inr_short(cost["total_inr"]), help=inr(cost["total_inr"]))
    m2.metric("Per person", inr_short(cost["per_person_inr"]), help=inr(cost["per_person_inr"]))
    m3.metric("Per day", inr_short(cost["per_day_inr"]), help=inr(cost["per_day_inr"]))
    if plan["budget_inr"]:
        gap = plan["budget_inr"] - cost["total_inr"]
        m4.metric("Budget", inr_short(plan["budget_inr"]),
                  delta=f"{inr_short(abs(gap))} {'spare' if gap >= 0 else 'over'}",
                  delta_color="normal" if gap >= 0 else "inverse")
    else:
        m4.metric("Season", "Peak ✓" if plan["in_season"] else "Off-peak",
                  help="Best months: " + ", ".join(data.MONTHS[m - 1] for m in plan["best_months"]))

    tabs = st.tabs(["📅 Itinerary", "🏨 Flight & stays", "💰 Budget", "🌤️ Weather & visa", "🎒 Packing"])

    with tabs[0]:
        with st.container(height=420, border=False):
            for d in plan["itinerary"]:
                day = date.fromisoformat(d["date"])
                weather = (f" · {d['weather']['condition']} {d['weather']['low_c']:.0f}–{d['weather']['high_c']:.0f}°C"
                           if d["weather"] else "")
                with st.container(border=True):
                    st.markdown(f"<div class='tf-day'>Day {d['day']} · {d['city']}</div>"
                                f"<div class='tf-muted'>{day:%a %d %b}{weather}"
                                f"{' · ' + inr(d['cost_inr']) if d['cost_inr'] else ''}</div>", unsafe_allow_html=True)
                    for slot in d["slots"]:
                        bits = []
                        if slot.get("rating"):
                            bits.append(f"★ {slot['rating']}")
                        if slot["cost_inr"]:
                            bits.append(inr(slot["cost_inr"]))
                        elif slot["kind"] in ("activity", "free"):
                            bits.append("Free")
                        if slot.get("booking_required"):
                            bits.append("book ahead")
                        meta = f"  \n<span class='tf-muted'>{slot['detail']}{' · ' + ' · '.join(bits) if bits else ''}</span>"
                        st.markdown(f"{SLOT_ICONS.get(slot['kind'], '•')} **{slot['title']}** "
                                    f"<span class='tf-muted'>{slot['time']}</span>{meta}", unsafe_allow_html=True)

    with tabs[1]:
        flight = plan["flight"]
        if flight:
            with st.container(border=True):
                st.markdown(f"**✈️ {flight['airline']} {flight['flight_number']}** · "
                            f"{'Business' if plan['style'] == 'Luxury' else 'Economy'}")
                f1, f2, f3 = st.columns(3)
                f1.metric(flight["origin_iata"], flight["departure_time"], help=flight["origin_city"])
                f2.metric(flight["destination_iata"],
                          flight["arrival_time"] + (f" +{flight['arrival_day_offset']}" if flight["arrival_day_offset"] else ""),
                          help=flight["destination_city"])
                f3.metric("Fare / person", inr_short(plan["flight_fare_inr"]), help=inr(plan["flight_fare_inr"]))
                st.caption(f"{duration(flight['duration_minutes'])} · "
                           f"{'non-stop' if flight['stops'] == 0 else str(flight['stops']) + ' stop'} · "
                           f"{flight['baggage_kg']} kg baggage · "
                           f"{'refundable' if flight['refundable'] else 'non-refundable'} · "
                           f"{flight['on_time_performance']}% on time")
        for stay in plan["stays"]:
            if not stay["nights"]:
                continue
            with st.container(border=True):
                hotel = stay["hotel"]
                if hotel:
                    st.markdown(f"**🏨 {hotel['name']}** · {'★' * hotel['stars']}  \n"
                                f"<span class='tf-muted'>{stay['city']} · {stay['nights']} night"
                                f"{'s' if stay['nights'] != 1 else ''} · {inr(hotel['price_per_night_inr'])}/night · "
                                f"rated {hotel['rating']} · {hotel['board']}"
                                f"{' · free cancellation' if hotel['free_cancellation'] else ''}</span>",
                                unsafe_allow_html=True)
                    if hotel["amenities"]:
                        st.caption(" · ".join(hotel["amenities"][:6]))
                else:
                    st.markdown(f"**🏨 {stay['city']}** · {stay['nights']} night{'s' if stay['nights'] != 1 else ''}  \n"
                                f"<span class='tf-muted'>No {plan['style'].lower()}-range hotel for this city in the "
                                f"dataset — budgeted at {inr(stay['nightly_inr'])}/night.</span>", unsafe_allow_html=True)
        deals = data.offers_for(plan["country_id"])[:3]
        if deals:
            st.markdown("**🏷️ Deals for this destination**")
            for o in deals:
                st.markdown(f"- {o['title']} — code `{o['code']}` (min spend {inr(o['min_spend_inr'])}, "
                            f"valid until {o['valid_until']})")

    with tabs[2]:
        c1, c2 = st.columns([1.1, 1])
        with c1:
            st.altair_chart(donut(cost["breakdown"]), width="stretch")
        with c2:
            st.dataframe(
                pd.DataFrame([{"Category": b["category"], "Amount": inr(b["amount_inr"])} for b in cost["breakdown"]]
                             + [{"Category": "Total", "Amount": inr(cost["total_inr"])}]),
                hide_index=True, width="stretch")
        styles = planner.compare_styles(plan["country_id"], plan["days"], plan["travellers"], plan["budget_inr"],
                                        plan["origin"])
        st.markdown("**Same trip in other styles**")
        st.dataframe(pd.DataFrame([{
            "Style": o["style"] + (" ← current" if o["style"] == plan["style"] else ""),
            "Total": inr(o["total_inr"]), "Per person": inr(o["per_person_inr"]),
            **({"Fits budget": "✓" if o["fits_budget"] else "✗"} if plan["budget_inr"] else {}),
        } for o in styles["options"]]), hide_index=True, width="stretch")

    with tabs[3]:
        first_city = next((c for c in data.cities_of(plan["country_id"]) if c["name"] == plan["route"][0]), None)
        if first_city:
            st.markdown(f"**Climate in {first_city['name']}** · your trip is in "
                        f"{data.MONTHS[plan['month'] - 1]} ({'peak season' if plan['in_season'] else 'off-peak'})")
            st.altair_chart(climate_chart(first_city["city_id"], {plan["month"]}), width="stretch")
        country = data.country(plan["country_id"])
        v = plan["visa"]
        c1, c2 = st.columns(2)
        with c1:
            with st.container(border=True):
                st.markdown(f"**🛂 Visa (Indian passport): {v['visa_type']}**" if v else "**🛂 Visa**")
                if v:
                    st.markdown(f"Apply via {v['apply_via']} · {v['processing_days']} days · fee {inr(v['fee_inr'])}  \n"
                                f"Passport valid {v['passport_validity_months']}+ months"
                                f"{' · onward ticket needed' if v['onward_ticket_required'] else ''}")
                    st.caption(v["notes"] + " Confirm with the embassy before booking.")
        with c2:
            with st.container(border=True):
                st.markdown("**ℹ️ Good to know**")
                st.markdown(f"Currency {country['currency_code']} ({country['currency_symbol']}) · "
                            f"1 {country['currency_code']} ≈ ₹{country['inr_per_unit']}  \n"
                            f"Plugs {country['plug_types']} · {country['voltage']}  \n"
                            f"Emergency {country['emergency_number']} · {country['timezone']}")

    with tabs[4]:
        packing = planner.packing_list(plan["country_id"], plan["month"], plan["days"], plan["interests"])
        st.caption(f"For {packing['month']}{' · ' + packing['weather'] if packing['weather'] else ''} · "
                   f"clothes for a {packing['clothing_days']}-day rotation · ⚑ essential")
        cols = st.columns(2)
        for i, group in enumerate(packing["groups"]):
            with cols[i % 2]:
                st.markdown(f"**{group['category']}**")
                for item in group["items"]:
                    st.checkbox(item["item"] + (" ⚑" if item["essential"] else ""),
                                key=f"pack-{plan['country_id']}-{group['category']}-{item['item']}")

    st.download_button(
        "⬇️ Download itinerary (.md)",
        data=plan_markdown(plan),
        file_name=f"tripfoundry-{plan['country_id']}-{plan['days']}-days.md",
        mime="text/markdown",
        width="stretch",
    )


# --------------------------------------------------------------------------- layout

mode_pill = ("<span class='tf-pill ai'>Gemini agent</span>" if api_key
             else "<span class='tf-pill off'>Offline planner</span>")
st.markdown(f"<p class='tf-title'>✈️ Tripfoundry {mode_pill}</p>"
            "<p class='tf-sub'>Agentic AI travel planner — tell it where, how long and your budget; "
            "it searches flights, hotels, weather and visas, then builds and costs your trip.</p>",
            unsafe_allow_html=True)

layout = st.container(key="tf_layout")
left, right = layout.columns([1, 1.15], gap="large")

with left:
    box = st.container(height=560, border=True)
    clicked = None
    with box:
        if not state.messages:
            with st.chat_message("assistant", avatar="✈️"):
                st.markdown("Hi! Where would you like to go? Tell me the destination, dates or month, "
                            "who's travelling and your budget — or pick an example:")
                for i, text in enumerate(SUGGESTIONS):
                    if st.button(text, key=f"suggest-{i}", width="stretch"):
                        clicked = text
        for msg in state.messages:
            render_message(msg)
    prompt = st.chat_input("e.g. 5 days in Bali under ₹1 lakh")
    if prompt or clicked:
        answer(prompt or clicked, box)

with right:
    render_plan(state.plan)
