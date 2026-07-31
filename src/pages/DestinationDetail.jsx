import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Coins,
  Compass,
  Languages,
  MapPin,
  Plug,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  cheapestFlightTo,
  getAttractionsOf,
  getCitiesOf,
  getCountry,
  getForecast,
  getHotelsOf,
  getMonthlyWeather,
  getOffersOf,
  getVisa,
} from '../data/index.js';
import { estimateTripCost } from '../lib/ai/planner.js';
import { MONTH_NAMES, inr, num } from '../lib/format.js';
import { PageHeader } from '../components/Layout.jsx';
import { AttractionCard, HotelCard, SaveButton } from '../components/cards.jsx';
import { AreaChart, BarChart } from '../components/charts.jsx';
import { ForecastStrip, WeatherIcon } from '../components/weather.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  KeyValue,
  Rating,
  SceneImage,
  Tabs,
  cx,
} from '../components/ui.jsx';

export default function DestinationDetail() {
  const { countryId } = useParams();
  const [params, setParams] = useSearchParams();
  const country = getCountry(countryId);
  const cities = useMemo(() => getCitiesOf(countryId), [countryId]);
  const [activeCityId, setActiveCityId] = useState(() => params.get('city') || cities[0]?.cityId || '');
  const [tab, setTab] = useState('overview');

  const activeCity = cities.find((c) => c.cityId === activeCityId) || cities[0];
  const hotels = useMemo(() => getHotelsOf(countryId), [countryId]);
  const attractions = useMemo(() => getAttractionsOf(countryId), [countryId]);
  const offers = useMemo(() => getOffersOf(countryId), [countryId]);
  const visa = getVisa(countryId);
  const flight = cheapestFlightTo(countryId);
  const monthly = useMemo(() => (activeCity ? getMonthlyWeather(activeCity.cityId) : []), [activeCity]);
  const forecast = useMemo(() => (activeCity ? getForecast(activeCity.cityId) : []), [activeCity]);
  const estimate = useMemo(
    () => (country ? estimateTripCost({ countryId, days: 7, travellers: 2, style: 'Standard' }) : null),
    [country, countryId],
  );

  if (!country) {
    return (
      <Card>
        <EmptyState
          icon={Compass}
          title="Destination not found"
          description={`No country in the dataset has the id “${countryId}”.`}
          action={
            <Button as={Link} to="/destinations">
              Browse destinations
            </Button>
          }
        />
      </Card>
    );
  }

  const cityHotels = activeCity ? hotels.filter((h) => h.cityId === activeCity.cityId) : [];
  const cityAttractions = activeCity ? attractions.filter((a) => a.cityId === activeCity.cityId) : [];

  const selectCity = (id) => {
    setActiveCityId(id);
    setParams({ city: id }, { replace: true });
  };

  const tabs = [
    { value: 'overview', label: 'Overview' },
    { value: 'cities', label: 'Cities', count: cities.length },
    { value: 'hotels', label: 'Hotels', count: hotels.length },
    { value: 'things', label: 'Things to do', count: attractions.length },
    { value: 'weather', label: 'Weather' },
    { value: 'practical', label: 'Practical' },
  ];

  return (
    <>
      <PageHeader
        breadcrumb={
          <>
            <Link to="/destinations" className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200">
              <ArrowLeft className="h-3.5 w-3.5" /> Destinations
            </Link>
            <span>/</span>
            <span>{country.continent}</span>
          </>
        }
        title={`${country.flag} ${country.name}`}
        subtitle={country.description}
        actions={
          <>
            <SaveButton bucket="countries" id={country.countryId} label={country.name} className="h-10 w-10" />
            <Button as={Link} to={`/planner?country=${country.countryId}`} icon={Plus}>
              Plan a trip
            </Button>
          </>
        }
      />

      <div className="mb-4 overflow-hidden rounded-2xl">
        <SceneImage seed={country.countryId} tags={country.tags} className="h-40 sm:h-52" rounded="rounded-2xl" label={country.name} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Rating', value: country.rating.toFixed(1), sub: `${country.continent}`, icon: BadgeCheck },
          { label: 'From (7 days, 2 pax)', value: inr(estimate?.total || 0, { compact: true }), sub: 'incl. flights', icon: Coins },
          { label: 'Cheapest fare', value: flight ? inr(flight.priceInr) : '—', sub: flight ? `${flight.originIata} → ${flight.destinationIata}` : '', icon: MapPin },
          { label: 'Safety index', value: `${country.safetyIndex}/10`, sub: `Emergency ${country.emergencyNumber}`, icon: ShieldCheck },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <s.icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate text-[12px]">{s.label}</span>
            </div>
            <p className="mt-1.5 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">{s.value}</p>
            <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{s.sub}</p>
          </Card>
        ))}
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} className="mb-4" />

      {tab === 'overview' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-4">
            <Card className="p-5">
              <h2 className="section-title">Why go</h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">{country.description}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {country.tags.map((t) => (
                  <Link key={t} to={`/destinations?tag=${t}`}>
                    <Badge tone="brand">{t}</Badge>
                  </Link>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Best months to visit" icon={CalendarDays} subtitle={`Based on ${activeCity?.name || country.capital} climate data`} />
              <div className="px-5 pb-5 pt-4">
                <BarChart
                  data={monthly.map((m) => ({
                    label: MONTH_NAMES[m.month - 1],
                    value: Math.max(1, Math.round(m.avgHighC)),
                    color: m.isBestMonth ? '#10b981' : '#cbd5e1',
                  }))}
                  height={150}
                  format={(v) => `${v}°C`}
                />
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {country.bestMonths.map((m) => (
                    <Badge key={m} tone="success">
                      {MONTH_NAMES[Number(m) - 1]}
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title="Top experiences" subtitle={`${attractions.length} in the dataset`} icon={Sparkles} />
              <div className="grid grid-cols-1 gap-3 px-5 pb-5 pt-4 sm:grid-cols-2">
                {[...attractions]
                  .sort((a, b) => b.rating - a.rating)
                  .slice(0, 6)
                  .map((a) => (
                    <AttractionCard key={a.attractionId} attraction={a} />
                  ))}
              </div>
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="p-5">
              <h3 className="section-title">Trip cost estimate</h3>
              <p className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">7 days · 2 travellers · standard style</p>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {estimate?.breakdown.map((b) => (
                  <KeyValue key={b.key} label={b.key} value={inr(b.amount)} />
                ))}
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-3 dark:border-slate-700">
                <span className="text-[13px] font-semibold text-slate-900 dark:text-white">Total</span>
                <span className="text-lg font-bold text-slate-900 dark:text-white">{inr(estimate?.total || 0)}</span>
              </div>
              <Button as={Link} to={`/planner?country=${country.countryId}`} className="mt-4 w-full">
                Build a full itinerary
              </Button>
            </Card>

            <Card className="p-5">
              <h3 className="section-title">At a glance</h3>
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                <KeyValue label="Capital" value={country.capital} />
                <KeyValue label="Currency" value={`${country.currencyCode} (${country.currencySymbol})`} />
                <KeyValue label="₹1 =" value={`${country.currencySymbol}${(1 / (country.inrPerUnit || 1)).toFixed(2)}`} />
                <KeyValue label="Languages" value={country.languages} />
                <KeyValue label="Timezone" value={country.timezone} />
                <KeyValue label="Plugs" value={`${country.plugTypes} · ${country.voltage}`} />
                <KeyValue label="Visa" value={visa ? visa.visaType : '—'} />
              </div>
            </Card>

            {offers.length ? (
              <Card className="p-5">
                <h3 className="section-title">Live offers</h3>
                <ul className="mt-3 space-y-2.5">
                  {offers.map((o) => (
                    <li key={o.offerId} className="rounded-xl border border-dashed border-brand-200 px-3 py-2.5 dark:border-brand-500/30">
                      <p className="text-[13px] font-medium text-slate-900 dark:text-white">{o.title}</p>
                      <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
                        Code <strong className="font-mono text-brand-600 dark:text-brand-400">{o.code}</strong> · valid to {o.validUntil}
                      </p>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === 'cities' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cities.map((city) => (
            <Card key={city.cityId} hover className="overflow-hidden">
              <SceneImage seed={city.cityId} tags={city.tags} className="h-28" rounded="rounded-none" label={city.name} />
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[14.5px] font-semibold text-slate-900 dark:text-white">{city.name}</p>
                  <Rating value={city.rating} />
                </div>
                <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">{city.tagline}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {city.tags.slice(0, 3).map((t) => (
                    <Badge key={t} tone="neutral">
                      {t}
                    </Badge>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[12.5px] dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">Suggested stay</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{city.avgStayNights} nights</span>
                </div>
                <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => { selectCity(city.cityId); setTab('hotels'); }}>
                  See {hotels.filter((h) => h.cityId === city.cityId).length} hotels
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === 'hotels' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => selectCity('')}>
              <Badge tone={!activeCity || !cityHotels.length ? 'brand' : 'neutral'}>All cities ({hotels.length})</Badge>
            </button>
            {cities.map((c) => (
              <button key={c.cityId} type="button" onClick={() => selectCity(c.cityId)}>
                <Badge tone={activeCityId === c.cityId ? 'brand' : 'neutral'}>
                  {c.name} ({hotels.filter((h) => h.cityId === c.cityId).length})
                </Badge>
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {(cityHotels.length ? cityHotels : hotels).map((h) => (
              <HotelCard key={h.hotelId} hotel={h} layout="row" />
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'things' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(cityAttractions.length ? cityAttractions : attractions).map((a) => (
            <AttractionCard key={a.attractionId} attraction={a} />
          ))}
        </div>
      ) : null}

      {tab === 'weather' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {cities.map((c) => (
              <button key={c.cityId} type="button" onClick={() => selectCity(c.cityId)}>
                <Badge tone={activeCityId === c.cityId ? 'brand' : 'neutral'}>{c.name}</Badge>
              </button>
            ))}
          </div>
          <Card>
            <CardHeader title={`${activeCity?.name} — 7-day forecast`} />
            <div className="px-5 pb-5 pt-4">
              <ForecastStrip forecast={forecast} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Year-round climate" subtitle="Average daily high and low, and monthly rainfall" />
            <div className="px-5 pb-5 pt-4">
              <AreaChart
                series={[
                  { name: 'High °C', data: monthly.map((m) => m.avgHighC), color: '#f97316' },
                  { name: 'Low °C', data: monthly.map((m) => m.avgLowC), color: '#2563eb' },
                ]}
                labels={MONTH_NAMES}
                height={220}
                format={(v) => `${v}°C`}
              />
              <div className="mt-6">
                <BarChart
                  data={monthly.map((m) => ({
                    label: MONTH_NAMES[m.month - 1],
                    value: m.rainfallMm,
                    color: m.rainfallMm > 140 ? '#6366f1' : m.rainfallMm > 70 ? '#38bdf8' : '#a5f3fc',
                  }))}
                  height={140}
                  format={(v) => `${v}mm`}
                />
              </div>
            </div>
          </Card>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {monthly
              .filter((m) => m.isBestMonth)
              .map((m) => (
                <Card key={m.month} className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold text-slate-900 dark:text-white">{m.monthName}</p>
                    <WeatherIcon condition={m.condition} className="h-5 w-5" />
                  </div>
                  <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">{Math.round(m.avgHighC)}°C</p>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {m.rainfallMm}mm · {m.crowdLevel.toLowerCase()} crowds
                  </p>
                </Card>
              ))}
          </div>
        </div>
      ) : null}

      {tab === 'practical' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="section-title flex items-center gap-2">
              <BadgeCheck className="h-4 w-4 text-brand-600" /> Visa & entry
            </h3>
            {visa ? (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                <KeyValue label="Type" value={visa.visaType} />
                <KeyValue label="Apply via" value={visa.applyVia} />
                <KeyValue label="Processing" value={visa.processingDays === 0 ? 'On arrival' : `${visa.processingDays} days`} />
                <KeyValue label="Fee" value={visa.feeInr === 0 ? 'Free' : inr(visa.feeInr)} />
                <KeyValue label="Max stay" value={visa.maxStayDays === 0 ? 'n/a' : `${visa.maxStayDays} days`} />
                <KeyValue label="Passport validity" value={`${visa.passportValidityMonths} months`} />
                <KeyValue label="Onward ticket" value={visa.onwardTicketRequired ? 'Required' : 'Not required'} />
              </div>
            ) : null}
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-relaxed text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              {visa?.notes} Always confirm with the official consulate before booking — rules change.
            </p>
          </Card>

          <Card className="p-5">
            <h3 className="section-title flex items-center gap-2">
              <Coins className="h-4 w-4 text-brand-600" /> Money & daily costs
            </h3>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              <KeyValue label="Currency" value={`${country.currencyCode} · ${country.currencySymbol}`} />
              <KeyValue label="₹1,000 buys" value={`${country.currencySymbol}${num(1000 / (country.inrPerUnit || 1))}`} />
              <KeyValue label="Budget day" value={inr(country.dailyBudgetBudgetInr)} />
              <KeyValue label="Standard day" value={inr(country.dailyBudgetStandardInr)} />
              <KeyValue label="Luxury day" value={inr(country.dailyBudgetLuxuryInr)} />
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="section-title flex items-center gap-2">
              <Plug className="h-4 w-4 text-brand-600" /> Power & connectivity
            </h3>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              <KeyValue label="Plug types" value={country.plugTypes} />
              <KeyValue label="Voltage" value={country.voltage} />
              <KeyValue label="Timezone" value={country.timezone} />
              <KeyValue label="Emergency" value={country.emergencyNumber} />
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="section-title flex items-center gap-2">
              <Languages className="h-4 w-4 text-brand-600" /> Language & safety
            </h3>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              <KeyValue label="Languages" value={country.languages} />
              <KeyValue label="Safety index" value={`${country.safetyIndex} / 10`} />
              <KeyValue label="Traveller rating" value={`${country.rating} / 5`} />
            </div>
            <div className={cx('mt-3 rounded-xl px-3 py-2.5 text-[12.5px] leading-relaxed', country.safetyIndex >= 7.5 ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200')}>
              {country.safetyIndex >= 7.5
                ? 'Standard city precautions are sufficient in tourist areas.'
                : 'Stay alert in crowded areas, use registered transport, and avoid unlit streets after dark.'}
            </div>
          </Card>
        </div>
      ) : null}
    </>
  );
}
