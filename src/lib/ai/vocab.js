/**
 * Place vocabulary for the NLU layer.
 *
 * Aliases are derived from the dataset and augmented with the informal names
 * people actually type ("uk", "emirates", "bali", "nyc").
 */
import { cities as cityRows, countries as countryRows } from '../../data/index.js';

export const MONTH_LOOKUP = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

/** Extra names people use that don't appear verbatim in the dataset. */
const COUNTRY_ALIASES = {
  uae: ['uae', 'u.a.e', 'emirates', 'dubai', 'abu dhabi'],
  uk: ['uk', 'u.k', 'britain', 'great britain', 'england', 'scotland', 'united kingdom'],
  usa: ['usa', 'u.s.a', 'us', 'america', 'united states', 'states'],
  southkorea: ['south korea', 'korea', 's korea', 'republic of korea'],
  newzealand: ['new zealand', 'nz', 'aotearoa'],
  southafrica: ['south africa', 'sa', 'rsa'],
  netherlands: ['netherlands', 'holland', 'the netherlands', 'dutch'],
  czechia: ['czechia', 'czech republic', 'czech', 'prague'],
  turkey: ['turkey', 'turkiye', 'türkiye'],
  srilanka: ['sri lanka', 'srilanka', 'ceylon'],
  indonesia: ['indonesia', 'bali', 'java'],
  maldives: ['maldives', 'the maldives'],
  switzerland: ['switzerland', 'swiss', 'the alps'],
  japan: ['japan', 'nippon'],
  thailand: ['thailand', 'siam'],
  vietnam: ['vietnam', 'viet nam'],
  greece: ['greece', 'greek islands', 'hellas'],
  iceland: ['iceland'],
  egypt: ['egypt'],
  peru: ['peru'],
  morocco: ['morocco'],
  kenya: ['kenya'],
  tanzania: ['tanzania', 'zanzibar'],
  nepal: ['nepal'],
  china: ['china', 'prc'],
  india: ['india', 'bharat', 'hindustan'],
  singapore: ['singapore', 'sg'],
  australia: ['australia', 'oz', 'aus'],
  canada: ['canada'],
  mexico: ['mexico'],
  brazil: ['brazil', 'brasil'],
  argentina: ['argentina', 'patagonia'],
  malaysia: ['malaysia'],
  philippines: ['philippines', 'the philippines', 'pinas'],
  france: ['france', 'paris'],
  italy: ['italy', 'italia'],
  spain: ['spain', 'espana', 'españa'],
  germany: ['germany', 'deutschland'],
  portugal: ['portugal'],
  norway: ['norway', 'norge'],
};

const CITY_ALIASES = {
  'usa-new-york-city': ['new york', 'nyc', 'new york city', 'manhattan'],
  'uae-dubai': ['dubai'],
  'india-new-delhi': ['delhi', 'new delhi', 'ncr'],
  'india-manali': ['manali'],
  'india-leh': ['leh', 'ladakh'],
  'india-goa': ['goa'],
  'indonesia-bali-seminyak': ['bali', 'seminyak', 'canggu'],
  'indonesia-ubud': ['ubud'],
  'japan-tokyo': ['tokyo'],
  'japan-kyoto': ['kyoto'],
  'thailand-bangkok': ['bangkok', 'bkk'],
  'uk-london': ['london'],
  'france-paris': ['paris'],
  'italy-rome': ['rome', 'roma'],
  'greece-santorini': ['santorini', 'oia'],
  'turkey-cappadocia': ['cappadocia', 'goreme', 'göreme'],
  'switzerland-zermatt': ['zermatt', 'matterhorn'],
  'peru-machu-picchu': ['machu picchu'],
  'tanzania-serengeti': ['serengeti'],
  'kenya-masai-mara': ['masai mara', 'maasai mara', 'the mara'],
  'nepal-everest-base-camp': ['everest', 'ebc', 'everest base camp'],
  'vietnam-ha-long-bay': ['ha long', 'halong', 'ha long bay'],
  'australia-great-barrier-reef-cairns': ['great barrier reef', 'cairns', 'gbr'],
  'usa-grand-canyon': ['grand canyon'],
  'canada-banff': ['banff', 'lake louise'],
};

/**
 * Aliases that are too short or too ambiguous to match safely on their own.
 * Two-letter aliases are allowed in general (so "uk" resolves) but these
 * specific ones collide with common English words or each other.
 */
const BLOCKED_ALIASES = new Set(['us', 'sa', 'sg', 'oz', 'nz', 'in', 'it', 'id', 'no', 'my', 'l', 'a', 'an']);

function buildAliases(base, extra = []) {
  const set = new Set();
  const add = (value) => {
    const v = String(value || '').toLowerCase().trim();
    if (v.length >= 2 && !BLOCKED_ALIASES.has(v)) set.add(v);
  };
  add(base);
  extra.forEach(add);
  // "Bali (Seminyak)" -> also match "Bali" and "Seminyak"
  const parenthetical = /^(.+?)\s*\((.+?)\)\s*$/.exec(base);
  if (parenthetical) {
    add(parenthetical[1]);
    add(parenthetical[2]);
  }
  // "Guilin & Yangshuo" -> both halves
  if (base.includes('&')) base.split('&').forEach(add);
  return [...set].sort((a, b) => b.length - a.length);
}

export const countries = countryRows.map((c) => ({
  id: c.countryId,
  name: c.name,
  aliases: buildAliases(c.name, COUNTRY_ALIASES[c.countryId] || []),
}));

export const cities = cityRows.map((c) => ({
  id: c.cityId,
  name: c.name,
  countryId: c.countryId,
  aliases: buildAliases(c.name, CITY_ALIASES[c.cityId] || []),
}));
