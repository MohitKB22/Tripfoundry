import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plane, RotateCcw, Search } from 'lucide-react';
import { airlines, countries, flightsByCountry, getCitiesOf, originAirports, searchFlights } from '../data/index.js';
import { duration, inr } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { FlightRow } from '../components/cards.jsx';
import { BarChart, StatCard } from '../components/charts.jsx';
import {
  Button,
  Card,
  CardHeader,
  Checkbox,
  EmptyState,
  Field,
  RangeInput,
  Select,
  cx,
  useIncremental,
} from '../components/ui.jsx';

const SORTS = [
  { value: 'price', label: 'Cheapest' },
  { value: 'duration', label: 'Fastest' },
  { value: 'stops', label: 'Fewest stops' },
  { value: 'departure', label: 'Earliest departure' },
  { value: 'carbon', label: 'Lowest emissions' },
];

export default function Flights() {
  const [params] = useSearchParams();
  const { settings } = useStore();

  const [origin, setOrigin] = useState(settings.origin);
  const [countryId, setCountryId] = useState(params.get('country') || 'thailand');
  const [cityId, setCityId] = useState('');
  const [maxStops, setMaxStops] = useState(2);
  const [maxPrice, setMaxPrice] = useState(0);
  const [carriers, setCarriers] = useState([]);
  const [sort, setSort] = useState('price');
  const [showFilters, setShowFilters] = useState(false);

  const cities = useMemo(() => getCitiesOf(countryId), [countryId]);

  const countryFlights = useMemo(() => flightsByCountry.get(countryId) || [], [countryId]);
  const priceBounds = useMemo(() => {
    if (!countryFlights.length) return [0, 100000];
    const prices = countryFlights.map((f) => f.priceInr);
    return [Math.min(...prices), Math.max(...prices)];
  }, [countryFlights]);

  const effectiveMax = maxPrice || priceBounds[1];

  const availableCarriers = useMemo(() => {
    const codes = new Set(countryFlights.map((f) => f.airlineCode));
    return airlines.filter((a) => codes.has(a.airlineCode));
  }, [countryFlights]);

  const results = useMemo(() => {
    let rows = searchFlights({ countryId, cityId, origin, maxStops, maxPrice: effectiveMax, sort });
    if (carriers.length) rows = rows.filter((f) => carriers.includes(f.airlineCode));
    return rows;
  }, [countryId, cityId, origin, maxStops, effectiveMax, carriers, sort]);

  const { visible, hasMore, loadMore, remaining } = useIncremental(results, 10);

  const stats = useMemo(() => {
    if (!results.length) return null;
    const prices = results.map((f) => f.priceInr);
    const durations = results.map((f) => f.durationMinutes);
    return {
      cheapest: Math.min(...prices),
      average: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
      fastest: Math.min(...durations),
      nonStop: results.filter((f) => f.stops === 0).length,
    };
  }, [results]);

  const priceByAirline = useMemo(() => {
    const map = new Map();
    for (const f of results) {
      const current = map.get(f.airline);
      if (!current || f.priceInr < current) map.set(f.airline, f.priceInr);
    }
    return [...map.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => a.value - b.value)
      .slice(0, 8);
  }, [results]);

  const reset = () => {
    setMaxStops(2);
    setMaxPrice(0);
    setCarriers([]);
    setCityId('');
    setSort('price');
  };

  const toggleCarrier = (code) =>
    setCarriers((cur) => (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]));

  return (
    <>
      <PageHeader
        title="Flights"
        subtitle={`${results.length} fares from ${origin} — sourced from the local fares table, no live API needed.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setShowFilters((v) => !v)} className="lg:hidden">
              Filters
            </Button>
            <Select value={sort} onChange={(e) => setSort(e.target.value)} options={SORTS} className="w-48" />
          </>
        }
      />

      <Card className="mb-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="From">
            <Select
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              options={originAirports.map((o) => ({ value: o.iata, label: `${o.city} (${o.iata})` }))}
            />
          </Field>
          <Field label="To (country)">
            <Select
              value={countryId}
              onChange={(e) => {
                setCountryId(e.target.value);
                setCityId('');
                setMaxPrice(0);
                setCarriers([]);
              }}
              options={countries
                .filter((c) => (flightsByCountry.get(c.countryId) || []).length > 0)
                .map((c) => ({ value: c.countryId, label: `${c.flag}  ${c.name}` }))}
            />
          </Field>
          <Field label="Arrival city">
            <Select
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              placeholder="Any gateway"
              options={cities
                .filter((c) => countryFlights.some((f) => f.cityId === c.cityId))
                .map((c) => ({ value: c.cityId, label: c.name }))}
            />
          </Field>
          <div className="flex items-end">
            <Button icon={Search} className="w-full" onClick={() => setSort(sort)}>
              Search fares
            </Button>
          </div>
        </div>
      </Card>

      {stats ? (
        <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Cheapest fare" value={inr(stats.cheapest)} sub="One way, economy" icon={Plane} />
          <StatCard
            label="Average fare"
            value={inr(stats.average)}
            sub={`${results.length} options`}
            icon={Plane}
            iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400"
          />
          <StatCard
            label="Fastest"
            value={duration(stats.fastest)}
            sub="Door to door in the air"
            icon={Plane}
            iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
          />
          <StatCard
            label="Non-stop options"
            value={stats.nonStop}
            sub={stats.nonStop ? 'Available on this route' : 'None on this route'}
            icon={Plane}
            iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
        <Card className={cx('h-fit p-5 lg:sticky lg:top-20', !showFilters && 'hidden lg:block')}>
          <Field label={`Max price — ${inr(effectiveMax)}`}>
            <RangeInput
              min={priceBounds[0]}
              max={priceBounds[1]}
              step={500}
              value={effectiveMax}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
            />
            <div className="flex justify-between text-[11.5px] text-slate-400">
              <span>{inr(priceBounds[0], { compact: true })}</span>
              <span>{inr(priceBounds[1], { compact: true })}</span>
            </div>
          </Field>

          <Field label="Stops" className="mt-5">
            <div className="space-y-0.5">
              {[
                { value: 0, label: 'Non-stop only' },
                { value: 1, label: 'Up to 1 stop' },
                { value: 2, label: 'Any' },
              ].map((opt) => (
                <label key={opt.value} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="radio"
                    name="stops"
                    checked={maxStops === opt.value}
                    onChange={() => setMaxStops(opt.value)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </Field>

          <div className="mt-5">
            <p className="mb-2 text-[13px] font-medium text-slate-700 dark:text-slate-300">Airlines</p>
            <div className="max-h-56 space-y-0.5 overflow-y-auto pr-1 scroll-thin">
              {availableCarriers.map((a) => (
                <Checkbox
                  key={a.airlineCode}
                  checked={carriers.includes(a.airlineCode)}
                  onChange={() => toggleCarrier(a.airlineCode)}
                  label={a.name}
                  count={countryFlights.filter((f) => f.airlineCode === a.airlineCode).length}
                />
              ))}
            </div>
          </div>

          <Button variant="secondary" size="sm" icon={RotateCcw} onClick={reset} className="mt-5 w-full">
            Reset filters
          </Button>
        </Card>

        <div className="min-w-0 space-y-3">
          {results.length ? (
            <>
              {visible.map((f) => (
                <FlightRow key={f.flightId} flight={f} />
              ))}
              {hasMore ? (
                <div className="flex justify-center pt-1">
                  <Button variant="secondary" onClick={loadMore}>
                    Show {Math.min(10, remaining)} more fares
                  </Button>
                </div>
              ) : null}

              {priceByAirline.length > 1 ? (
                <Card className="mt-2">
                  <CardHeader title="Cheapest fare by airline" subtitle="On the current filters" />
                  <div className="px-5 pb-5 pt-4">
                    <BarChart data={priceByAirline} horizontal format={(v) => inr(v, { compact: true })} />
                  </div>
                </Card>
              ) : null}
            </>
          ) : (
            <Card>
              <EmptyState
                icon={Plane}
                title="No fares match those filters"
                description="Raise the price cap, allow more stops, or clear the airline selection."
                action={
                  <Button icon={RotateCcw} onClick={reset}>
                    Reset filters
                  </Button>
                }
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
