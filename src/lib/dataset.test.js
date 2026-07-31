import { describe, expect, it } from 'vitest';
import {
  airlines,
  attractions,
  cities,
  cityById,
  countries,
  countryById,
  currencies,
  currencyByCode,
  flights,
  getHotelsOf,
  globalSearch,
  hotels,
  offers,
  packingRules,
  searchDestinations,
  searchFlights,
  searchHotels,
  seedDocuments,
  seedExpenses,
  seedTrips,
  visaRules,
  weatherForecast,
  weatherMonthly,
} from '../data/index.js';

describe('dataset shape', () => {
  it('has exactly 40 countries', () => {
    expect(countries).toHaveLength(40);
  });

  it('gives every country exactly 10 hotels', () => {
    for (const country of countries) {
      expect(getHotelsOf(country.countryId), `${country.countryId} hotel count`).toHaveLength(10);
    }
    expect(hotels).toHaveLength(400);
  });

  it('has at least 4 cities per country', () => {
    for (const country of countries) {
      const list = cities.filter((c) => c.countryId === country.countryId);
      expect(list.length, `${country.countryId} city count`).toBeGreaterThanOrEqual(4);
    }
  });

  it('carries the rest of the tables', () => {
    expect(cities.length).toBeGreaterThan(200);
    expect(attractions.length).toBeGreaterThan(300);
    expect(flights.length).toBeGreaterThan(1500);
    expect(airlines).toHaveLength(30);
    expect(currencies.length).toBeGreaterThan(30);
    expect(visaRules).toHaveLength(40);
    expect(offers.length).toBeGreaterThan(30);
    expect(packingRules.length).toBeGreaterThan(30);
    expect(weatherMonthly.length).toBe(cities.length * 12);
    expect(weatherForecast.length).toBe(cities.length * 7);
    expect(seedTrips.length).toBeGreaterThan(0);
    expect(seedExpenses.length).toBeGreaterThan(0);
    expect(seedDocuments.length).toBeGreaterThan(0);
  });
});

describe('referential integrity', () => {
  it('has unique primary keys', () => {
    const unique = (rows, key) => new Set(rows.map((r) => r[key])).size === rows.length;
    expect(unique(countries, 'countryId')).toBe(true);
    expect(unique(cities, 'cityId')).toBe(true);
    expect(unique(hotels, 'hotelId')).toBe(true);
    expect(unique(attractions, 'attractionId')).toBe(true);
    expect(unique(flights, 'flightId')).toBe(true);
    expect(unique(airlines, 'airlineCode')).toBe(true);
    expect(unique(currencies, 'currencyCode')).toBe(true);
  });

  it('resolves every foreign key', () => {
    for (const city of cities) expect(countryById.has(city.countryId)).toBe(true);
    for (const hotel of hotels) {
      expect(countryById.has(hotel.countryId)).toBe(true);
      expect(cityById.has(hotel.cityId)).toBe(true);
    }
    for (const a of attractions) {
      expect(countryById.has(a.countryId)).toBe(true);
      if (a.cityId) expect(cityById.has(a.cityId)).toBe(true);
    }
    for (const f of flights) {
      expect(countryById.has(f.countryId)).toBe(true);
      expect(cityById.has(f.cityId)).toBe(true);
    }
    for (const w of weatherMonthly) expect(cityById.has(w.cityId)).toBe(true);
    for (const v of visaRules) expect(countryById.has(v.countryId)).toBe(true);
    for (const o of offers) expect(countryById.has(o.countryId)).toBe(true);
  });

  it('keeps every country currency in the currency table', () => {
    for (const country of countries) {
      expect(currencyByCode.has(country.currencyCode), country.countryId).toBe(true);
    }
  });
});

describe('value sanity', () => {
  it('has plausible hotel prices, stars and ratings', () => {
    for (const h of hotels) {
      expect(h.pricePerNightInr).toBeGreaterThan(0);
      expect(h.stars).toBeGreaterThanOrEqual(1);
      expect(h.stars).toBeLessThanOrEqual(5);
      expect(h.rating).toBeGreaterThanOrEqual(3);
      expect(h.rating).toBeLessThanOrEqual(5);
      expect(h.amenities.length).toBeGreaterThan(0);
      expect(h.reviewCount).toBeGreaterThan(0);
    }
  });

  it('has plausible flight fares and durations', () => {
    for (const f of flights) {
      expect(f.priceInr).toBeGreaterThan(1000);
      expect(f.durationMinutes).toBeGreaterThan(30);
      expect(f.stops).toBeGreaterThanOrEqual(0);
      expect(f.stops).toBeLessThanOrEqual(2);
      expect(/^\d{2}:\d{2}$/.test(f.departureTime)).toBe(true);
      expect(/^\d{2}:\d{2}$/.test(f.arrivalTime)).toBe(true);
      expect(f.priceBusinessInr).toBeGreaterThan(f.priceInr);
    }
  });

  it('has coherent weather rows', () => {
    for (const w of weatherMonthly) {
      expect(w.month).toBeGreaterThanOrEqual(1);
      expect(w.month).toBeLessThanOrEqual(12);
      expect(w.avgHighC).toBeGreaterThan(w.avgLowC);
      expect(w.rainfallMm).toBeGreaterThanOrEqual(0);
    }
  });

  it('orders daily budgets budget < standard < luxury', () => {
    for (const c of countries) {
      expect(c.dailyBudgetBudgetInr).toBeLessThan(c.dailyBudgetStandardInr);
      expect(c.dailyBudgetStandardInr).toBeLessThan(c.dailyBudgetLuxuryInr);
      expect(c.bestMonths.length).toBeGreaterThan(0);
      expect(c.tags.length).toBeGreaterThan(0);
    }
  });
});

describe('query helpers', () => {
  it('filters hotels by every supported facet', () => {
    expect(searchHotels({ countryId: 'japan' })).toHaveLength(10);
    expect(searchHotels({ countryId: 'japan', minStars: 5 }).every((h) => h.stars === 5)).toBe(true);
    expect(searchHotels({ maxPrice: 5000 }).every((h) => h.pricePerNightInr <= 5000)).toBe(true);
    expect(searchHotels({ categories: ['hostel'] }).every((h) => h.category === 'hostel')).toBe(true);
    expect(searchHotels({ query: 'aman' }).length).toBeGreaterThan(0);
    const sorted = searchHotels({ countryId: 'india', sort: 'priceLow' });
    expect(sorted[0].pricePerNightInr).toBeLessThanOrEqual(sorted[sorted.length - 1].pricePerNightInr);
  });

  it('filters and sorts flights', () => {
    const cheap = searchFlights({ countryId: 'thailand', sort: 'price' });
    expect(cheap.length).toBeGreaterThan(0);
    expect(cheap[0].priceInr).toBeLessThanOrEqual(cheap[cheap.length - 1].priceInr);
    expect(searchFlights({ countryId: 'thailand', maxStops: 0 }).every((f) => f.stops === 0)).toBe(true);
    expect(searchFlights({ origin: 'BOM' }).every((f) => f.originIata === 'BOM')).toBe(true);
  });

  it('filters destinations', () => {
    expect(searchDestinations({ continent: 'Europe' }).every((c) => c.continent === 'Europe')).toBe(true);
    expect(searchDestinations({ tags: ['beach'] }).every((c) => c.tags.includes('beach'))).toBe(true);
    expect(searchDestinations({ month: 12 }).every((c) => c.bestMonths.includes('12'))).toBe(true);
    expect(searchDestinations({ query: 'japan' })[0].countryId).toBe('japan');
  });

  it('searches globally across entities', () => {
    expect(globalSearch('tokyo').length).toBeGreaterThan(0);
    expect(globalSearch('a')).toHaveLength(0);
    expect(globalSearch('').length).toBe(0);
    const results = globalSearch('maldives');
    expect(results.some((r) => r.type === 'Country')).toBe(true);
  });
});
