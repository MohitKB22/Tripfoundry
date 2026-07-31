import { describe, expect, it } from 'vitest';
import { INTENTS, understand } from './nlu.js';
import { ask } from './engine.js';
import {
  bestTimeToVisit,
  buildItinerary,
  buildPackingList,
  estimateTripCost,
  optimiseBudget,
  recommendDestinations,
} from './planner.js';
import { countries } from '../../data/index.js';

describe('NLU', () => {
  it('detects intents', () => {
    expect(understand('hello there').intent).toBe(INTENTS.GREETING);
    expect(understand('what can you do').intent).toBe(INTENTS.HELP);
    expect(understand('plan a 7 day trip to japan').intent).toBe(INTENTS.PLAN_TRIP);
    expect(understand('best time to visit switzerland').intent).toBe(INTENTS.BEST_TIME);
    expect(understand('packing list for ladakh').intent).toBe(INTENTS.PACKING);
    expect(understand('do i need a visa for thailand').intent).toBe(INTENTS.VISA);
    expect(understand('cheapest flights to dubai').intent).toBe(INTENTS.FLIGHTS);
    expect(understand('best hotels in bali').intent).toBe(INTENTS.HOTELS);
    expect(understand('top 10 food in thailand').intent).toBe(INTENTS.FOOD);
    expect(understand('japan vs south korea').intent).toBe(INTENTS.COMPARE);
    expect(understand('where should i go in december').intent).toBe(INTENTS.RECOMMEND);
    expect(understand('is egypt safe').intent).toBe(INTENTS.SAFETY);
    expect(understand('currency in vietnam').intent).toBe(INTENTS.CURRENCY);
  });

  it('extracts places, including informal names', () => {
    expect(understand('trip to bali').entities.countryId).toBe('indonesia');
    expect(understand('a week in the uk').entities.countryId).toBe('uk');
    expect(understand('flights to nyc').entities.countryId).toBe('usa');
    expect(understand('holiday in south korea').entities.countryId).toBe('southkorea');
    expect(understand('visiting new zealand').entities.countryId).toBe('newzealand');
    expect(understand('a trip to kyoto').entities.cityId).toBe('japan-kyoto');
  });

  it('extracts duration, party size, month and budget', () => {
    expect(understand('10 days in peru').entities.days).toBe(10);
    expect(understand('two weeks in italy').entities.days).toBe(14);
    expect(understand('trip for 4 people').entities.travellers).toBe(4);
    expect(understand('honeymoon in maldives').entities.travellers).toBe(2);
    expect(understand('solo trip to nepal').entities.travellers).toBe(1);
    expect(understand('somewhere in december').entities.month).toBe(12);
    expect(understand('beach trip under 1.5 lakh').entities.budgetInr).toBe(150000);
    expect(understand('budget of 80k').entities.budgetInr).toBe(80000);
    expect(understand('under ₹50,000').entities.budgetInr).toBe(50000);
  });

  it('extracts interests and style', () => {
    const nlu = understand('luxury beach and diving holiday');
    expect(nlu.entities.interests).toContain('beach');
    expect(nlu.entities.style).toBe('Luxury');
    expect(understand('cheap backpacking trip').entities.style).toBe('Budget');
  });

  it('always returns a confidence between 0 and 1', () => {
    for (const text of ['', 'asdkjhasd', 'plan a trip', 'japan']) {
      const nlu = understand(text);
      expect(nlu.confidence).toBeGreaterThan(0);
      expect(nlu.confidence).toBeLessThanOrEqual(1);
    }
  });
});

describe('planner', () => {
  it('builds a complete itinerary for every country', () => {
    for (const country of countries) {
      const plan = buildItinerary({ countryId: country.countryId, days: 6, travellers: 2, style: 'Standard' });
      expect(plan, country.countryId).toBeTruthy();
      expect(plan.itinerary).toHaveLength(6);
      expect(plan.cities.length).toBeGreaterThan(0);
      expect(plan.cost.total).toBeGreaterThan(0);
      for (const day of plan.itinerary) {
        expect(day.slots.length).toBeGreaterThan(0);
        expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it('is deterministic', () => {
    const args = { countryId: 'italy', days: 8, travellers: 3, style: 'Luxury', startDate: '2026-09-01' };
    expect(JSON.stringify(buildItinerary(args))).toBe(JSON.stringify(buildItinerary(args)));
  });

  it('respects day count bounds', () => {
    expect(buildItinerary({ countryId: 'japan', days: 1 }).itinerary).toHaveLength(1);
    expect(buildItinerary({ countryId: 'japan', days: 40 }).itinerary).toHaveLength(30);
    expect(buildItinerary({ countryId: 'japan', days: 0 }).itinerary.length).toBeGreaterThan(0);
  });

  it('returns null for an unknown country', () => {
    expect(buildItinerary({ countryId: 'atlantis' })).toBeNull();
    expect(bestTimeToVisit('atlantis')).toBeNull();
  });

  it('costs budget < standard < luxury for every country', () => {
    for (const country of countries) {
      const b = estimateTripCost({ countryId: country.countryId, days: 7, travellers: 2, style: 'Budget' }).total;
      const s = estimateTripCost({ countryId: country.countryId, days: 7, travellers: 2, style: 'Standard' }).total;
      const l = estimateTripCost({ countryId: country.countryId, days: 7, travellers: 2, style: 'Luxury' }).total;
      expect(b, country.countryId).toBeLessThan(s);
      expect(s, country.countryId).toBeLessThan(l);
    }
  });

  it('scales cost with party size and trip length', () => {
    const base = estimateTripCost({ countryId: 'spain', days: 5, travellers: 1 }).total;
    expect(estimateTripCost({ countryId: 'spain', days: 5, travellers: 4 }).total).toBeGreaterThan(base);
    expect(estimateTripCost({ countryId: 'spain', days: 12, travellers: 1 }).total).toBeGreaterThan(base);
  });

  it('recommends destinations that honour the constraints', () => {
    const picks = recommendDestinations({ interests: ['beach'], month: 12, limit: 5 });
    expect(picks).toHaveLength(5);
    expect(picks[0].score).toBeGreaterThanOrEqual(picks[4].score);
    for (const p of picks) expect(p.reasons.length).toBeGreaterThan(0);

    const excluded = recommendDestinations({ excludeCountryIds: ['india'], limit: 40 });
    expect(excluded.some((p) => p.country.countryId === 'india')).toBe(false);
  });

  it('optimises a budget and always names a recommendation', () => {
    const tight = optimiseBudget({ countryId: 'switzerland', days: 7, travellers: 2, budgetInr: 50000 });
    expect(tight.recommended).toBeTruthy();
    expect(tight.tips.length).toBeGreaterThan(0);

    const generous = optimiseBudget({ countryId: 'vietnam', days: 7, travellers: 2, budgetInr: 900000 });
    expect(generous.recommended.fits).toBe(true);
  });

  it('builds a climate-aware packing list', () => {
    const iceland = buildPackingList({ countryId: 'iceland', month: 1, days: 7 });
    expect(iceland.total).toBeGreaterThan(8);
    expect(iceland.groups.some((g) => g.category === 'Documents')).toBe(true);

    const maldives = buildPackingList({ countryId: 'maldives', month: 2, days: 5 });
    const items = maldives.groups.flatMap((g) => g.items.map((i) => i.item));
    expect(items.some((i) => /sunscreen|swimwear/i.test(i))).toBe(true);

    expect(buildPackingList({ countryId: 'nowhere' }).total).toBe(0);
  });

  it('reports best months with weather detail', () => {
    const result = bestTimeToVisit('japan');
    expect(result.months.length).toBeGreaterThan(0);
    for (const m of result.months) {
      expect(m.month).toBeGreaterThanOrEqual(1);
      expect(m.month).toBeLessThanOrEqual(12);
      expect(typeof m.name).toBe('string');
    }
  });
});

describe('engine', () => {
  it('always returns a well-formed reply', () => {
    const utterances = [
      '',
      'hello',
      'what can you do',
      'plan 7 days in japan for 2 people',
      'plan a luxury honeymoon in the maldives',
      'where should i go in december under 1 lakh',
      'best time to visit iceland',
      'weather in bali in july',
      'how much for 10 days in peru',
      'cheapest flights to dubai',
      'best hotels in bali under 20000',
      'top 10 food in thailand',
      'things to do in italy',
      'packing list for ladakh in october',
      'visa for turkey',
      'how much is 50000 rupees in vietnam',
      'is egypt safe for solo travel',
      'japan vs south korea',
      'thailand',
      'qwertyuiop nonsense input',
    ];
    for (const text of utterances) {
      const reply = ask(text);
      expect(typeof reply.text, text).toBe('string');
      expect(reply.text.length, text).toBeGreaterThan(0);
      expect(Array.isArray(reply.blocks), text).toBe(true);
      expect(Array.isArray(reply.suggestions), text).toBe(true);
      expect(reply.error, text).toBeUndefined();
    }
  });

  it('produces an itinerary block for planning requests', () => {
    const reply = ask('plan 5 days in vietnam for 2 people');
    expect(reply.intent).toBe(INTENTS.PLAN_TRIP);
    const itinerary = reply.blocks.find((b) => b.type === 'itinerary');
    expect(itinerary).toBeTruthy();
    expect(itinerary.plan.itinerary).toHaveLength(5);
  });

  it('uses conversation context when the message has no place', () => {
    const reply = ask('what should i pack', { countryId: 'iceland' });
    expect(reply.intent).toBe(INTENTS.PACKING);
    expect(reply.text.toLowerCase()).toContain('iceland');
  });

  it('asks for a destination when it cannot infer one', () => {
    const reply = ask('what should i pack');
    expect(reply.text.toLowerCase()).toContain('which destination');
  });

  it('compares two countries', () => {
    const reply = ask('thailand vs vietnam for 7 days');
    expect(reply.intent).toBe(INTENTS.COMPARE);
    const block = reply.blocks.find((b) => b.type === 'compare');
    expect(block.rows).toHaveLength(2);
  });

  it('plans for every country without throwing', () => {
    for (const country of countries) {
      const reply = ask(`plan 6 days in ${country.name}`);
      expect(reply.error, country.name).toBeUndefined();
      expect(reply.text.length).toBeGreaterThan(0);
    }
  });
});
