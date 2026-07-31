/**
 * Dataset access layer.
 *
 * The CSV files in /data are the source of truth. `dataset.generated.js` is
 * compiled from them by `npm run data:build`. This module adds indexes and
 * query helpers on top so no page ever scans a raw array in a render pass.
 */
import {
  airlines,
  attractions,
  cities,
  countries,
  currencies,
  datasetMeta,
  flights,
  hotels,
  offers,
  packingRules,
  seedDocuments,
  seedExpenses,
  seedTrips,
  visaRules,
  weatherForecast,
  weatherMonthly,
} from './dataset.generated.js';

export {
  airlines,
  attractions,
  cities,
  countries,
  currencies,
  datasetMeta,
  flights,
  hotels,
  offers,
  packingRules,
  seedDocuments,
  seedExpenses,
  seedTrips,
  visaRules,
  weatherForecast,
  weatherMonthly,
};

// --------------------------------------------------------------------------- //
// Indexes — built once at module load
// --------------------------------------------------------------------------- //
function groupBy(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const k = row[key];
    let bucket = map.get(k);
    if (!bucket) {
      bucket = [];
      map.set(k, bucket);
    }
    bucket.push(row);
  }
  return map;
}

function indexBy(rows, key) {
  const map = new Map();
  for (const row of rows) map.set(row[key], row);
  return map;
}

export const countryById = indexBy(countries, 'countryId');
export const cityById = indexBy(cities, 'cityId');
export const hotelById = indexBy(hotels, 'hotelId');
export const attractionById = indexBy(attractions, 'attractionId');
export const flightById = indexBy(flights, 'flightId');
export const airlineByCode = indexBy(airlines, 'airlineCode');
export const currencyByCode = indexBy(currencies, 'currencyCode');
export const visaByCountry = indexBy(visaRules, 'countryId');

export const citiesByCountry = groupBy(cities, 'countryId');
export const hotelsByCountry = groupBy(hotels, 'countryId');
export const hotelsByCity = groupBy(hotels, 'cityId');
export const attractionsByCountry = groupBy(attractions, 'countryId');
export const attractionsByCity = groupBy(attractions, 'cityId');
export const flightsByCountry = groupBy(flights, 'countryId');
export const offersByCountry = groupBy(offers, 'countryId');
export const forecastByCity = groupBy(weatherForecast, 'cityId');
export const monthlyWeatherByCity = groupBy(weatherMonthly, 'cityId');

/** Every distinct tag across countries and cities, with usage counts. */
export const allTags = (() => {
  const counts = new Map();
  for (const row of countries) for (const t of row.tags) counts.set(t, (counts.get(t) || 0) + 1);
  for (const row of cities) for (const t of row.tags) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => ({ tag, count }));
})();

export const continents = [...new Set(countries.map((c) => c.continent))].sort();

export const originAirports = (() => {
  const map = new Map();
  for (const f of flights) map.set(f.originIata, f.originCity);
  return [...map.entries()].map(([iata, city]) => ({ iata, city })).sort((a, b) => a.city.localeCompare(b.city));
})();

// --------------------------------------------------------------------------- //
// Query helpers
// --------------------------------------------------------------------------- //
export function getCountry(id) {
  return countryById.get(id) || null;
}

export function getCity(id) {
  return cityById.get(id) || null;
}

export function getCitiesOf(countryId) {
  return citiesByCountry.get(countryId) || [];
}

export function getHotelsOf(countryId) {
  return hotelsByCountry.get(countryId) || [];
}

export function getHotelsInCity(cityId) {
  return hotelsByCity.get(cityId) || [];
}

export function getAttractionsOf(countryId) {
  return attractionsByCountry.get(countryId) || [];
}

export function getAttractionsInCity(cityId) {
  return attractionsByCity.get(cityId) || [];
}

export function getForecast(cityId) {
  return forecastByCity.get(cityId) || [];
}

export function getMonthlyWeather(cityId) {
  return monthlyWeatherByCity.get(cityId) || [];
}

export function getVisa(countryId) {
  return visaByCountry.get(countryId) || null;
}

export function getOffersOf(countryId) {
  return offersByCountry.get(countryId) || [];
}

/** Primary (first-listed) city of a country — used as the default gateway. */
export function getPrimaryCity(countryId) {
  const list = getCitiesOf(countryId);
  return list.find((c) => c.isPrimary) || list[0] || null;
}

/**
 * Flights matching a search. All filters are optional.
 * @returns {Array} sorted by the requested key
 */
export function searchFlights({
  origin = '',
  countryId = '',
  cityId = '',
  destinationIata = '',
  maxPrice = Infinity,
  maxStops = 9,
  airlineCode = '',
  sort = 'price',
} = {}) {
  let rows = countryId ? flightsByCountry.get(countryId) || [] : flights;
  rows = rows.filter((f) => {
    if (origin && f.originIata !== origin) return false;
    if (cityId && f.cityId !== cityId) return false;
    if (destinationIata && f.destinationIata !== destinationIata) return false;
    if (airlineCode && f.airlineCode !== airlineCode) return false;
    if (f.priceInr > maxPrice) return false;
    if (f.stops > maxStops) return false;
    return true;
  });
  const sorters = {
    price: (a, b) => a.priceInr - b.priceInr,
    duration: (a, b) => a.durationMinutes - b.durationMinutes,
    stops: (a, b) => a.stops - b.stops || a.priceInr - b.priceInr,
    departure: (a, b) => a.departureTime.localeCompare(b.departureTime),
    carbon: (a, b) => a.carbonKg - b.carbonKg,
  };
  return [...rows].sort(sorters[sort] || sorters.price);
}

/** Hotels matching a search. */
export function searchHotels({
  countryId = '',
  cityId = '',
  query = '',
  minStars = 0,
  maxPrice = Infinity,
  minPrice = 0,
  minRating = 0,
  categories = [],
  amenities = [],
  sort = 'recommended',
} = {}) {
  let rows = cityId ? getHotelsInCity(cityId) : countryId ? getHotelsOf(countryId) : hotels;
  const q = query.trim().toLowerCase();
  const catSet = new Set(categories);
  rows = rows.filter((h) => {
    if (h.stars < minStars) return false;
    if (h.pricePerNightInr > maxPrice || h.pricePerNightInr < minPrice) return false;
    if (h.rating < minRating) return false;
    if (catSet.size && !catSet.has(h.category)) return false;
    if (amenities.length && !amenities.every((a) => h.amenities.includes(a))) return false;
    if (q && !`${h.name} ${h.city} ${h.category}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const sorters = {
    recommended: (a, b) => b.rating * 100 + b.stars * 5 - (a.rating * 100 + a.stars * 5),
    priceLow: (a, b) => a.pricePerNightInr - b.pricePerNightInr,
    priceHigh: (a, b) => b.pricePerNightInr - a.pricePerNightInr,
    rating: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount,
    reviews: (a, b) => b.reviewCount - a.reviewCount,
    distance: (a, b) => a.distanceFromCentreKm - b.distanceFromCentreKm,
  };
  return [...rows].sort(sorters[sort] || sorters.recommended);
}

/** Destinations matching filters, ranked. */
export function searchDestinations({
  query = '',
  tags = [],
  continent = '',
  maxDailyBudget = Infinity,
  month = 0,
  minRating = 0,
  sort = 'popularity',
} = {}) {
  const q = query.trim().toLowerCase();
  const rows = countries.filter((c) => {
    if (continent && c.continent !== continent) return false;
    if (c.dailyBudgetStandardInr > maxDailyBudget) return false;
    if (c.rating < minRating) return false;
    if (month && !c.bestMonths.includes(String(month))) return false;
    if (tags.length && !tags.some((t) => c.tags.includes(t))) return false;
    if (q) {
      const hay = `${c.name} ${c.capital} ${c.continent} ${c.tags.join(' ')} ${c.description}`.toLowerCase();
      const cityHit = getCitiesOf(c.countryId).some((city) => city.name.toLowerCase().includes(q));
      if (!hay.includes(q) && !cityHit) return false;
    }
    return true;
  });
  const sorters = {
    popularity: (a, b) => b.popularity - a.popularity,
    rating: (a, b) => b.rating - a.rating,
    budgetLow: (a, b) => a.dailyBudgetStandardInr - b.dailyBudgetStandardInr,
    budgetHigh: (a, b) => b.dailyBudgetStandardInr - a.dailyBudgetStandardInr,
    name: (a, b) => a.name.localeCompare(b.name),
    safety: (a, b) => b.safetyIndex - a.safetyIndex,
  };
  return [...rows].sort(sorters[sort] || sorters.popularity);
}

/** Cheapest flight to a country from any Indian hub — used for price-from labels. */
export function cheapestFlightTo(countryId, origin = '') {
  const rows = flightsByCountry.get(countryId) || [];
  let best = null;
  for (const f of rows) {
    if (origin && f.originIata !== origin) continue;
    if (!best || f.priceInr < best.priceInr) best = f;
  }
  return best;
}

/** Cheapest hotel in a country. */
export function cheapestHotelIn(countryId) {
  const rows = getHotelsOf(countryId);
  return rows.reduce((best, h) => (!best || h.pricePerNightInr < best.pricePerNightInr ? h : best), null);
}

/** Weather row for a city in a given month (1–12). */
export function weatherFor(cityId, month) {
  const rows = getMonthlyWeather(cityId);
  return rows.find((r) => r.month === month) || null;
}

/** Global search across countries, cities, hotels and attractions. */
export function globalSearch(query, limit = 8) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const results = [];

  const push = (type, id, title, subtitle, to, score) => results.push({ type, id, title, subtitle, to, score });

  const score = (text) => {
    const t = text.toLowerCase();
    if (t === q) return 100;
    if (t.startsWith(q)) return 80;
    if (t.includes(q)) return 55;
    return 0;
  };

  for (const c of countries) {
    const s = Math.max(score(c.name), score(c.capital) - 10, c.tags.some((t) => t.includes(q)) ? 35 : 0);
    if (s > 0) push('Country', c.countryId, `${c.flag} ${c.name}`, `${c.continent} · ${c.cityCount} cities`, `/destinations/${c.countryId}`, s + c.popularity / 20);
  }
  for (const c of cities) {
    const s = score(c.name);
    if (s > 0) {
      const country = countryById.get(c.countryId);
      push('City', c.cityId, c.name, `${country ? country.flag : ''} ${country ? country.name : ''}`.trim(), `/destinations/${c.countryId}?city=${encodeURIComponent(c.cityId)}`, s + c.popularity / 25);
    }
  }
  for (const h of hotels) {
    const s = score(h.name);
    if (s > 0) push('Hotel', h.hotelId, h.name, `${h.city} · ${h.stars}★`, `/hotels?q=${encodeURIComponent(h.name)}`, s);
  }
  for (const a of attractions) {
    const s = score(a.name);
    if (s > 0) push('Activity', a.attractionId, a.name, `${a.city} · ${a.category}`, `/destinations/${a.countryId}`, s - 5);
  }

  return results.sort((x, y) => y.score - x.score).slice(0, limit);
}

/** Convert an INR amount into a destination currency. */
export function convertFromInr(amountInr, currencyCode) {
  const c = currencyByCode.get(currencyCode);
  if (!c || !c.inrPerUnit) return { value: amountInr, symbol: '₹', code: 'INR' };
  return { value: amountInr / c.inrPerUnit, symbol: c.symbol, code: c.currencyCode };
}

export const datasetSummary = Object.freeze({
  countries: countries.length,
  cities: cities.length,
  hotels: hotels.length,
  attractions: attractions.length,
  flights: flights.length,
  airlines: airlines.length,
  offers: offers.length,
  weatherRows: weatherMonthly.length + weatherForecast.length,
  currencies: currencies.length,
  generatedAt: datasetMeta.generatedAt,
});
