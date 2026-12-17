# ✈️ Tripfoundry — Agentic AI Travel Planner

Tell it where, how long and your budget. The agent searches flights, hotels, weather and visa rules, then builds and costs a day-by-day trip — and you refine it in plain English (*"make it cheaper"*, *"5 days instead"*).

Built with **Streamlit** and **Google Gemini** (function calling), on a curated dataset of **40 countries, 211 cities, 400 hotels, 314 attractions and 1,764 flight fares** from six Indian cities.

---

## Features

- **Chat + live plan** — talk to the agent on the left; the plan panel on the right updates with every change.
- **Real agent loop** — Gemini decides which tools to call, reads the results and calls more until it can answer. Every step is shown under the reply ("🔧 agent steps").
- **Complete trip plans** — route across cities, day-by-day itinerary, hotels per city, flight, visa, cost breakdown, weather chart and packing checklist. Download as Markdown.
- **Budget-aware** — give a budget and it picks the most comfortable style (Budget / Standard / Luxury) that fits, and tells you if it can't.
- **Works without an API key** — a built-in offline planner uses the same tools, so the demo never breaks. Add a Gemini key to switch on the LLM agent.

## How the agent works

```
user message ─▶ Gemini (system prompt + 9 tool declarations)
                   │  function call, e.g. plan_trip(destination="Japan", days=7, budget_inr=600000)
                   ▼
               Toolbox ──▶ planner / dataset (CSV)  ──▶ result back to Gemini
                   │                                        (loop, up to 6 rounds)
                   ▼
               final answer  +  latest plan ─▶ plan panel
```

| Tool | What it does |
|---|---|
| `recommend_destinations` | Ranks the 40 countries for interests, month, party size and budget |
| `destination_info` | Country facts, cities, top attractions, visa rules for Indian passports, deals |
| `search_flights` | Return fares from DEL / BOM / BLR / MAA / HYD / CCU, sortable |
| `search_hotels` | Hotels by city, style band or max nightly price |
| `get_weather` | 12-month climate and best months for a city |
| `plan_trip` | Builds the full costed itinerary (renders in the plan panel) |
| `compare_budget_styles` | Same trip at Budget / Standard / Luxury vs. your budget |
| `packing_list` | Checklist from destination tags, season and trip length |
| `convert_currency` | Converts between INR and 30+ currencies |

If a Gemini model is overloaded (503), out of quota (429) or misses the 45 s deadline (504), the agent moves on to the next Flash model and still answers. The newest model stays first in line for later turns, except that one which missed the deadline waits 30 minutes before it's tried first again. If no model can answer (bad key, network) or Gemini is too slow (45 s per call, 100 s per turn), the turn is answered by the offline agent and the reply says so.

## Run locally

```bash
git clone https://github.com/MohitKB22/Tripfoundry.git
cd Tripfoundry
pip install -r requirements.txt
streamlit run streamlit_app.py
```

To use Gemini locally, create `.streamlit/secrets.toml` (it's git-ignored):

```toml
GEMINI_API_KEY = "your-key"
# GEMINI_MODEL = "gemini-3.8-flash"   # optional; picked automatically if unset
```

Or paste a key into the sidebar — it's kept only for that browser session. Get a free key at [Google AI Studio](https://aistudio.google.com/apikey).

## Deploy on Streamlit Community Cloud

1. Go to [share.streamlit.io](https://share.streamlit.io) and sign in with GitHub.
2. Click **Create app** → **Yup, I have an app**.
3. Repository `MohitKB22/Tripfoundry`, branch `main`, main file path `streamlit_app.py`.
4. Open **Advanced settings** and paste into **Secrets**:
   ```toml
   GEMINI_API_KEY = "your-key"
   ```
   (Skip this to deploy in offline mode; you can add the key later from the app's settings.)
5. Click **Save**, then **Deploy**. The first build takes a few minutes.

**Why there's a `vercel.json`:** the repo is still linked to a Vercel project from the earlier web version. Vercel can't host a Streamlit server, so `vercel.json` skips the build and redirects `agentic-travel-planner.vercel.app` to the Streamlit app — old links keep working and the Vercel check stays green.

## Configuration

| Secret / env var | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | — | Switches on the Gemini agent |
| `GEMINI_MODEL` | automatic | Pin a Gemini model. If unset (or the name is retired, overloaded, out of quota or too slow), the agent tries current Flash models and then asks the API which models your key can use |

## Project structure

```
streamlit_app.py        UI: chat, agent steps, live plan panel
tripfoundry/
├── agent.py            Gemini tool-calling loop, offline agent, fallback (run_turn)
├── tools.py            The 9 tools, their JSON schemas and the Toolbox that runs them
├── planner.py          Deterministic itinerary, routing, hotel bands and cost model
├── nlu.py              Rule-based parsing for the offline agent (₹1.5 lakh, "a week", "from Mumbai"…)
├── vocab.py            Place aliases ("bali", "nyc", "the uk") → dataset ids
├── data.py             Typed, cached CSV access
├── export.py           Markdown itinerary export
└── fmt.py              Indian-style ₹ formatting
data/                   The dataset (CSV is the source of truth)
tools/                  Scripts that regenerate data/ from curated sources
tests/                  125 pytest tests
vercel.json             Redirects the old Vercel URL to the Streamlit app (no build)
```

## Dataset

Every table is a plain CSV in `data/` — open it in Excel, edit it, diff it in git. All money is INR; list columns are pipe-separated (`beach|food`); flags are `0`/`1`.

To regenerate the CSVs from the curated sources (`tools/source_countries.py`, `tools/source_hotels.py`):

```bash
python tools/build_dataset.py   # deterministic; fails on dangling ids or a country without 10 hotels
```

Country facts, cities, hotel names, attractions and visa categories are real; prices, ratings, fares and weather figures are plausible synthetic values for demonstration. Always confirm visa rules with the official embassy before booking.

## Tests

```bash
pip install -r requirements-dev.txt
pytest
```

125 tests cover dataset integrity, a plan for every country × style × length, cost ordering (Budget < Standard < Luxury for all 40 countries), the parser, every tool, the Gemini loop (faked with real SDK response objects: tool calls, function responses, round limit, retired, busy and slow-model failover, timeouts and offline fallback) and an end-to-end Streamlit `AppTest`.

## License

[AGPL-3.0](LICENSE)
