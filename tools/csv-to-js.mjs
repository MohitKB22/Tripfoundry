/**
 * Compiles the canonical CSV dataset in /data into a single ES module at
 * src/data/dataset.generated.js so the app can import it synchronously with no
 * runtime fetch, no loading states and no network failure modes.
 *
 * Run: npm run data:build
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'dataset.generated.js');

/** Columns that hold a `|`-separated list. */
const LIST_COLUMNS = new Set(['tags', 'best_months', 'amenities']);

/** Columns that are 0/1 flags and should become booleans. */
const BOOL_COLUMNS = new Set([
  'is_primary',
  'free_cancellation',
  'breakfast_included',
  'booking_required',
  'refundable',
  'is_best_month',
  'onward_ticket_required',
  'essential',
  'carry_on_ok',
]);

/** Columns that must stay strings even though they look numeric. */
const STRING_COLUMNS = new Set([
  'country_id',
  'city_id',
  'hotel_id',
  'attraction_id',
  'flight_id',
  'offer_id',
  'trip_id',
  'expense_id',
  'document_id',
  'rule_id',
  'iso2',
  'airline_code',
  'flight_number',
  'origin_iata',
  'destination_iata',
  'currency_code',
  'code',
  'departure_time',
  'arrival_time',
  'check_in',
  'check_out',
  'start_date',
  'end_date',
  'date',
  'valid_until',
  'expiry_date',
  'uploaded_on',
  'voltage',
  'emergency_number',
  'match',
  'timezone',
]);

const FILES = [
  ['countries', 'countries.csv'],
  ['cities', 'cities.csv'],
  ['hotels', 'hotels.csv'],
  ['attractions', 'attractions.csv'],
  ['airlines', 'airlines.csv'],
  ['flights', 'flights.csv'],
  ['weatherMonthly', 'weather_monthly.csv'],
  ['weatherForecast', 'weather_forecast.csv'],
  ['currencies', 'currencies.csv'],
  ['visaRules', 'visa_rules.csv'],
  ['offers', 'offers.csv'],
  ['packingRules', 'packing_rules.csv'],
  ['seedTrips', 'trips.csv'],
  ['seedExpenses', 'expenses.csv'],
  ['seedDocuments', 'documents.csv'],
];

/** RFC-4180 CSV parser: handles quoted fields, embedded commas, quotes and newlines. */
export function parseCsv(text) {
  const src = text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  if (!rows.length) return [];

  const header = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ''))
    .map((r) => {
      const obj = {};
      header.forEach((key, idx) => {
        obj[key] = r[idx] === undefined ? '' : r[idx];
      });
      return obj;
    });
}

/** Converts a raw CSV string cell into a typed JS value. */
function coerce(key, raw) {
  if (LIST_COLUMNS.has(key)) return raw === '' ? [] : raw.split('|');
  if (BOOL_COLUMNS.has(key)) return raw === '1';
  if (STRING_COLUMNS.has(key)) return raw;
  if (raw === '') return '';
  if (/^-?\d+$/.test(raw)) return Number.parseInt(raw, 10);
  if (/^-?\d*\.\d+$/.test(raw)) return Number.parseFloat(raw);
  return raw;
}

function toCamel(key) {
  return key.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

function compile(file) {
  const text = fs.readFileSync(path.join(DATA_DIR, file), 'utf8');
  const raw = parseCsv(text);
  return raw.map((row) => {
    const out = {};
    for (const [key, value] of Object.entries(row)) {
      out[toCamel(key)] = coerce(key, value);
    }
    return out;
  });
}

function main() {
  const parts = [];
  const summary = [];

  parts.push('/**');
  parts.push(' * AUTO-GENERATED — DO NOT EDIT BY HAND.');
  parts.push(' * Source of truth: /data/*.csv');
  parts.push(' * Regenerate with: npm run data:build');
  parts.push(' */');
  parts.push('');

  for (const [name, file] of FILES) {
    const rows = compile(file);
    summary.push(`${name}: ${rows.length}`);
    parts.push(`export const ${name} = ${JSON.stringify(rows)};`);
    parts.push('');
  }

  parts.push('export const datasetMeta = Object.freeze({');
  parts.push(`  generatedAt: ${JSON.stringify(new Date().toISOString().slice(0, 10))},`);
  parts.push('  source: "/data/*.csv",');
  parts.push(
    `  counts: Object.freeze(${JSON.stringify(
      Object.fromEntries(summary.map((s) => s.split(': ').map((v, i) => (i ? Number(v) : v)))),
    )}),`,
  );
  parts.push('});');
  parts.push('');

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, parts.join('\n'), 'utf8');

  const kb = (fs.statSync(OUT_FILE).size / 1024).toFixed(0);
  console.log(`dataset.generated.js written (${kb} KB)`);
  summary.forEach((s) => console.log(`  ${s}`));
}

if (process.argv[1] && process.argv[1].endsWith('csv-to-js.mjs')) {
  main();
}
