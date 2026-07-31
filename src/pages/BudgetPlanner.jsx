import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calculator, Coins, PiggyBank, TrendingDown, Wallet } from 'lucide-react';
import { countries, currencyByCode, getCountry, originAirports } from '../data/index.js';
import { optimiseBudget, TRIP_STYLES } from '../lib/ai/planner.js';
import { inr, num } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { BarChart, ChartLegend, DonutChart, StatCard } from '../components/charts.jsx';
import {
  Badge,
  Card,
  CardHeader,
  Field,
  Input,
  KeyValue,
  ProgressBar,
  RangeInput,
  SegmentedControl,
  Select,
  cx,
} from '../components/ui.jsx';

const COLORS = ['#2563eb', '#8b5cf6', '#f97316', '#f59e0b', '#10b981', '#06b6d4', '#94a3b8'];

export default function BudgetPlanner() {
  const [params] = useSearchParams();
  const { settings, trips, expenses } = useStore();

  const [countryId, setCountryId] = useState(params.get('country') || 'japan');
  const [days, setDays] = useState(Number(params.get('days')) || 7);
  const [travellers, setTravellers] = useState(Number(params.get('travellers')) || settings.defaultTravellers);
  const [budget, setBudget] = useState(200000);
  const [origin, setOrigin] = useState(settings.origin);
  const [style, setStyle] = useState('Standard');

  const country = getCountry(countryId);
  const result = useMemo(
    () => optimiseBudget({ countryId, days, travellers, budgetInr: budget, origin }),
    [countryId, days, travellers, budget, origin],
  );

  const selected = result.options.find((o) => o.style === style) || result.options[1];
  const breakdown = selected.breakdown.map((b, i) => ({ key: b.key, label: b.key, value: b.amount, color: COLORS[i % COLORS.length] }));
  const currency = country ? currencyByCode.get(country.currencyCode) : null;

  const actualByCategory = useMemo(() => {
    const map = new Map();
    for (const e of expenses) map.set(e.category, (map.get(e.category) || 0) + e.amountInr);
    return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  }, [expenses]);

  const plannedTotal = trips.reduce((s, t) => s + t.budgetInr, 0);
  const actualTotal = expenses.reduce((s, e) => s + e.amountInr, 0);
  const variance = plannedTotal ? Math.round(((actualTotal - plannedTotal) / plannedTotal) * 100) : 0;

  const overBudget = selected.total > budget;

  return (
    <>
      <PageHeader
        title="Budget Planner"
        subtitle="Cost any destination three ways, then check it against your real spending history."
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Planned across trips" value={inr(plannedTotal, { compact: true })} sub={`${trips.length} trips`} icon={Wallet} />
        <StatCard label="Actually spent" value={inr(actualTotal, { compact: true })} sub={`${expenses.length} entries`} icon={Coins} iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" />
        <StatCard
          label="Variance"
          value={`${variance > 0 ? '+' : ''}${variance}%`}
          sub={variance <= 0 ? 'Under budget overall' : 'Over budget overall'}
          delta={variance <= 0 ? 'On track' : 'Watch it'}
          deltaTone={variance <= 0 ? 'up' : 'down'}
          icon={TrendingDown}
          iconClass={variance <= 0 ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'}
        />
        <StatCard label="Average per trip" value={inr(trips.length ? Math.round(actualTotal / trips.length) : 0, { compact: true })} sub="Historic" icon={PiggyBank} iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="h-fit p-5 lg:sticky lg:top-20">
          <h2 className="section-title flex items-center gap-2">
            <Calculator className="h-4 w-4 text-brand-600" /> Cost a trip
          </h2>

          <Field label="Destination" className="mt-4">
            <Select
              value={countryId}
              onChange={(e) => setCountryId(e.target.value)}
              options={countries.map((c) => ({ value: c.countryId, label: `${c.flag}  ${c.name}` }))}
            />
          </Field>

          <Field label={`Trip length — ${days} days`} className="mt-4">
            <RangeInput min={2} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} />
          </Field>

          <Field label={`Travellers — ${travellers}`} className="mt-4">
            <RangeInput min={1} max={10} value={travellers} onChange={(e) => setTravellers(Number(e.target.value))} />
          </Field>

          <Field label="Flying from" className="mt-4">
            <Select
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              options={originAirports.map((o) => ({ value: o.iata, label: `${o.city} (${o.iata})` }))}
            />
          </Field>

          <Field label="Your total budget (₹)" className="mt-4">
            <Input type="number" min="10000" step="10000" value={budget} onChange={(e) => setBudget(Number(e.target.value) || 0)} />
          </Field>

          <Field label="Style" className="mt-4">
            <SegmentedControl options={TRIP_STYLES} value={style} onChange={setStyle} className="w-full" />
          </Field>

          <div
            className={cx(
              'mt-5 rounded-xl px-4 py-3 text-[12.5px] leading-relaxed',
              overBudget
                ? 'bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200'
                : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200',
            )}
          >
            {overBudget
              ? `${style} style runs ${inr(selected.total - budget)} over your budget. ${result.recommended.style} fits.`
              : `${style} style leaves ${inr(budget - selected.total)} of headroom.`}
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {result.options.map((o) => (
              <button key={o.style} type="button" onClick={() => setStyle(o.style)} className="text-left">
                <Card
                  className={cx(
                    'h-full p-4 transition-all hover:-translate-y-0.5 hover:shadow-lift',
                    o.style === style && 'ring-2 ring-brand-500',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white">{o.style}</p>
                    {o.style === result.recommended.style ? <Badge tone="brand">Best fit</Badge> : null}
                  </div>
                  <p className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white">{inr(o.total)}</p>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">{inr(o.perPerson)} per person</p>
                  <ProgressBar
                    value={Math.min(100, (o.total / Math.max(1, budget)) * 100)}
                    className="mt-3"
                    tone={o.fits ? 'success' : 'danger'}
                  />
                  <p className="mt-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                    {o.fits ? `${inr(Math.abs(o.deltaInr), { compact: true })} under` : `${inr(Math.abs(o.deltaInr), { compact: true })} over`}
                  </p>
                </Card>
              </button>
            ))}
          </div>

          <Card>
            <CardHeader
              title={`${style} breakdown — ${days} days in ${country?.name}`}
              subtitle={`${travellers} travellers, departing ${origin}`}
            />
            <div className="flex flex-col items-center gap-6 px-5 pb-5 pt-4 lg:flex-row">
              <DonutChart data={breakdown} size={190} thickness={26} centerValue={inr(selected.total, { compact: true })} centerLabel="Total" />
              <ChartLegend data={breakdown} className="w-full min-w-0 flex-1" format={(v) => inr(v)} />
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 px-5 py-4 sm:grid-cols-4 dark:border-slate-800">
              {[
                { label: 'Per person', value: inr(selected.perPerson) },
                { label: 'Per day', value: inr(Math.round(selected.total / days)) },
                { label: 'Per person / day', value: inr(Math.round(selected.total / days / travellers)) },
                { label: 'In local currency', value: currency ? `${country.currencySymbol}${num(selected.total / (currency.inrPerUnit || 1))}` : '—' },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">{s.label}</p>
                  <p className="mt-0.5 truncate text-[14px] font-bold text-slate-900 dark:text-white">{s.value}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Ways to save" subtitle="Applied to the current selection" />
              <ul className="space-y-2.5 px-5 pb-5 pt-4">
                {result.tips.map((tip) => (
                  <li key={tip} className="flex items-start gap-2.5 text-[13px] text-slate-600 dark:text-slate-400">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    {tip}
                  </li>
                ))}
                {country ? (
                  <>
                    <li className="flex items-start gap-2.5 text-[13px] text-slate-600 dark:text-slate-400">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      A budget day in {country.name} costs {inr(country.dailyBudgetBudgetInr)} vs {inr(country.dailyBudgetStandardInr)} standard — a{' '}
                      {Math.round((1 - country.dailyBudgetBudgetInr / country.dailyBudgetStandardInr) * 100)}% saving.
                    </li>
                    <li className="flex items-start gap-2.5 text-[13px] text-slate-600 dark:text-slate-400">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      Travelling outside {country.bestMonths.length} peak months typically cuts accommodation by 20–35%.
                    </li>
                  </>
                ) : null}
              </ul>
            </Card>

            <Card>
              <CardHeader title="Your actual spending" subtitle="Across every recorded trip" />
              <div className="px-5 pb-5 pt-4">
                <BarChart data={actualByCategory} horizontal format={(v) => inr(v, { compact: true })} />
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  <KeyValue label="Total planned" value={inr(plannedTotal)} />
                  <KeyValue label="Total spent" value={inr(actualTotal)} />
                  <KeyValue label="Variance" value={`${variance > 0 ? '+' : ''}${variance}%`} />
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
