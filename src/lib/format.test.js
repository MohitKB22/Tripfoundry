import { describe, expect, it } from 'vitest';
import {
  addDays,
  clamp,
  daysBetween,
  duration,
  formatDate,
  formatDateRange,
  initials,
  inr,
  money,
  num,
  parseDate,
  pct,
  plural,
  relativeDays,
  titleCase,
  toISODate,
} from './format.js';

describe('currency and number formatting', () => {
  it('formats INR in the Indian numbering system', () => {
    expect(inr(245680)).toContain('2,45,680');
    expect(inr(0)).toContain('0');
  });

  it('compacts large amounts', () => {
    expect(inr(150000, { compact: true })).toBe('₹1.5L');
    expect(inr(2500, { compact: true })).toBe('₹2.5K');
    expect(inr(12000000, { compact: true })).toBe('₹1.2Cr');
  });

  it('never throws on bad input', () => {
    for (const bad of [undefined, null, NaN, 'abc', {}, []]) {
      expect(typeof inr(bad)).toBe('string');
      expect(typeof num(bad)).toBe('string');
      expect(typeof pct(bad)).toBe('string');
      expect(typeof money(bad)).toBe('string');
    }
  });
});

describe('date handling', () => {
  it('parses YYYY-MM-DD without timezone drift', () => {
    const d = parseDate('2026-03-01');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(2);
    expect(d.getDate()).toBe(1);
    expect(toISODate(d)).toBe('2026-03-01');
  });

  it('returns null for unparseable input', () => {
    expect(parseDate('not a date')).toBeNull();
    expect(parseDate(null)).toBeNull();
    expect(parseDate(undefined)).toBeNull();
    expect(formatDate('nope')).toBe('—');
    expect(formatDateRange('a', 'b')).toBe('—');
  });

  it('computes day differences and offsets', () => {
    expect(daysBetween('2026-01-01', '2026-01-08')).toBe(7);
    expect(daysBetween('2026-01-08', '2026-01-01')).toBe(-7);
    expect(daysBetween('bad', '2026-01-01')).toBe(0);
    expect(toISODate(addDays('2026-01-30', 3))).toBe('2026-02-02');
    expect(addDays('bad', 3)).toBeNull();
  });

  it('formats dates and ranges', () => {
    expect(formatDate('2026-08-25')).toBe('25 Aug 2026');
    expect(formatDate('2026-08-25', { long: true })).toBe('25 August 2026');
    expect(formatDateRange('2026-08-25', '2026-09-01')).toBe('25 Aug – 01 Sep 2026');
  });

  it('describes relative days', () => {
    expect(relativeDays(toISODate(new Date()))).toBe('Today');
    expect(relativeDays(toISODate(addDays(new Date(), 1)))).toBe('Tomorrow');
    expect(relativeDays(toISODate(addDays(new Date(), 5)))).toBe('in 5 days');
    expect(relativeDays(toISODate(addDays(new Date(), -3)))).toBe('3 days ago');
  });
});

describe('misc helpers', () => {
  it('formats durations', () => {
    expect(duration(0)).toBe('0m');
    expect(duration(45)).toBe('45m');
    expect(duration(60)).toBe('1h');
    expect(duration(165)).toBe('2h 45m');
    expect(duration(-5)).toBe('0m');
    expect(duration('abc')).toBe('0m');
  });

  it('pluralises, title-cases, initials and clamps', () => {
    expect(plural(1, 'night')).toBe('1 night');
    expect(plural(3, 'night')).toBe('3 nights');
    expect(plural(2, 'city', 'cities')).toBe('2 cities');
    expect(titleCase('great barrier reef')).toBe('Great Barrier Reef');
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('')).toBe('');
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp('x', 0, 10)).toBe(0);
  });
});
