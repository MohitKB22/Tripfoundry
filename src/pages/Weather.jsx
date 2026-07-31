import { useMemo, useState } from 'react';
import { CloudSun, Droplets, Sun, Thermometer, Wind } from 'lucide-react';
import { cities, countries, getCitiesOf, getCountry, getForecast, getMonthlyWeather } from '../data/index.js';
import { MONTH_NAMES } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { AreaChart, BarChart, StatCard } from '../components/charts.jsx';
import { ForecastStrip, WeatherIcon } from '../components/weather.jsx';
import { Badge, Button, Card, CardHeader, Field, SearchInput, Select, cx } from '../components/ui.jsx';

export default function Weather() {
  const { upcoming } = useStore();
  const defaultCountry = upcoming[0]?.countryId || 'india';
  const [countryId, setCountryId] = useState(defaultCountry);
  const [cityId, setCityId] = useState(() => getCitiesOf(defaultCountry)[0]?.cityId || '');
  const [compare, setCompare] = useState([]);
  const [query, setQuery] = useState('');

  const cityOptions = useMemo(() => getCitiesOf(countryId), [countryId]);
  const activeCity = cityOptions.find((c) => c.cityId === cityId) || cityOptions[0];
  const country = getCountry(countryId);

  const monthly = useMemo(() => (activeCity ? getMonthlyWeather(activeCity.cityId) : []), [activeCity]);
  const forecast = useMemo(() => (activeCity ? getForecast(activeCity.cityId) : []), [activeCity]);
  const today = forecast[0];

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return cities.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 6);
  }, [query]);

  const comparison = useMemo(
    () =>
      compare
        .map((id) => {
          const city = cities.find((c) => c.cityId === id);
          if (!city) return null;
          return { city, rows: getMonthlyWeather(id) };
        })
        .filter(Boolean),
    [compare],
  );

  const bestMonths = monthly.filter((m) => m.isBestMonth);
  const wettest = monthly.length ? monthly.reduce((a, b) => (b.rainfallMm > a.rainfallMm ? b : a)) : null;
  const hottest = monthly.length ? monthly.reduce((a, b) => (b.avgHighC > a.avgHighC ? b : a)) : null;

  const toggleCompare = (id) =>
    setCompare((cur) => (cur.includes(id) ? cur.filter((c) => c !== id) : [...cur, id].slice(-3)));

  return (
    <>
      <PageHeader
        title="Weather"
        subtitle="Seven-day forecasts and year-round climate for every city in the dataset."
      />

      <Card className="mb-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Country">
            <Select
              value={countryId}
              onChange={(e) => {
                setCountryId(e.target.value);
                setCityId(getCitiesOf(e.target.value)[0]?.cityId || '');
              }}
              options={countries.map((c) => ({ value: c.countryId, label: `${c.flag}  ${c.name}` }))}
            />
          </Field>
          <Field label="City">
            <Select
              value={activeCity?.cityId || ''}
              onChange={(e) => setCityId(e.target.value)}
              options={cityOptions.map((c) => ({ value: c.cityId, label: c.name }))}
            />
          </Field>
          <Field label="Quick search">
            <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery('')} placeholder="Jump to a city…" />
          </Field>
        </div>
        {searchResults.length ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {searchResults.map((c) => (
              <button
                key={c.cityId}
                type="button"
                onClick={() => {
                  setCountryId(c.countryId);
                  setCityId(c.cityId);
                  setQuery('');
                }}
              >
                <Badge tone="brand">
                  {c.name} · {getCountry(c.countryId)?.flag}
                </Badge>
              </button>
            ))}
          </div>
        ) : null}
      </Card>

      {activeCity && today ? (
        <>
          <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] text-slate-500 dark:text-slate-400">
                    {country?.flag} {activeCity.name}, {country?.name}
                  </p>
                  <div className="mt-2 flex items-center gap-4">
                    <WeatherIcon condition={today.condition} className="h-16 w-16" />
                    <div>
                      <p className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {Math.round(today.highC)}°C
                      </p>
                      <p className="text-[13.5px] text-slate-500 dark:text-slate-400">{today.condition}</p>
                      <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                        Low {Math.round(today.lowC)}°C · feels like {Math.round(today.highC + 2)}°C
                      </p>
                    </div>
                  </div>
                </div>
                <Button variant={compare.includes(activeCity.cityId) ? 'secondary' : 'subtle'} size="sm" onClick={() => toggleCompare(activeCity.cityId)}>
                  {compare.includes(activeCity.cityId) ? 'Remove from compare' : 'Add to compare'}
                </Button>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                {[
                  { icon: Droplets, label: 'Rain chance', value: `${today.precipChancePct}%` },
                  { icon: Wind, label: 'Wind', value: `${today.windKph} km/h` },
                  { icon: Sun, label: 'UV index', value: today.uvIndex },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                    <m.icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">{m.label}</p>
                    <p className="text-[14px] font-bold text-slate-900 dark:text-white">{m.value}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="7-day forecast" icon={CloudSun} subtitle={activeCity.name} />
              <div className="px-5 pb-5 pt-4">
                <ForecastStrip forecast={forecast} />
                <div className="mt-5 space-y-1.5">
                  {forecast.map((d) => (
                    <div key={d.dayOffset} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/60">
                      <span className="w-20 shrink-0 text-slate-600 dark:text-slate-400">{d.dayName}</span>
                      <WeatherIcon condition={d.condition} className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1 truncate text-slate-500 dark:text-slate-400">{d.condition}</span>
                      <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">{d.precipChancePct}%</span>
                      <span className="w-16 shrink-0 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                        {Math.round(d.highC)}° / {Math.round(d.lowC)}°
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Best months" value={bestMonths.length} sub={bestMonths.map((m) => m.monthName).join(', ') || '—'} icon={Sun} />
            <StatCard label="Hottest month" value={hottest ? `${Math.round(hottest.avgHighC)}°C` : '—'} sub={hottest?.monthName} icon={Thermometer} iconClass="bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400" />
            <StatCard label="Wettest month" value={wettest ? `${wettest.rainfallMm}mm` : '—'} sub={wettest?.monthName} icon={Droplets} iconClass="bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400" />
            <StatCard label="Comparing" value={compare.length} sub="Up to 3 cities" icon={CloudSun} iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Temperature through the year" subtitle={`${activeCity.name} · average daily high and low`} />
              <div className="px-5 pb-5 pt-4">
                <AreaChart
                  series={[
                    { name: 'High', data: monthly.map((m) => m.avgHighC), color: '#f97316' },
                    { name: 'Low', data: monthly.map((m) => m.avgLowC), color: '#2563eb' },
                  ]}
                  labels={MONTH_NAMES}
                  height={230}
                  format={(v) => `${v}°C`}
                />
              </div>
            </Card>

            <Card>
              <CardHeader title="Rainfall and crowds" subtitle="Green months are the recommended window" />
              <div className="px-5 pb-5 pt-4">
                <BarChart
                  data={monthly.map((m) => ({
                    label: MONTH_NAMES[m.month - 1],
                    value: m.rainfallMm,
                    color: m.isBestMonth ? '#10b981' : m.rainfallMm > 140 ? '#6366f1' : '#94a3b8',
                  }))}
                  height={230}
                  format={(v) => `${v}mm`}
                />
              </div>
            </Card>
          </div>

          <Card className="mt-4 overflow-hidden">
            <CardHeader title="Month-by-month detail" subtitle={activeCity.name} />
            <div className="overflow-x-auto px-5 pb-5 pt-3">
              <table className="w-full min-w-[620px] text-left">
                <thead className="text-[12px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="pb-2 font-semibold">Month</th>
                    <th className="pb-2 font-semibold">High</th>
                    <th className="pb-2 font-semibold">Low</th>
                    <th className="pb-2 font-semibold">Rain</th>
                    <th className="pb-2 font-semibold">Sun</th>
                    <th className="pb-2 font-semibold">Conditions</th>
                    <th className="pb-2 font-semibold">Crowds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {monthly.map((m) => (
                    <tr key={m.month} className={cx(m.isBestMonth && 'bg-emerald-50/50 dark:bg-emerald-500/5')}>
                      <td className="py-2.5 text-[13px] font-medium text-slate-900 dark:text-white">
                        {m.monthName}
                        {m.isBestMonth ? <Badge tone="success" className="ml-2">Best</Badge> : null}
                      </td>
                      <td className="py-2.5 text-[13px] tabular-nums text-slate-700 dark:text-slate-300">{Math.round(m.avgHighC)}°C</td>
                      <td className="py-2.5 text-[13px] tabular-nums text-slate-700 dark:text-slate-300">{Math.round(m.avgLowC)}°C</td>
                      <td className="py-2.5 text-[13px] tabular-nums text-slate-700 dark:text-slate-300">{m.rainfallMm}mm</td>
                      <td className="py-2.5 text-[13px] tabular-nums text-slate-700 dark:text-slate-300">{m.sunshineHours}h</td>
                      <td className="py-2.5 text-[13px] text-slate-600 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <WeatherIcon condition={m.condition} className="h-4 w-4" />
                          {m.condition}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <Badge tone={m.crowdLevel === 'High' ? 'warning' : m.crowdLevel === 'Low' ? 'success' : 'neutral'}>
                          {m.crowdLevel}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {comparison.length > 1 ? (
            <Card className="mt-4">
              <CardHeader title="City comparison" subtitle={comparison.map((c) => c.city.name).join(' vs ')} />
              <div className="px-5 pb-5 pt-4">
                <AreaChart
                  series={comparison.map((c, i) => ({
                    name: c.city.name,
                    data: c.rows.map((r) => r.avgHighC),
                    color: ['#2563eb', '#f97316', '#10b981'][i],
                  }))}
                  labels={MONTH_NAMES}
                  height={240}
                  format={(v) => `${v}°C`}
                />
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
}
