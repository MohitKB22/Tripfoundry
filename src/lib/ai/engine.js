/**
 * The agent. Turns an utterance into a structured answer.
 *
 * A reply is `{ text, blocks, suggestions, intent, confidence }`. `blocks` are
 * renderable payloads (itinerary, flight list, budget table…) so the UI never
 * has to parse prose.
 */
import {
  currencyByCode,
  datasetSummary,
  getAttractionsOf,
  getCitiesOf,
  getCountry,
  getForecast,
  getPrimaryCity,
  getVisa,
  searchFlights,
  searchHotels,
  weatherFor,
} from '../../data/index.js';
import { inr, MONTH_FULL, num } from '../format.js';
import { INTENTS, understand } from './nlu.js';
import {
  bestTimeToVisit,
  buildItinerary,
  buildPackingList,
  estimateTripCost,
  optimiseBudget,
  recommendDestinations,
} from './planner.js';

const FOOD_NOTES = {
  india: ['Butter chicken & garlic naan', 'Masala dosa with filter coffee', 'Hyderabadi biryani', 'Pani puri', 'Rogan josh', 'Vada pav', 'Chole bhature', 'Kerala fish curry with appam', 'Litti chokha', 'Rasgulla'],
  thailand: ['Pad krapow moo saap', 'Khao soi in Chiang Mai', 'Som tam papaya salad', 'Massaman curry', 'Mango sticky rice', 'Boat noodles', 'Gaeng som', 'Moo ping skewers', 'Tom yum goong', 'Roti gluay'],
  japan: ['Tsukemen at a Tokyo counter', 'Kaiseki dinner in Kyoto', 'Osaka okonomiyaki', 'Conveyor-belt sushi', 'Sapporo miso ramen', 'Wagyu yakiniku', 'Onigiri from a konbini', 'Matcha parfait', 'Takoyaki', 'Katsu curry'],
  italy: ['Cacio e pepe in Rome', 'Neapolitan pizza', 'Cicchetti in Venice', 'Bistecca alla fiorentina', 'Truffle tagliolini', 'Gelato from a producer', 'Aperitivo spritz', 'Arancini', 'Tiramisu', 'Espresso standing at the bar'],
  vietnam: ['Pho bo at dawn', 'Banh mi from a cart', 'Bun cha in Hanoi', 'Cao lau in Hoi An', 'Egg coffee', 'Fresh spring rolls', 'Com tam', 'Banh xeo', 'Mi quang', 'Che dessert'],
  france: ['Croissant from a boulangerie', 'Steak frites', 'Coq au vin', 'Bouillabaisse in Marseille', 'Tarte tatin', 'Raclette in the Alps', 'Crêpes', 'Cassoulet', 'Macarons', 'Cheese board with Bordeaux'],
  mexico: ['Tacos al pastor', 'Mole poblano', 'Cochinita pibil', 'Tlayudas in Oaxaca', 'Elote', 'Chiles en nogada', 'Aguachile', 'Churros con chocolate', 'Pozole', 'Mezcal tasting'],
  turkey: ['Iskender kebab', 'Simit with çay', 'Menemen', 'Testi kebab in Cappadocia', 'Baklava', 'Balık ekmek', 'Lahmacun', 'Manti', 'Turkish coffee', 'Künefe'],
  spain: ['Jamón ibérico', 'Paella in Valencia', 'Pintxos in San Sebastián', 'Tortilla española', 'Gazpacho', 'Churros con chocolate', 'Patatas bravas', 'Pulpo a la gallega', 'Croquetas', 'Cava tasting'],
  greece: ['Souvlaki', 'Moussaka', 'Fresh grilled octopus', 'Greek salad with barrel feta', 'Loukoumades', 'Gyros', 'Saganaki', 'Fava', 'Baklava', 'Ouzo with meze'],
};

const GENERIC_FOOD = [
  'Book one standout dinner and keep the rest casual — the street food is usually the memory.',
  'Ask your hotel for the closest market; that is where the locals actually eat.',
  'Lunch menus at good restaurants are often half the dinner price for the same kitchen.',
];

function bullet(items) {
  return items.map((i) => `• ${i}`).join('\n');
}

function pickCountryFor(entities, context) {
  if (entities.countryId) return entities.countryId;
  if (context && context.countryId) return context.countryId;
  return '';
}

function needCountry(suggestions = []) {
  return {
    text: "I can do that — which destination? Name a country or city (for example \"Japan\", \"Bali\" or \"Cape Town\") and I'll pull the numbers.",
    blocks: [],
    suggestions: suggestions.length ? suggestions : ['Plan 7 days in Japan', 'Where should I go in December?', 'Beach trip under ₹1 lakh'],
  };
}

// --------------------------------------------------------------------------- //
// Intent handlers
// --------------------------------------------------------------------------- //
const handlers = {
  [INTENTS.GREETING]() {
    return {
      text: `Hello. I'm your travel planner — I work off a local dataset of ${datasetSummary.countries} countries, ${num(datasetSummary.cities)} cities, ${num(datasetSummary.hotels)} hotels and ${num(datasetSummary.flights)} fares, so everything I quote is a real row you can click through to.\n\nTell me where you want to go, or describe the trip and I'll pick the destination.`,
      blocks: [],
      suggestions: ['Plan a 6-day trip to Bali', 'Best time to visit Switzerland', 'Beach destinations under ₹80,000', 'Packing list for Ladakh in October'],
    };
  },

  [INTENTS.HELP]() {
    return {
      text: `Here's what I can do, all offline:\n\n${bullet([
        '**Plan a trip** — day-by-day itinerary with hotels, flights and a costed budget',
        '**Recommend destinations** — by month, budget, interests and party size',
        '**Best time to visit** — month-by-month temperature, rainfall and crowd levels',
        '**Compare** two countries side by side',
        '**Budget** — Budget / Standard / Luxury costings, and what fits your number',
        '**Packing lists** — generated from the destination climate and your activities',
        '**Visa, currency and safety** notes for every country in the set',
      ])}`,
      blocks: [],
      suggestions: ['Plan 10 days in Peru', 'Japan vs South Korea', 'What should I pack for Iceland?', 'Cheapest flights to Dubai'],
    };
  },

  [INTENTS.PLAN_TRIP](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry();
    const country = getCountry(countryId);
    const days = nlu.entities.days || 6;
    const travellers = nlu.entities.travellers || context?.travellers || 2;
    const style = nlu.entities.style || context?.style || 'Standard';
    const plan = buildItinerary({
      countryId,
      cityId: nlu.entities.cityId,
      days,
      travellers,
      style,
      interests: nlu.entities.interests,
      origin: context?.origin || '',
      startDate: context?.startDate || '',
    });
    if (!plan) return needCountry();

    const seasonNote = plan.inSeason
      ? `${MONTH_FULL[plan.month - 1]} is one of the best months to be there.`
      : `${MONTH_FULL[plan.month - 1]} is outside the ideal window — the best months are ${country.bestMonths.map((m) => MONTH_FULL[Number(m) - 1].slice(0, 3)).join(', ')}.`;

    return {
      text: `Here's a ${days}-day ${style.toLowerCase()} plan for **${country.name}** ${country.flag} covering ${plan.cities.map((c) => c.name).join(' → ')}.\n\n${seasonNote} Total for ${travellers} traveller${travellers === 1 ? '' : 's'}: **${inr(plan.cost.total)}** (${inr(plan.cost.perPerson)} each).`,
      blocks: [
        { type: 'itinerary', plan },
        { type: 'budget', breakdown: plan.cost.breakdown, total: plan.cost.total, perPerson: plan.cost.perPerson },
      ],
      suggestions: [
        `Make it ${days + 3} days`,
        `Show me luxury options in ${country.name}`,
        `What should I pack for ${country.name}?`,
        `Cheapest flights to ${country.name}`,
      ],
      action: { kind: 'savePlan', plan },
    };
  },

  [INTENTS.RECOMMEND](nlu, context) {
    const { interests, month, budgetInr, days, travellers } = nlu.entities;
    const picks = recommendDestinations({
      interests,
      month,
      budgetInr,
      days: days || 6,
      travellers: travellers || context?.travellers || 2,
      origin: context?.origin || '',
      limit: 6,
    });
    const criteria = [
      month ? `travelling in ${MONTH_FULL[month - 1]}` : '',
      budgetInr ? `a budget of ${inr(budgetInr)}` : '',
      interests.length ? `an interest in ${interests.slice(0, 3).join(', ')}` : '',
      days ? `${days} days` : '',
    ].filter(Boolean);

    return {
      text: criteria.length
        ? `Based on ${criteria.join(', ')}, these six fit best. Costs are for ${travellers || 2} travellers including flights from India.`
        : 'Here are six destinations that consistently rank highest across season, value and rating. Tell me a month, a budget or what you enjoy and I\'ll narrow it down.',
      blocks: [{ type: 'destinations', picks }],
      suggestions: [
        `Plan ${days || 7} days in ${picks[0]?.country.name || 'Japan'}`,
        'Somewhere warm in December',
        'Adventure trip under ₹1.5 lakh',
        'Best honeymoon destinations',
      ],
    };
  },

  [INTENTS.BEST_TIME](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Best time to visit Japan', 'Best time to visit Iceland']);
    const result = bestTimeToVisit(countryId);
    if (!result) return needCountry();
    const { country, months, avoid } = result;
    const names = months.map((m) => m.name).join(', ');
    return {
      text: `**${country.name}** ${country.flag} is at its best in **${names}**.\n\n${months
        .slice(0, 3)
        .map((m) => `• **${m.name}** — ${m.high}°C / ${m.low}°C, ${m.rainfall}mm rain, ${m.crowd.toLowerCase()} crowds`)
        .join('\n')}${avoid.length ? `\n\nWorth avoiding: ${avoid.map((a) => `${a.name} (${a.reason.toLowerCase()})`).join(', ')}.` : ''}`,
      blocks: [{ type: 'bestTime', result }],
      suggestions: [`Plan 7 days in ${country.name}`, `${country.name} weather in detail`, `What does ${country.name} cost?`],
    };
  },

  [INTENTS.WEATHER](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Weather in Bali', 'Is it raining in Iceland?']);
    const country = getCountry(countryId);
    const city = nlu.entities.cityId
      ? getCitiesOf(countryId).find((c) => c.cityId === nlu.entities.cityId) || getPrimaryCity(countryId)
      : getPrimaryCity(countryId);
    if (!city) return needCountry();
    const month = nlu.entities.month || new Date().getMonth() + 1;
    const w = weatherFor(city.cityId, month);
    const forecast = getForecast(city.cityId);
    return {
      text: w
        ? `**${city.name}, ${country.name}** in ${MONTH_FULL[month - 1]}: highs around **${w.avgHighC}°C**, lows **${w.avgLowC}°C**, ${w.rainfallMm}mm of rain and ${w.sunshineHours}h of sun a day. Conditions: ${w.condition.toLowerCase()}. Crowds: ${w.crowdLevel.toLowerCase()}.`
        : `I have ${city.name} in the set but no reading for that month.`,
      blocks: [{ type: 'weather', city, country, monthly: month, current: w, forecast }],
      suggestions: [`Best time to visit ${country.name}`, `Plan a trip to ${country.name}`, `What should I pack for ${city.name}?`],
    };
  },

  [INTENTS.BUDGET](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['How much for a week in Japan?', 'Cost of 5 days in Thailand']);
    const country = getCountry(countryId);
    const days = nlu.entities.days || 6;
    const travellers = nlu.entities.travellers || context?.travellers || 2;
    const result = optimiseBudget({
      countryId,
      days,
      travellers,
      budgetInr: nlu.entities.budgetInr,
      origin: context?.origin || '',
    });
    const lines = result.options.map((o) => `• **${o.style}** — ${inr(o.total)} total, ${inr(o.perPerson)} per person`);
    return {
      text: `${days} days in **${country.name}** ${country.flag} for ${travellers} traveller${travellers === 1 ? '' : 's'}, flights from India included:\n\n${lines.join('\n')}${
        nlu.entities.budgetInr
          ? `\n\nAgainst your ${inr(nlu.entities.budgetInr)} budget, **${result.recommended.style}** is the best fit.`
          : ''
      }`,
      blocks: [{ type: 'budgetOptions', result, country, days, travellers }],
      suggestions: [`Plan ${days} days in ${country.name}`, `Cheapest flights to ${country.name}`, `Best hotels in ${country.name}`],
    };
  },

  [INTENTS.FLIGHTS](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Cheapest flights to Dubai', 'Flights to Bali from Mumbai']);
    const country = getCountry(countryId);
    const rows = searchFlights({
      countryId,
      cityId: nlu.entities.cityId,
      origin: context?.origin || '',
      maxPrice: nlu.entities.budgetInr || Infinity,
      sort: 'price',
    }).slice(0, 6);
    if (!rows.length) {
      return {
        text: `I don't have fares matching that filter for ${country.name}. Try removing the price cap or picking a different departure city.`,
        blocks: [],
        suggestions: [`Flights to ${country.name}`, `Plan a trip to ${country.name}`],
      };
    }
    const cheapest = rows[0];
    return {
      text: `Cheapest fare to **${country.name}** ${country.flag} right now is **${inr(cheapest.priceInr)}** on ${cheapest.airline} — ${cheapest.originIata} → ${cheapest.destinationIata}, ${cheapest.stops === 0 ? 'non-stop' : `${cheapest.stops} stop`}, ${Math.round(cheapest.durationMinutes / 60)}h.`,
      blocks: [{ type: 'flights', rows, country }],
      suggestions: [`Hotels in ${country.name}`, `Plan 7 days in ${country.name}`, `What does ${country.name} cost?`],
    };
  },

  [INTENTS.HOTELS](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Best hotels in Bali', 'Cheap stays in Vietnam']);
    const country = getCountry(countryId);
    const style = nlu.entities.style;
    const rows = searchHotels({
      countryId,
      cityId: nlu.entities.cityId,
      maxPrice: nlu.entities.budgetInr || Infinity,
      sort: style === 'Budget' ? 'priceLow' : style === 'Luxury' ? 'rating' : 'recommended',
    }).slice(0, 6);
    return {
      text: rows.length
        ? `${rows.length} of the ${country.hotelCount} properties I hold for **${country.name}** ${country.flag}, ${style === 'Budget' ? 'cheapest first' : style === 'Luxury' ? 'top-rated first' : 'ranked by rating and stars'}.`
        : `No hotels in ${country.name} match that filter — try raising the price cap.`,
      blocks: rows.length ? [{ type: 'hotels', rows, country }] : [],
      suggestions: [`Flights to ${country.name}`, `Plan a trip to ${country.name}`, `Things to do in ${country.name}`],
    };
  },

  [INTENTS.FOOD](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Top 10 food in Thailand', 'What to eat in Vietnam']);
    const country = getCountry(countryId);
    const n = nlu.entities.topN || 10;
    const list = FOOD_NOTES[countryId];
    const foodSpots = getAttractionsOf(countryId).filter((a) => ['Food', 'Market'].includes(a.category));
    if (list) {
      return {
        text: `Top ${Math.min(n, list.length)} things to eat in **${country.name}** ${country.flag}:\n\n${list
          .slice(0, n)
          .map((d, i) => `${i + 1}. ${d}`)
          .join('\n')}`,
        blocks: foodSpots.length ? [{ type: 'attractions', rows: foodSpots, country, title: 'Where to eat' }] : [],
        suggestions: [`Plan a food trip to ${country.name}`, `Best time to visit ${country.name}`, `Hotels in ${country.name}`],
      };
    }
    return {
      text: `I don't hold a dish-by-dish list for ${country.name}, but here's the practical version:\n\n${bullet(GENERIC_FOOD)}\n\nDaily food budget runs about ${inr(Math.round(country.dailyBudgetStandardInr * 0.26 * 3))} per person at a standard pace.`,
      blocks: foodSpots.length ? [{ type: 'attractions', rows: foodSpots, country, title: 'Food stops in the dataset' }] : [],
      suggestions: [`Plan a trip to ${country.name}`, `Things to do in ${country.name}`],
    };
  },

  [INTENTS.ATTRACTIONS](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Things to do in Japan', 'Top 10 sights in Italy']);
    const country = getCountry(countryId);
    const n = nlu.entities.topN || 8;
    let rows = getAttractionsOf(countryId);
    if (nlu.entities.cityId) {
      const local = rows.filter((a) => a.cityId === nlu.entities.cityId);
      if (local.length) rows = local;
    }
    rows = [...rows].sort((a, b) => b.rating - a.rating).slice(0, n);
    return {
      text: `Top ${rows.length} experiences in **${country.name}** ${country.flag}, ranked by rating:`,
      blocks: [{ type: 'attractions', rows, country }],
      suggestions: [`Plan a trip to ${country.name}`, `Best time to visit ${country.name}`, `What does ${country.name} cost?`],
    };
  },

  [INTENTS.PACKING](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Packing list for Iceland', 'What to pack for a safari']);
    const list = buildPackingList({
      countryId,
      cityId: nlu.entities.cityId,
      month: nlu.entities.month,
      days: nlu.entities.days || 6,
      interests: nlu.entities.interests,
    });
    const country = getCountry(countryId);
    return {
      text: `Packing list for **${country.name}** ${country.flag}${list.city ? ` (${list.city.name})` : ''} in ${MONTH_FULL[list.month - 1]} — ${list.total} items, ${list.essentials} of them essential.${
        list.weather ? ` Expect around ${list.weather.avgHighC}°C by day, ${list.weather.avgLowC}°C at night and ${list.weather.rainfallMm}mm of rain.` : ''
      }`,
      blocks: [{ type: 'packing', list }],
      suggestions: [`Plan a trip to ${country.name}`, `Weather in ${country.name}`, `Visa rules for ${country.name}`],
    };
  },

  [INTENTS.VISA](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Visa for Japan', 'Do I need a visa for Thailand?']);
    const country = getCountry(countryId);
    const visa = getVisa(countryId);
    if (!visa) return needCountry();
    return {
      text: `**${country.name}** ${country.flag} — ${visa.visaType}.\n\n${bullet([
        `Apply via: ${visa.applyVia}`,
        `Processing: ${visa.processingDays === 0 ? 'issued on arrival' : `about ${visa.processingDays} days`}`,
        `Fee: ${visa.feeInr === 0 ? 'free' : inr(visa.feeInr)} per person`,
        `Maximum stay: ${visa.maxStayDays === 0 ? 'n/a' : `${visa.maxStayDays} days`}`,
        `Passport validity: ${visa.passportValidityMonths} months beyond travel`,
        visa.onwardTicketRequired ? 'Onward or return ticket required at immigration' : 'No onward-ticket requirement recorded',
      ])}\n\n${visa.notes}`,
      blocks: [{ type: 'visa', visa, country }],
      suggestions: [`Plan a trip to ${country.name}`, `Currency in ${country.name}`, `Is ${country.name} safe?`],
    };
  },

  [INTENTS.CURRENCY](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Currency in Japan', 'How much is 10000 rupees in Thailand?']);
    const country = getCountry(countryId);
    const currency = currencyByCode.get(country.currencyCode);
    const amount = nlu.entities.budgetInr || 10000;
    const converted = currency && currency.inrPerUnit ? amount / currency.inrPerUnit : amount;
    return {
      text: `**${country.name}** ${country.flag} uses the ${currency ? currency.currencyName : country.currencyCode} (${country.currencyCode}, ${country.currencySymbol}).\n\n${inr(amount)} ≈ **${country.currencySymbol}${num(converted, converted < 100 ? 2 : 0)}** at ₹${country.inrPerUnit} per ${country.currencyCode}.\n\nA standard day on the ground costs about ${inr(country.dailyBudgetStandardInr)} (${country.currencySymbol}${num(country.dailyBudgetStandardInr / (country.inrPerUnit || 1), 0)}).`,
      blocks: [{ type: 'currency', country, currency, amountInr: amount, converted }],
      suggestions: [`What does ${country.name} cost?`, `Plan a trip to ${country.name}`, `Visa for ${country.name}`],
    };
  },

  [INTENTS.SAFETY](nlu, context) {
    const countryId = pickCountryFor(nlu.entities, context);
    if (!countryId) return needCountry(['Is Egypt safe?', 'Safest countries for solo travel']);
    const country = getCountry(countryId);
    const level = country.safetyIndex >= 8.5 ? 'very high' : country.safetyIndex >= 7 ? 'high' : country.safetyIndex >= 6 ? 'moderate' : 'mixed';
    return {
      text: `**${country.name}** ${country.flag} scores **${country.safetyIndex}/10** in this dataset — ${level}.\n\n${bullet([
        `Emergency number: ${country.emergencyNumber}`,
        `Plug types ${country.plugTypes} at ${country.voltage}`,
        'Keep digital and paper copies of your passport and insurance',
        'Register your itinerary with someone at home before you fly',
        country.safetyIndex < 6.5 ? 'Avoid unlit streets after dark and use registered taxis or apps only' : 'Standard city precautions are enough in tourist areas',
      ])}\n\nThis is a planning heuristic, not official travel advice — check your government's current advisory before booking.`,
      blocks: [],
      suggestions: [`Plan a trip to ${country.name}`, `Visa for ${country.name}`, `Best time to visit ${country.name}`],
    };
  },

  [INTENTS.COMPARE](nlu, context) {
    const ids = nlu.entities.countries.map((c) => c.id).slice(0, 2);
    if (ids.length < 2) {
      const single = pickCountryFor(nlu.entities, context);
      return {
        text: single
          ? `Name a second destination and I'll put them side by side — for example "${getCountry(single).name} vs Thailand".`
          : 'Give me two destinations to compare, like "Japan vs South Korea".',
        blocks: [],
        suggestions: ['Japan vs South Korea', 'Thailand vs Vietnam', 'Iceland vs Norway'],
      };
    }
    const days = nlu.entities.days || 7;
    const travellers = nlu.entities.travellers || 2;
    const rows = ids.map((id) => {
      const country = getCountry(id);
      const cost = estimateTripCost({ countryId: id, days, travellers, style: 'Standard', origin: context?.origin || '' });
      return { country, cost, cities: getCitiesOf(id).length, attractions: getAttractionsOf(id).length };
    });
    const cheaper = rows[0].cost.total <= rows[1].cost.total ? rows[0] : rows[1];
    return {
      text: `**${rows[0].country.name}** ${rows[0].country.flag} vs **${rows[1].country.name}** ${rows[1].country.flag} over ${days} days for ${travellers}.\n\n${cheaper.country.name} comes in cheaper at ${inr(cheaper.cost.total)}, a difference of ${inr(Math.abs(rows[0].cost.total - rows[1].cost.total))}.`,
      blocks: [{ type: 'compare', rows, days, travellers }],
      suggestions: [`Plan ${days} days in ${rows[0].country.name}`, `Plan ${days} days in ${rows[1].country.name}`, `Best time to visit ${rows[0].country.name}`],
    };
  },

  [INTENTS.UNKNOWN](nlu) {
    const { entities } = nlu;
    if (entities.countryId) return handlers[INTENTS.PLAN_TRIP](nlu, null);
    return {
      text: `I didn't catch a destination in that. I can plan trips, compare countries, cost a budget, tell you the best months, build packing lists, and pull flights, hotels and visa rules for ${datasetSummary.countries} countries.\n\nTry naming a place, or describe the trip you want.`,
      blocks: [],
      suggestions: ['Plan 7 days in Japan', 'Where should I go in November?', 'Beach trip under ₹1 lakh', 'What can you do?'],
    };
  },
};

/**
 * Main entry point.
 * @param {string} message
 * @param {{countryId?:string, origin?:string, travellers?:number, style?:string, startDate?:string}} [context]
 */
export function ask(message, context = {}) {
  const nlu = understand(message);
  const handler = handlers[nlu.intent] || handlers[INTENTS.UNKNOWN];
  let reply;
  try {
    reply = handler(nlu, context);
  } catch (error) {
    reply = {
      text: 'Something went wrong building that answer. Try rephrasing, or name the destination directly.',
      blocks: [],
      suggestions: ['Plan 7 days in Japan', 'What can you do?'],
      error: String(error && error.message ? error.message : error),
    };
  }
  return {
    ...reply,
    intent: nlu.intent,
    confidence: nlu.confidence,
    entities: nlu.entities,
  };
}

/** Contextual prompt chips for the assistant panel. */
export function starterPrompts(context = {}) {
  const country = context.countryId ? getCountry(context.countryId) : null;
  if (country) {
    return [
      `Plan 7 days in ${country.name}`,
      `Best time to visit ${country.name}`,
      `What should I pack for ${country.name}?`,
      `Cheapest flights to ${country.name}`,
    ];
  }
  return [
    'Best time to visit Switzerland',
    'Top 10 food in Thailand',
    'Packing list for Ladakh',
    'Travel tips for Europe',
  ];
}

export { INTENTS };
