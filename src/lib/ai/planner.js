/**
 * Deterministic trip-planning engine.
 *
 * Given a destination and constraints it produces a complete, costed,
 * day-by-day itinerary using only the local dataset. Same input always
 * produces the same plan, which makes it testable and makes saved trips stable.
 */
import {
  cheapestFlightTo,
  countries,
  getAttractionsOf,
  getCitiesOf,
  getCountry,
  getHotelsOf,
  getPrimaryCity,
  getVisa,
  packingRules,
  searchFlights,
  searchHotels,
  weatherFor,
} from '../../data/index.js';
import { addDays, daysBetween, MONTH_FULL, toISODate } from '../format.js';

export const TRIP_STYLES = ['Budget', 'Standard', 'Luxury'];
export const PACE_OPTIONS = ['Relaxed', 'Balanced', 'Packed'];

const STYLE_CONFIG = {
  Budget: {
    hotelSort: 'priceLow',
    hotelPick: 0,
    maxStars: 3,
    foodPerDay: 0.16,
    localPerDay: 0.07,
    miscPerDay: 0.05,
    flightSort: 'price',
    activitiesPerDay: { Relaxed: 1, Balanced: 2, Packed: 3 },
  },
  Standard: {
    hotelSort: 'recommended',
    hotelPick: 1,
    maxStars: 4,
    foodPerDay: 0.26,
    localPerDay: 0.12,
    miscPerDay: 0.08,
    flightSort: 'price',
    activitiesPerDay: { Relaxed: 2, Balanced: 3, Packed: 4 },
  },
  Luxury: {
    hotelSort: 'rating',
    hotelPick: 0,
    maxStars: 5,
    foodPerDay: 0.42,
    localPerDay: 0.2,
    miscPerDay: 0.14,
    flightSort: 'duration',
    activitiesPerDay: { Relaxed: 2, Balanced: 3, Packed: 5 },
  },
};

const MEAL_SUGGESTIONS = {
  Budget: ['Street-food breakfast near the hotel', 'Local canteen lunch', 'Night-market dinner'],
  Standard: ['Café breakfast', 'Neighbourhood lunch spot', 'Well-reviewed local dinner'],
  Luxury: ['In-room or hotel breakfast', 'Chef-led tasting lunch', 'Fine-dining dinner (book ahead)'],
};

function stableIndex(seed, length) {
  if (length <= 0) return 0;
  let hash = 2166136261;
  const text = String(seed);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % length;
}

/** Scores how well a country matches a set of interests (0–1). */
export function interestScore(country, interests) {
  if (!interests || !interests.length) return 0.5;
  const tags = new Set(country.tags);
  const cityTags = new Set(getCitiesOf(country.countryId).flatMap((c) => c.tags));
  let hits = 0;
  for (const interest of interests) {
    if (tags.has(interest)) hits += 1;
    else if (cityTags.has(interest)) hits += 0.6;
  }
  return Math.min(1, hits / interests.length);
}

/**
 * Ranks destinations against a traveller brief.
 * @returns {Array<{country, score, reasons, estimateInr, flight}>}
 */
export function recommendDestinations({
  interests = [],
  month = 0,
  days = 6,
  travellers = 2,
  budgetInr = 0,
  origin = '',
  excludeCountryIds = [],
  limit = 6,
} = {}) {
  const exclude = new Set(excludeCountryIds);
  const scored = countries
    .filter((c) => !exclude.has(c.countryId))
    .map((country) => {
      const reasons = [];
      let score = 0;

      const interest = interestScore(country, interests);
      score += interest * 42;
      if (interests.length && interest > 0.4) {
        const matched = interests.filter((i) => country.tags.includes(i));
        if (matched.length) reasons.push(`Strong for ${matched.slice(0, 3).join(', ')}`);
      }

      if (month) {
        const inSeason = country.bestMonths.includes(String(month));
        score += inSeason ? 24 : -14;
        if (inSeason) reasons.push(`${MONTH_FULL[month - 1]} is peak season`);
      }

      score += (country.rating / 5) * 14;
      score += (country.popularity / 100) * 8;
      score += (country.safetyIndex / 10) * 6;

      const estimate = estimateTripCost({ countryId: country.countryId, days, travellers, style: 'Standard', origin });
      if (budgetInr > 0) {
        const ratio = estimate.total / budgetInr;
        if (ratio <= 0.75) {
          score += 18;
          reasons.push('Comfortably inside your budget');
        } else if (ratio <= 1) {
          score += 10;
          reasons.push('Fits your budget');
        } else if (ratio <= 1.25) {
          score -= 8;
        } else {
          score -= 34;
        }
      }

      if (!reasons.length) reasons.push(country.description.split(/[—–-]/)[0].trim() || 'Highly rated by travellers');

      return {
        country,
        score: Math.round(score * 10) / 10,
        reasons: reasons.slice(0, 3),
        estimateInr: estimate.total,
        perPersonInr: estimate.perPerson,
        flight: estimate.flight,
      };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit);
}

/**
 * Picks the hotel that fits the style.
 *
 * Selection works on disjoint price bands within the destination's own price
 * distribution, which guarantees Budget < Standard < Luxury for every country
 * regardless of how skewed that country's inventory is (safari lodges and
 * overwater villas would otherwise dominate the "recommended" ordering).
 */
export function pickHotel({ countryId, cityId = '', style = 'Standard', maxNightly = Infinity }) {
  let pool = cityId ? searchHotels({ countryId, cityId }) : [];
  if (!pool.length) pool = getHotelsOf(countryId);
  if (!pool.length) return null;

  const affordable = pool.filter((h) => h.pricePerNightInr <= maxNightly);
  const source = affordable.length ? affordable : pool;
  const byPrice = [...source].sort((a, b) => a.pricePerNightInr - b.pricePerNightInr);
  const n = byPrice.length;

  const bands = {
    Budget: [0, Math.max(0, Math.floor(n * 0.3))],
    Standard: [Math.min(n - 1, Math.ceil(n * 0.35)), Math.max(0, Math.floor(n * 0.75))],
    Luxury: [Math.min(n - 1, Math.ceil(n * 0.8)), n - 1],
  };
  const [lo, hi] = bands[style] || bands.Standard;
  let band = byPrice.slice(lo, Math.max(lo + 1, hi + 1));

  // Budget travellers still want a private room where one exists in the band.
  if (style === 'Budget') {
    const nonHostel = band.filter((h) => h.category !== 'hostel');
    if (nonHostel.length) band = nonHostel;
  }
  if (!band.length) band = byPrice;

  // Within the band, the best-rated property wins.
  return [...band].sort((a, b) => b.rating - a.rating || b.stars - a.stars)[0];
}

/** Picks the outbound flight matching the style. */
export function pickFlight({ countryId, cityId = '', origin = '', style = 'Standard' }) {
  const config = STYLE_CONFIG[style] || STYLE_CONFIG.Standard;
  const rows = searchFlights({ countryId, cityId, origin, sort: config.flightSort });
  if (rows.length) return rows[0];
  const fallback = searchFlights({ countryId, sort: config.flightSort });
  return fallback[0] || cheapestFlightTo(countryId) || null;
}

/** Fast cost estimate without building a full itinerary. */
export function estimateTripCost({ countryId, days = 6, travellers = 2, style = 'Standard', origin = '' }) {
  const country = getCountry(countryId);
  if (!country) {
    return { total: 0, perPerson: 0, nights: 0, breakdown: [], flight: null, hotel: null };
  }
  const nights = Math.max(1, days - 1);
  const config = STYLE_CONFIG[style] || STYLE_CONFIG.Standard;
  const hotel = pickHotel({ countryId, style });
  const flight = pickFlight({ countryId, origin, style });

  const dailyBase =
    style === 'Budget'
      ? country.dailyBudgetBudgetInr
      : style === 'Luxury'
        ? country.dailyBudgetLuxuryInr
        : country.dailyBudgetStandardInr;

  const rooms = Math.max(1, Math.ceil(travellers / 2));
  const flights = flight ? flight.priceInr * travellers : 0;
  const stay = hotel ? hotel.pricePerNightInr * nights * rooms : dailyBase * nights * rooms * 0.5;
  const food = Math.round(dailyBase * config.foodPerDay * 4 * days * travellers);
  const activities = Math.round(dailyBase * 0.34 * days * travellers);
  const local = Math.round(dailyBase * config.localPerDay * 3 * days * travellers);
  const misc = Math.round(dailyBase * config.miscPerDay * 3 * days * travellers);
  const visa = getVisa(countryId);
  const visaFee = visa ? visa.feeInr * travellers : 0;

  const breakdown = [
    { key: 'Flights', amount: flights },
    { key: 'Hotels', amount: Math.round(stay) },
    { key: 'Activities', amount: activities },
    { key: 'Food', amount: food },
    { key: 'Transport', amount: local },
    { key: 'Visa & insurance', amount: visaFee + Math.round(misc * 0.4) },
    { key: 'Miscellaneous', amount: Math.round(misc * 0.6) },
  ].filter((b) => b.amount > 0);

  const total = breakdown.reduce((sum, b) => sum + b.amount, 0);
  return {
    total,
    perPerson: Math.round(total / Math.max(1, travellers)),
    perDay: Math.round(total / Math.max(1, days)),
    nights,
    breakdown,
    flight,
    hotel,
    country,
  };
}

/**
 * Builds a full day-by-day itinerary.
 *
 * @returns {{days: Array, cost: object, hotel: object, flight: object, ...}}
 */
export function buildItinerary({
  countryId,
  cityId = '',
  startDate = '',
  days = 6,
  travellers = 2,
  style = 'Standard',
  pace = 'Balanced',
  interests = [],
  origin = '',
} = {}) {
  const country = getCountry(countryId);
  if (!country) return null;

  const totalDays = Math.min(30, Math.max(1, Math.round(days) || 6));
  const config = STYLE_CONFIG[style] || STYLE_CONFIG.Standard;
  const perDay = (config.activitiesPerDay[pace] ?? 3);

  const start = startDate ? startDate : toISODate(addDays(new Date(), 21));
  const month = (Number(String(start).slice(5, 7)) || new Date().getMonth() + 1);

  // Choose the cities to cover: the requested city first, then the highest-rated
  // matches for the traveller's interests. Roughly one city per 3 days.
  const allCities = getCitiesOf(countryId);
  const cityCount = Math.max(1, Math.min(allCities.length, Math.ceil(totalDays / 3)));
  const requested = allCities.find((c) => c.cityId === cityId);
  const ranked = allCities
    .filter((c) => !requested || c.cityId !== requested.cityId)
    .map((c) => {
      let s = c.popularity / 10 + c.rating * 4;
      if (interests.length) s += c.tags.filter((t) => interests.includes(t)).length * 9;
      if (c.bestMonths.includes(String(month))) s += 6;
      return { city: c, s };
    })
    .sort((a, b) => b.s - a.s)
    .map((r) => r.city);

  const chosenCities = [requested || getPrimaryCity(countryId) || allCities[0], ...ranked]
    .filter(Boolean)
    .slice(0, cityCount);

  // Distribute nights across the chosen cities.
  const nightsPerCity = chosenCities.map(() => Math.floor(totalDays / chosenCities.length));
  for (let i = 0; i < totalDays - nightsPerCity.reduce((a, b) => a + b, 0); i += 1) {
    nightsPerCity[i % nightsPerCity.length] += 1;
  }

  const attractionPool = getAttractionsOf(countryId);
  const used = new Set();

  const pickActivities = (city, count, dayIndex) => {
    const local = attractionPool.filter((a) => a.cityId === city.cityId && !used.has(a.attractionId));
    const nearby = attractionPool.filter((a) => a.cityId !== city.cityId && !used.has(a.attractionId));
    const scored = [...local, ...nearby]
      .map((a) => {
        let s = a.rating * 12 + (a.cityId === city.cityId ? 40 : 0);
        if (interests.length && interests.some((i) => a.category.toLowerCase().includes(i))) s += 15;
        if (a.ticketPriceInr === 0 && style === 'Budget') s += 8;
        if (style === 'Luxury' && a.ticketPriceInr > 5000) s += 6;
        return { a, s };
      })
      .sort((x, y) => y.s - x.s);

    const out = [];
    for (const { a } of scored) {
      if (out.length >= count) break;
      const hours = out.reduce((sum, x) => sum + x.durationHours, 0);
      if (hours + a.durationHours > (pace === 'Packed' ? 12 : pace === 'Relaxed' ? 6 : 9)) continue;
      out.push(a);
      used.add(a.attractionId);
    }
    if (!out.length && scored.length) {
      out.push(scored[stableIndex(`${city.cityId}-${dayIndex}`, scored.length)].a);
    }
    return out;
  };

  const itinerary = [];
  let dayNumber = 0;
  chosenCities.forEach((city, cityIdx) => {
    const nights = nightsPerCity[cityIdx];
    for (let d = 0; d < nights; d += 1) {
      dayNumber += 1;
      const date = toISODate(addDays(start, dayNumber - 1));
      const isFirst = dayNumber === 1;
      const isLast = dayNumber === totalDays;
      const isArrivalDay = d === 0 && cityIdx > 0;

      const slots = [];
      if (isFirst) {
        slots.push({
          time: '—',
          type: 'transit',
          title: `Arrive in ${city.name}`,
          detail: 'Airport transfer, hotel check-in from 14:00, and a short orientation walk.',
          durationHours: 3,
          costInr: 0,
        });
      } else if (isArrivalDay) {
        slots.push({
          time: 'Morning',
          type: 'transit',
          title: `Travel to ${city.name}`,
          detail: `Move on from ${chosenCities[cityIdx - 1].name}. Allow half a day for the transfer.`,
          durationHours: 4,
          costInr: Math.round(country.dailyBudgetStandardInr * 0.3 * travellers),
        });
      }

      const budgetForDay = Math.max(0, perDay - slots.length);
      const activities = pickActivities(city, budgetForDay, dayNumber);
      const labels = ['Morning', 'Midday', 'Afternoon', 'Evening', 'Night'];
      activities.forEach((a, i) => {
        slots.push({
          time: a.bestTimeOfDay || labels[Math.min(i + (isFirst ? 1 : 0), labels.length - 1)],
          type: 'activity',
          title: a.name,
          detail: a.tip,
          category: a.category,
          durationHours: a.durationHours,
          costInr: a.ticketPriceInr * travellers,
          rating: a.rating,
          bookingRequired: a.bookingRequired,
          attractionId: a.attractionId,
        });
      });

      const meals = MEAL_SUGGESTIONS[style] || MEAL_SUGGESTIONS.Standard;
      slots.push({
        time: 'Evening',
        type: 'meal',
        title: meals[stableIndex(`${city.cityId}-${dayNumber}-meal`, meals.length)],
        detail: `Budget roughly ${Math.round(country.dailyBudgetStandardInr * config.foodPerDay)} per person.`,
        durationHours: 1.5,
        costInr: Math.round(country.dailyBudgetStandardInr * config.foodPerDay * travellers),
      });

      if (isLast) {
        slots.push({
          time: 'Departure',
          type: 'transit',
          title: 'Check out and transfer to the airport',
          detail: 'Leave 3 hours before an international departure.',
          durationHours: 3,
          costInr: 0,
        });
      }

      const weather = weatherFor(city.cityId, month);
      itinerary.push({
        day: dayNumber,
        date,
        city: city.name,
        cityId: city.cityId,
        slots,
        weather,
        dayCostInr: slots.reduce((sum, s) => sum + (s.costInr || 0), 0),
        totalHours: Math.round(slots.reduce((sum, s) => sum + (s.durationHours || 0), 0) * 10) / 10,
      });
    }
  });

  const hotel = pickHotel({ countryId, cityId: chosenCities[0].cityId, style });
  const flight = pickFlight({ countryId, cityId: chosenCities[0].cityId, origin, style });
  const cost = estimateTripCost({ countryId, days: totalDays, travellers, style, origin });
  const visa = getVisa(countryId);
  const weather = weatherFor(chosenCities[0].cityId, month);

  return {
    countryId,
    country,
    cities: chosenCities,
    startDate: start,
    endDate: toISODate(addDays(start, totalDays - 1)),
    days: totalDays,
    nights: Math.max(1, totalDays - 1),
    travellers,
    style,
    pace,
    interests,
    itinerary,
    hotel,
    flight,
    visa,
    weather,
    cost,
    inSeason: country.bestMonths.includes(String(month)),
    month,
    highlights: itinerary
      .flatMap((d) => d.slots)
      .filter((s) => s.type === 'activity')
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 5)
      .map((s) => s.title),
  };
}

/**
 * Redistributes a fixed budget across categories and reports the shortfall or
 * headroom against the real cost of the trip.
 */
export function optimiseBudget({ countryId, days = 6, travellers = 2, budgetInr = 0, origin = '' }) {
  const options = TRIP_STYLES.map((style) => {
    const est = estimateTripCost({ countryId, days, travellers, style, origin });
    return {
      style,
      total: est.total,
      perPerson: est.perPerson,
      breakdown: est.breakdown,
      hotel: est.hotel,
      flight: est.flight,
      fits: budgetInr > 0 ? est.total <= budgetInr : true,
      deltaInr: budgetInr > 0 ? budgetInr - est.total : 0,
    };
  });

  const affordable = options.filter((o) => o.fits);
  const recommended = budgetInr > 0
    ? (affordable.length ? affordable[affordable.length - 1] : options[0])
    : options[1];

  const tips = [];
  if (budgetInr > 0 && !affordable.length) {
    const gap = options[0].total - budgetInr;
    tips.push(`Even a budget trip runs about ${Math.round(gap / 1000)}K over. Consider trimming ${Math.max(1, Math.ceil(gap / (options[0].total / days)))} day(s).`);
    tips.push('Shift dates to the shoulder season — flights and hotels typically drop 20–30%.');
  } else if (budgetInr > 0) {
    tips.push(`${recommended.style} style fits with ${Math.round(recommended.deltaInr / 1000)}K to spare.`);
  }
  tips.push('Book flights 6–8 weeks out; that window is consistently the cheapest.');
  tips.push('Hotels with free cancellation let you rebook if the price drops.');

  return { options, recommended, tips, budgetInr };
}

/**
 * Builds a packing list from the rule table, filtered by destination tags,
 * expected weather and trip length.
 */
export function buildPackingList({ countryId, cityId = '', month = 0, days = 6, interests = [] }) {
  const country = getCountry(countryId);
  if (!country) return { groups: [], essentials: 0, total: 0 };

  const targetCity = cityId ? getCitiesOf(countryId).find((c) => c.cityId === cityId) : getPrimaryCity(countryId);
  const activeMonth = month || Number(country.bestMonths[0]) || new Date().getMonth() + 1;
  const weather = targetCity ? weatherFor(targetCity.cityId, activeMonth) : null;

  const tags = new Set([...country.tags, ...(targetCity ? targetCity.tags : []), ...interests]);
  const seasons = new Set();
  if (weather) {
    if (weather.rainfallMm > 110) seasons.add('monsoon');
    if (weather.avgHighC >= 28) seasons.add('summer');
    if (weather.avgLowC <= 8) seasons.add('winter');
  }

  const picked = packingRules.filter((rule) => {
    if (rule.scope === 'universal') return true;
    if (rule.scope === 'tag') return tags.has(rule.match);
    if (rule.scope === 'season') return seasons.has(rule.match);
    return false;
  });

  // Quantity guidance scales with trip length.
  const clothingMultiplier = Math.min(7, Math.max(3, Math.ceil(days * 0.7)));
  const groups = new Map();
  for (const rule of picked) {
    const bucket = groups.get(rule.category) || [];
    bucket.push({
      id: rule.ruleId,
      item: rule.item,
      essential: rule.essential,
      carryOnOk: rule.carryOnOk,
      note: rule.category === 'Clothing' ? `≈ ${clothingMultiplier} day rotation` : '',
    });
    groups.set(rule.category, bucket);
  }

  const order = ['Documents', 'Money', 'Clothing', 'Footwear', 'Health', 'Electronics', 'Gear', 'Beach', 'Essentials', 'Digital'];
  const sorted = [...groups.entries()]
    .sort((a, b) => {
      const ai = order.indexOf(a[0]);
      const bi = order.indexOf(b[0]);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    })
    .map(([category, items]) => ({
      category,
      items: items.sort((x, y) => Number(y.essential) - Number(x.essential) || x.item.localeCompare(y.item)),
    }));

  return {
    groups: sorted,
    essentials: picked.filter((r) => r.essential).length,
    total: picked.length,
    weather,
    month: activeMonth,
    city: targetCity,
    country,
  };
}

/** Best months to visit, with a reason for each. */
export function bestTimeToVisit(countryId) {
  const country = getCountry(countryId);
  if (!country) return null;
  const city = getPrimaryCity(countryId);
  const months = country.bestMonths.map(Number).filter((m) => m >= 1 && m <= 12);
  const detail = months.map((m) => {
    const w = city ? weatherFor(city.cityId, m) : null;
    return {
      month: m,
      name: MONTH_FULL[m - 1],
      high: w ? w.avgHighC : null,
      low: w ? w.avgLowC : null,
      rainfall: w ? w.rainfallMm : null,
      condition: w ? w.condition : '',
      crowd: w ? w.crowdLevel : 'Medium',
    };
  });
  const avoid = [];
  if (city) {
    for (let m = 1; m <= 12; m += 1) {
      if (months.includes(m)) continue;
      const w = weatherFor(city.cityId, m);
      if (w && (w.rainfallMm > 160 || w.avgHighC > 40 || w.avgHighC < -5)) {
        avoid.push({ month: m, name: MONTH_FULL[m - 1], reason: w.rainfallMm > 160 ? 'Heavy rain' : w.avgHighC > 40 ? 'Extreme heat' : 'Extreme cold' });
      }
    }
  }
  return { country, city, months: detail, avoid: avoid.slice(0, 4) };
}

/** Turns a saved trip record into a re-generated itinerary. */
export function itineraryForTrip(trip) {
  if (!trip) return null;
  return buildItinerary({
    countryId: trip.countryId,
    cityId: trip.cityId,
    startDate: trip.startDate,
    days: Math.max(1, daysBetween(trip.startDate, trip.endDate) + 1),
    travellers: trip.travellers,
    style: trip.style,
    pace: trip.pace || 'Balanced',
    interests: trip.interests || [],
    origin: trip.origin || '',
  });
}
