import { useMemo, useState } from 'react';
import { BarChart3, Globe2, Plane, TrendingUp } from 'lucide-react';
import { continents, countries, getCountry } from '../data/index.js';
import { MONTH_NAMES, inr, num } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { AreaChart, BarChart, ChartLegend, DonutChart, StatCard, WorldMap } from '../components/charts.jsx';
import { Badge, Card, CardHeader, SegmentedControl } from '../components/ui.jsx';

const COLORS = ['#2563eb', '#8b5cf6', '#f97316', '#f59e0b', '#10b981', '#06b6d4', '#ec4899', '#94a3b8'];

export default function Analytics() {
  const { trips, expenses, past, visitedCountries, totalSpent } = useStore();
  const [metric, setMetric] = useState('spend');

  const byYear = useMemo(() => {
    const map = new Map();
    for (const t of trips) {
      const year = t.startDate.slice(0, 4);
      const entry = map.get(year) || { trips: 0, spend: 0, nights: 0 };
      entry.trips += 1;
      entry.nights += t.nights;
      entry.spend += expenses.filter((e) => e.tripId === t.id).reduce((s, e) => s + e.amountInr, 0);
      map.set(year, entry);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [trips, expenses]);

  const byMonth = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => 0);
    const spend = Array.from({ length: 12 }, () => 0);
    for (const t of trips) {
      const m = Number(t.startDate.slice(5, 7)) - 1;
      if (m >= 0 && m < 12) {
        counts[m] += 1;
        spend[m] += expenses.filter((e) => e.tripId === t.id).reduce((s, e) => s + e.amountInr, 0);
      }
    }
    return { counts, spend };
  }, [trips, expenses]);

  const byCategory = useMemo(() => {
    const map = new Map();
    for (const e of expenses) map.set(e.category, (map.get(e.category) || 0) + e.amountInr);
    return [...map.entries()]
      .map(([label, value], i) => ({ key: label, label, value, color: COLORS[i % COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [expenses]);

  const byContinent = useMemo(() => {
    const map = new Map(continents.map((c) => [c, 0]));
    for (const t of trips) {
      const c = getCountry(t.countryId);
      if (c) map.set(c.continent, (map.get(c.continent) || 0) + 1);
    }
    return [...map.entries()]
      .filter(([, v]) => v > 0)
      .map(([label, value], i) => ({ key: label, label, value, color: COLORS[i % COLORS.length] }));
  }, [trips]);

  const byStyle = useMemo(() => {
    const map = new Map();
    for (const t of trips) map.set(t.style, (map.get(t.style) || 0) + 1);
    return [...map.entries()].map(([label, value], i) => ({ key: label, label, value, color: COLORS[i % COLORS.length] }));
  }, [trips]);

  const topDestinations = useMemo(() => {
    const map = new Map();
    for (const t of trips) {
      const entry = map.get(t.countryId) || { trips: 0, spend: 0, nights: 0 };
      entry.trips += 1;
      entry.nights += t.nights;
      entry.spend += expenses.filter((e) => e.tripId === t.id).reduce((s, e) => s + e.amountInr, 0);
      map.set(t.countryId, entry);
    }
    return [...map.entries()]
      .map(([countryId, v]) => ({ country: getCountry(countryId), ...v }))
      .filter((r) => r.country)
      .sort((a, b) => b.spend - a.spend);
  }, [trips, expenses]);

  const pins = useMemo(
    () =>
      topDestinations.map((d, i) => ({
        id: d.country.countryId,
        lat: d.country.latitude,
        lng: d.country.longitude,
        label: `${d.country.name} · ${d.trips} trips · ${inr(d.spend, { compact: true })}`,
        color: COLORS[i % COLORS.length],
      })),
    [topDestinations],
  );

  const avgTripCost = trips.length ? Math.round(totalSpent / trips.length) : 0;
  const totalNights = trips.reduce((s, t) => s + t.nights, 0);
  const worldCoverage = Math.round((visitedCountries.length / countries.length) * 100);
  const avgNightly = totalNights ? Math.round(totalSpent / totalNights) : 0;

  return (
    <>
      <PageHeader
        title="Analytics"
        subtitle="Where your money and your time have actually gone."
        actions={<Badge tone="purple">NEW</Badge>}
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Lifetime spend" value={inr(totalSpent)} sub={`${trips.length} trips`} icon={TrendingUp} />
        <StatCard label="Average per trip" value={inr(avgTripCost)} sub={`${Math.round(totalNights / Math.max(1, trips.length))} nights avg`} icon={BarChart3} iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" />
        <StatCard label="Cost per night" value={inr(avgNightly)} sub={`${totalNights} nights away`} icon={Plane} iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" />
        <StatCard label="World coverage" value={`${worldCoverage}%`} sub={`${visitedCountries.length} of ${countries.length} countries`} icon={Globe2} iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Trend over time"
            subtitle="By trip start year"
            action={
              <SegmentedControl
                size="sm"
                value={metric}
                onChange={setMetric}
                options={[
                  { value: 'spend', label: 'Spend' },
                  { value: 'trips', label: 'Trips' },
                  { value: 'nights', label: 'Nights' },
                ]}
              />
            }
          />
          <div className="px-5 pb-5 pt-4">
            <AreaChart
              series={[
                {
                  name: metric === 'spend' ? 'Spend' : metric === 'trips' ? 'Trips' : 'Nights',
                  data: byYear.map(([, v]) => v[metric]),
                  color: '#2563eb',
                },
              ]}
              labels={byYear.map(([y]) => y)}
              height={220}
              format={(v) => (metric === 'spend' ? inr(v, { compact: true }) : num(v))}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Spending by category" subtitle="Across every recorded expense" />
          <div className="flex flex-col items-center gap-5 px-5 pb-5 pt-4 sm:flex-row">
            <DonutChart data={byCategory} size={172} thickness={24} centerValue={inr(totalSpent, { compact: true })} centerLabel="Total" />
            <ChartLegend data={byCategory} className="w-full min-w-0 flex-1" format={(v) => inr(v, { compact: true })} />
          </div>
        </Card>

        <Card>
          <CardHeader title="When you travel" subtitle="Trips started, by month" />
          <div className="px-5 pb-5 pt-4">
            <BarChart
              data={MONTH_NAMES.map((m, i) => ({
                label: m,
                value: byMonth.counts[i],
                color: byMonth.counts[i] === Math.max(...byMonth.counts) ? '#2563eb' : '#cbd5e1',
              }))}
              height={200}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Where you go" subtitle="Trips by continent" />
          <div className="flex flex-col items-center gap-5 px-5 pb-5 pt-4 sm:flex-row">
            <DonutChart data={byContinent} size={172} thickness={24} centerValue={num(trips.length)} centerLabel="Trips" />
            <ChartLegend data={byContinent} className="w-full min-w-0 flex-1" format={(v) => `${v} trips`} />
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Your travel map" subtitle={`${visitedCountries.length} countries visited, ${past.length} completed trips`} />
          <div className="px-5 pb-5 pt-4">
            <div className="aspect-[12/5] w-full">
              <WorldMap pins={pins} />
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader title="Destinations ranked" subtitle="By total spend" />
          <div className="overflow-x-auto px-5 pb-5 pt-3">
            <table className="w-full min-w-[640px] text-left">
              <thead className="text-[12px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="pb-2 font-semibold">Destination</th>
                  <th className="pb-2 font-semibold">Trips</th>
                  <th className="pb-2 font-semibold">Nights</th>
                  <th className="pb-2 text-right font-semibold">Total spend</th>
                  <th className="pb-2 text-right font-semibold">Per night</th>
                  <th className="pb-2 w-40" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {topDestinations.map((d, i) => {
                  const max = topDestinations[0]?.spend || 1;
                  return (
                    <tr key={d.country.countryId} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2.5 text-[13.5px] font-medium text-slate-900 dark:text-white">
                        {d.country.flag} {d.country.name}
                      </td>
                      <td className="py-2.5 text-[13px] tabular-nums text-slate-600 dark:text-slate-400">{d.trips}</td>
                      <td className="py-2.5 text-[13px] tabular-nums text-slate-600 dark:text-slate-400">{d.nights}</td>
                      <td className="py-2.5 text-right text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                        {inr(d.spend)}
                      </td>
                      <td className="py-2.5 text-right text-[13px] tabular-nums text-slate-600 dark:text-slate-400">
                        {inr(Math.round(d.spend / Math.max(1, d.nights)))}
                      </td>
                      <td className="py-2.5 pl-4">
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className="h-full rounded-full" style={{ width: `${(d.spend / max) * 100}%`, background: COLORS[i % COLORS.length] }} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Trip style split" />
          <div className="flex flex-col items-center gap-5 px-5 pb-5 pt-4 sm:flex-row">
            <DonutChart data={byStyle} size={150} thickness={22} centerValue={num(trips.length)} centerLabel="Trips" />
            <ChartLegend data={byStyle} className="w-full min-w-0 flex-1" format={(v) => `${v}`} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Spend by month" subtitle="Seasonality of your travel budget" />
          <div className="px-5 pb-5 pt-4">
            <BarChart
              data={MONTH_NAMES.map((m, i) => ({ label: m, value: byMonth.spend[i] }))}
              height={200}
              format={(v) => inr(v, { compact: true })}
            />
          </div>
        </Card>
      </div>
    </>
  );
}
