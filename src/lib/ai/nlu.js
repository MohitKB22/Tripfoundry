/**
 * Natural-language understanding for the travel agent.
 *
 * Pure functions over the dataset — no network, no API key, fully deterministic
 * and unit-testable. Given a user utterance it returns an intent plus the
 * entities (country, city, month, duration, budget, party size, interests)
 * needed to fulfil it.
 */
import { cities, countries, MONTH_LOOKUP } from './vocab.js';

export const INTENTS = {
  PLAN_TRIP: 'plan_trip',
  RECOMMEND: 'recommend',
  BEST_TIME: 'best_time',
  WEATHER: 'weather',
  BUDGET: 'budget',
  FLIGHTS: 'flights',
  HOTELS: 'hotels',
  FOOD: 'food',
  ATTRACTIONS: 'attractions',
  PACKING: 'packing',
  VISA: 'visa',
  CURRENCY: 'currency',
  SAFETY: 'safety',
  COMPARE: 'compare',
  GREETING: 'greeting',
  HELP: 'help',
  UNKNOWN: 'unknown',
};

/** Ordered rules — the first pattern that matches wins. */
const INTENT_RULES = [
  [INTENTS.GREETING, /^\s*(hi|hey|hello|yo|namaste|good\s(morning|afternoon|evening))\b/i],
  [INTENTS.HELP, /\b(what can you do|help me|how do you work|capabilities|who are you)\b/i],
  [INTENTS.COMPARE, /\b(vs\.?|versus|compare|or better|which is better)\b/i],
  [INTENTS.PACKING, /\b(pack|packing|what should i (bring|carry|take)|checklist|luggage)\b/i],
  [INTENTS.VISA, /\b(visa|entry requirement|immigration|passport requirement|e-?visa)\b/i],
  [INTENTS.CURRENCY, /\b(currency|exchange rate|forex|how much is|convert)\b/i],
  [INTENTS.SAFETY, /\b(safe|safety|dangerous|crime|solo female)\b/i],
  [INTENTS.BEST_TIME, /\b(best time|when to (visit|go)|best months?|peak season|off season|shoulder season)\b/i],
  [INTENTS.WEATHER, /\b(weather|temperatures?|rain|climate|monsoon|how (hot|cold)|forecast)\b/i],
  [INTENTS.FLIGHTS, /\b(flights?|fly|flying|airfares?|airlines?|cheapest fare|air tickets?)\b/i],
  [INTENTS.HOTELS, /\b(hotels?|stays?|accommodations?|resorts?|where to sleep|hostels?|villas?|riads?|ryokans?)\b/i],
  [INTENTS.FOOD, /\b(food|eat|cuisines?|restaurants?|dish(es)?|street food|dine|drinks?|foodie)\b/i],
  [INTENTS.BUDGET, /\b(budget|costs?|how much|expensive|cheap(er|est)?|afford|prices?|spend|per day)\b/i],
  [INTENTS.ATTRACTIONS, /\b(top \d+|things to do|attractions?|sightsee(ing)?|must[- ]see|itinerary ideas|places to visit|landmarks?)\b/i],
  [INTENTS.PLAN_TRIP, /\b(plan|itinerary|trip to|travel to|days? in|organi[sz]e|schedule)\b/i],
  [INTENTS.RECOMMEND, /\b(where should i|recommend|suggest|ideas for|somewhere|destination for)\b/i],
];

const INTEREST_KEYWORDS = {
  beach: ['beach', 'sand', 'sea', 'coast', 'island', 'sun'],
  mountains: ['mountain', 'alps', 'himalaya', 'peak', 'alpine', 'hill'],
  snow: ['snow', 'ski', 'skiing', 'snowboard', 'powder', 'winter sport'],
  culture: ['culture', 'heritage', 'museum', 'historic', 'history', 'temple', 'ruins'],
  food: ['food', 'cuisine', 'eat', 'restaurant', 'street food', 'dish', 'foodie'],
  nightlife: ['nightlife', 'party', 'club', 'bar', 'dj'],
  adventure: ['adventure', 'trek', 'hike', 'hiking', 'rafting', 'bungy', 'bungee', 'dive', 'diving', 'surf', 'climb'],
  wildlife: ['wildlife', 'safari', 'animal', 'jungle', 'big five', 'bird'],
  romance: ['honeymoon', 'romantic', 'romance', 'anniversary', 'couple'],
  family: ['family', 'kids', 'children', 'toddler'],
  wellness: ['wellness', 'spa', 'yoga', 'retreat', 'detox', 'meditation'],
  luxury: ['luxury', 'five star', '5 star', 'premium', 'splurge'],
  budget: ['budget', 'cheap', 'affordable', 'backpack', 'shoestring', 'low cost'],
  shopping: ['shopping', 'shop', 'mall', 'market', 'souk', 'bazaar'],
  nature: ['nature', 'waterfall', 'forest', 'lake', 'national park', 'scenic', 'aurora', 'northern lights'],
  spiritual: ['spiritual', 'pilgrimage', 'meditation', 'monastery', 'ashram'],
};

const STYLE_KEYWORDS = {
  Budget: ['budget', 'cheap', 'backpack', 'shoestring', 'affordable', 'hostel'],
  Luxury: ['luxury', 'premium', 'five star', '5 star', 'splurge', 'honeymoon', 'business class'],
};

const WORD_NUMBERS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20,
  a: 1, an: 1, couple: 2, few: 3,
};

function normalise(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Longest-match place lookup so "new zealand" beats "new" and "goa" beats "go". */
function findPlaces(text) {
  const found = { countries: [], cities: [] };
  const seenCountry = new Set();
  const seenCity = new Set();

  for (const entry of countries) {
    for (const alias of entry.aliases) {
      const re = new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i');
      if (re.test(text) && !seenCountry.has(entry.id)) {
        seenCountry.add(entry.id);
        found.countries.push({ id: entry.id, name: entry.name, matched: alias });
        break;
      }
    }
  }
  for (const entry of cities) {
    for (const alias of entry.aliases) {
      const re = new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i');
      if (re.test(text) && !seenCity.has(entry.id)) {
        seenCity.add(entry.id);
        found.cities.push({ id: entry.id, name: entry.name, countryId: entry.countryId, matched: alias });
        break;
      }
    }
  }
  // Prefer the longest alias match so "south korea" doesn't also register as "korea".
  found.countries.sort((a, b) => b.matched.length - a.matched.length);
  found.cities.sort((a, b) => b.matched.length - a.matched.length);
  return found;
}

function extractDuration(text) {
  const m = /(\d{1,2})\s*[- ]?\s*(day|night|week)s?\b/.exec(text);
  if (m) {
    const n = Number(m[1]);
    return m[2] === 'week' ? n * 7 : n;
  }
  const w = new RegExp(`\\b(${Object.keys(WORD_NUMBERS).join('|')})\\s+(day|night|week)s?\\b`).exec(text);
  if (w) {
    const n = WORD_NUMBERS[w[1]] || 1;
    return w[2] === 'week' ? n * 7 : n;
  }
  return 0;
}

function extractTravellers(text) {
  const m = /(\d{1,2})\s*(people|persons?|travell?ers?|adults?|pax|of us|guests?)\b/.exec(text);
  if (m) return Math.min(20, Math.max(1, Number(m[1])));
  if (/\b(solo|alone|by myself|just me)\b/.test(text)) return 1;
  if (/\b(couple|honeymoon|my (wife|husband|partner|girlfriend|boyfriend)|two of us)\b/.test(text)) return 2;
  if (/\b(family of (\d))\b/.test(text)) return Number(/family of (\d)/.exec(text)[1]);
  if (/\bfamily\b/.test(text)) return 4;
  return 0;
}

/** Understands ₹, "1.5 lakh", "50k", "2 crore", "under 80000". */
function extractBudget(text) {
  const patterns = [
    /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(lakh|lakhs|lac|l|crore|cr|k|thousand)?/i,
    /([\d,]+(?:\.\d+)?)\s*(lakh|lakhs|lac|crore|cr|k|thousand)\b/i,
    /\b(?:under|below|within|max|upto|up to|around|about|budget of)\s*([\d,]+(?:\.\d+)?)\s*(lakh|lakhs|lac|crore|cr|k|thousand)?/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const base = Number(String(m[1]).replace(/,/g, ''));
    if (!Number.isFinite(base) || base <= 0) continue;
    const unit = (m[2] || '').toLowerCase();
    if (unit === 'k' || unit === 'thousand') return Math.round(base * 1000);
    if (unit === 'lakh' || unit === 'lakhs' || unit === 'lac' || unit === 'l') return Math.round(base * 100000);
    if (unit === 'crore' || unit === 'cr') return Math.round(base * 10000000);
    return Math.round(base);
  }
  return 0;
}

function extractMonth(text) {
  for (const [name, index] of Object.entries(MONTH_LOOKUP)) {
    const re = new RegExp(`(^|[^a-z])${name}([^a-z]|$)`, 'i');
    if (re.test(text)) return index;
  }
  if (/\bnext month\b/.test(text)) return ((new Date().getMonth() + 1) % 12) + 1;
  if (/\bthis month\b/.test(text)) return new Date().getMonth() + 1;
  if (/\b(summer)\b/.test(text)) return 5;
  if (/\b(winter)\b/.test(text)) return 12;
  if (/\b(monsoon|rainy season)\b/.test(text)) return 7;
  if (/\b(spring)\b/.test(text)) return 3;
  if (/\b(autumn|fall)\b/.test(text)) return 10;
  return 0;
}

function extractInterests(text) {
  const hits = [];
  for (const [tag, words] of Object.entries(INTEREST_KEYWORDS)) {
    if (words.some((w) => text.includes(w))) hits.push(tag);
  }
  return hits;
}

function extractStyle(text) {
  for (const [style, words] of Object.entries(STYLE_KEYWORDS)) {
    if (words.some((w) => text.includes(w))) return style;
  }
  return '';
}

function extractTopN(text) {
  const m = /\btop\s*(\d{1,2})\b/.exec(text);
  return m ? Math.min(25, Math.max(1, Number(m[1]))) : 0;
}

function detectIntent(text, entities) {
  for (const [intent, re] of INTENT_RULES) {
    if (re.test(text)) return intent;
  }
  // A bare place name is a planning request.
  if (entities.countries.length || entities.cities.length) return INTENTS.PLAN_TRIP;
  if (entities.month || entities.interests.length) return INTENTS.RECOMMEND;
  return INTENTS.UNKNOWN;
}

/**
 * @param {string} utterance
 * @returns {{intent:string, text:string, entities:object, confidence:number}}
 */
export function understand(utterance) {
  const text = normalise(utterance);
  const places = findPlaces(text);
  const entities = {
    countries: places.countries,
    cities: places.cities,
    countryId: places.countries[0]?.id || places.cities[0]?.countryId || '',
    cityId: places.cities[0]?.id || '',
    days: extractDuration(text),
    travellers: extractTravellers(text),
    budgetInr: extractBudget(text),
    month: extractMonth(text),
    interests: extractInterests(text),
    style: extractStyle(text),
    topN: extractTopN(text),
  };
  const intent = detectIntent(text, entities);

  let confidence = 0.42;
  if (intent !== INTENTS.UNKNOWN) confidence += 0.24;
  if (entities.countryId) confidence += 0.18;
  if (entities.cityId) confidence += 0.08;
  if (entities.days || entities.month || entities.budgetInr) confidence += 0.08;

  return { intent, text, entities, confidence: Math.min(0.98, Number(confidence.toFixed(2))) };
}
