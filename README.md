# AI Travel Planner

**Plan smarter. Travel better.**

A production-ready agentic travel planning application. It ships with a curated CSV dataset of **40 countries, 211 cities, 400 hotels, 314 attractions and 1,764 flight fares**, and a deterministic planning engine that turns a one-line brief into a costed, day-by-day itinerary — with no API key, no backend and no network calls.

---

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

Requires Node 18 or newer.

```bash
npm run build        # production build into dist/
npm run preview      # serve the production build on :4173
npm run verify       # lint + 75 unit tests + production build
```

---

## What's in it

### 17 fully-built pages

| Page | What it does |
|---|---|
| **Dashboard** | Stats, world map of popular destinations, spending donut, upcoming trips, weather, live activity feed, inline AI assistant |
| **Trip Planner** | Four-step wizard → generated itinerary, hotel, flight, full cost breakdown |
| **My Trips** | Grid and table views, search, sort, delete, progress tracking |
| **Trip Detail** | Itinerary, budget with expense entry, stays, interactive packing list, documents, notes |
| **Explore Destinations** | Faceted search over 40 countries — continent, month, budget, 26 interest tags, world map |
| **Destination Guide** | Six tabs: overview, cities, 10 hotels, things to do, full climate, practical (visa/money/power/safety) |
| **Flights** | Origin/destination search, price + stops + airline filters, five sort orders, price-by-airline chart |
| **Hotels** | All 400 properties, filters for price, stars, rating, 17 property types and amenities |
| **Weather** | 7-day forecast, 12-month climate charts, month-by-month table, multi-city comparison |
| **AI Assistant** | Full chat with 17 intents and rich structured answers |
| **Budget Planner** | Budget/Standard/Luxury costing, currency conversion, savings tips, actual-vs-planned |
| **Itineraries** | Every saved trip expanded day by day, exportable as text |
| **Documents** | Passport/visa/insurance tracking with expiry warnings |
| **Analytics** | Spend trends, seasonality, category and continent splits, ranked destinations, travel map |
| **Offers & Deals** | 50 promo codes with one-click copy |
| **Saved Items** | Shortlisted destinations, hotels, flights, experiences and offers |
| **Settings** | Profile, travel defaults, theme, regional, notifications, privacy, plan, dataset browser |

### The AI engine

Rule-based, deterministic, and entirely offline (`src/lib/ai/`):

- **`nlu.js`** — intent classification across 17 intents plus entity extraction for place, duration, party size, month, budget (`₹1.5 lakh`, `80k`, `under 50,000`), interests and travel style.
- **`vocab.js`** — place vocabulary with informal aliases, so *"bali"* → Indonesia, *"nyc"* → USA, *"the uk"* → United Kingdom.
- **`planner.js`** — itinerary generation, multi-city routing, price-band hotel selection, flight selection, cost modelling, budget optimisation, packing-list generation and best-time analysis.
- **`engine.js`** — maps an intent to a structured reply: prose plus renderable blocks (itinerary, flights, hotels, budget, weather, comparison…).

Ask it things like:

```
plan 7 days in japan for 2 people
where should i go in december under 1 lakh
japan vs south korea
packing list for ladakh in october
how much is ₹50,000 in thailand?
best time to visit iceland
```

---

## The dataset — CSV is the source of truth

Every row lives in a plain CSV file you can open in Excel, edit by hand, or diff in git.

```
data/
├── countries.csv          40 rows × 30 cols
├── cities.csv            211 rows × 12 cols
├── hotels.csv            400 rows × 20 cols   (exactly 10 per country)
├── attractions.csv       314 rows × 15 cols
├── airlines.csv           30 rows ×  6 cols
├── flights.csv         1,764 rows × 26 cols
├── weather_monthly.csv 2,532 rows × 13 cols   (12 months × every city)
├── weather_forecast.csv 1,477 rows × 12 cols  (7 days × every city)
├── currencies.csv         34 rows ×  5 cols
├── visa_rules.csv         40 rows × 10 cols
├── offers.csv             50 rows × 11 cols
├── packing_rules.csv      42 rows ×  7 cols
├── trips.csv              12 rows × 19 cols   (demo seed)
├── expenses.csv           60 rows ×  8 cols   (demo seed)
└── documents.csv          21 rows ×  9 cols   (demo seed)
```

The same files are copied to `public/data/` so they're served alongside the app.

### Editing the data

```bash
# 1. edit any file in /data with Excel or a text editor
# 2. recompile the JS bundle the app imports
npm run data:build
```

### Regenerating from source

The CSVs are themselves generated from curated Python sources, which is where you add a new country:

```bash
# edit tools/source_countries.py  (facts, cities, attractions)
# edit tools/source_hotels.py     (10 hotels per country)
npm run data:all      # rebuilds every CSV, then recompiles the JS bundle
```

`tools/build_dataset.py` runs integrity checks as it writes and exits non-zero on any dangling foreign key, duplicate id, or country without exactly 10 hotels.

### Schema notes

- Multi-value columns (`tags`, `best_months`, `amenities`) are pipe-separated: `beach|food|nightlife`.
- Boolean columns are `0` / `1`.
- All money is stored in **INR**; `currencies.csv` carries the conversion rate for display.
- Ids are stable slugs (`japan`, `japan-kyoto`, `japan-h01`), so hand-edits don't break references.
- Every generated value is derived from a SHA-256 hash of its own key, so rebuilding the dataset produces byte-identical output.

---

## Architecture

```
src/
├── main.jsx                  entry — router + provider
├── App.jsx                   routes + error boundary
├── data/
│   ├── index.js              indexes and query helpers (searchHotels, searchFlights, globalSearch…)
│   └── dataset.generated.js  compiled from /data/*.csv — do not edit
├── lib/
│   ├── ai/{nlu,vocab,planner,engine}.js
│   ├── store.jsx             reducer + context + persistence
│   ├── format.js             currency, dates, durations — every function is total
│   └── storage.js            safe localStorage wrapper
├── components/
│   ├── Layout.jsx            sidebar, top bar, global search, notifications
│   ├── ui.jsx                24 primitives (Card, Button, Modal, Toaster, SceneImage…)
│   ├── charts.jsx            hand-rolled SVG donut, bar, area, sparkline, world map
│   ├── cards.jsx             TripCard, HotelCard, FlightRow, DestinationCard…
│   ├── itinerary.jsx         shared day-by-day renderer
│   ├── AssistantBlocks.jsx   structured AI reply renderer
│   └── weather.jsx           condition icons and forecast strip
├── pages/                    17 route components
└── test/setup.js             jsdom setup
```

**No chart library.** Donut, bar, area, sparkline and the dotted world map are all hand-written SVG — fully themed, responsive, and zero dependency risk.

**The world map** is an equirectangular dot grid: 72 columns of 5° longitude by 30 rows of 5° latitude, cropped at 65°S so Antarctica doesn't leave a dead band. Pins use the exact same projection as the mask, so a marker always sits on the land it belongs to — `worldMapGeometry.isOnLand()` is exported so the test suite can prove it for all 40 countries.

**No remote images.** `SceneImage` generates deterministic SVG artwork (beach, mountain, city, desert, forest, aurora) from a hash of the destination and its tags, so nothing ever 404s and the app works completely offline.

---

## Testing

```bash
npm run test
```

**83 tests across 5 suites:**

- `src/lib/dataset.test.js` — 15 tests. Row counts, unique primary keys, every foreign key resolves, value sanity (prices, stars, temperatures, budget ordering), and every query helper facet.
- `src/lib/ai/engine.test.js` — 21 tests. Intent classification, entity extraction, itinerary generation for **all 40 countries**, determinism, cost monotonicity across all 40 countries, budget optimisation, packing lists, and a 20-utterance robustness sweep including empty and nonsense input.
- `src/lib/format.test.js` — 10 tests. Formatting and date maths, including the "never throws on bad input" contract.
- `src/components/worldmap.test.jsx` — 8 tests. Asserts the projection and the land mask agree: **every one of the 40 country pins lands on a land cell**, city pins sit on or beside land, coordinates outside the frame clamp instead of escaping, and markers never clip the edges.
- `src/app.test.jsx` — 29 tests. Renders **every route** in jsdom, asserts real content and no error boundary, then drives theme toggling, global search, the assistant, destination filters, tab switching, the planner wizard and hotel sorting. Any React warning fails the run.

---

## Data storage and privacy

Trips, expenses, documents, saved items, settings and chat history are kept in `localStorage` on the device. Nothing is uploaded. The wrapper in `src/lib/storage.js` degrades to an in-memory map if storage is blocked, full, or disabled in private browsing — the app never throws because of it.

Export everything as JSON, or reset to the seed data, from **Settings → Privacy**.

---

## Notes

- Prices, ratings, review counts and fares are plausible synthetic values built for demonstration. Country facts, city descriptions, hotel names, attractions and visa categories are real. Always confirm visa rules with the official consulate before booking.
- Dark mode is applied before first paint by an inline script in `index.html`, so there's no flash of the wrong theme.
- Fully keyboard navigable, with ARIA roles on tabs, dialogs, switches and progress bars, and `prefers-reduced-motion` respected throughout.

## Licence

MIT
