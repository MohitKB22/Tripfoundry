import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Briefcase,
  Globe2,
  Plus,
  Send,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { countries, getForecast, getPrimaryCity } from '../data/index.js';
import { ask, starterPrompts } from '../lib/ai/engine.js';
import { formatDate, inr, num, relativeDays } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ActivityFeedItem, TripCard } from '../components/cards.jsx';
import { ChartLegend, DonutChart, StatCard, WorldMap } from '../components/charts.jsx';
import { ForecastStrip, WeatherIcon } from '../components/weather.jsx';
import { Badge, Button, Card, CardHeader, EmptyState, SegmentedControl } from '../components/ui.jsx';

const CATEGORY_COLORS = {
  Flights: '#2563eb',
  Hotels: '#8b5cf6',
  Activities: '#f97316',
  Food: '#f59e0b',
  Transport: '#10b981',
  'Visa & insurance': '#06b6d4',
  Miscellaneous: '#94a3b8',
};

function AssistantPanel() {
  const [input, setInput] = useState('');
  const [reply, setReply] = useState(null);
  const navigate = useNavigate();
  const prompts = starterPrompts();

  const submit = (text) => {
    const message = String(text ?? input).trim();
    if (!message) return;
    setReply(ask(message));
    setInput('');
  };

  return (
    <Card className="flex flex-col">
      <CardHeader
        title="AI Assistant"
        icon={Sparkles}
        action={
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Online
          </span>
        }
      />
      <div className="space-y-3 px-5 pb-5 pt-4">
        <div className="rounded-xl rounded-tl-sm bg-slate-100 px-3.5 py-3 text-[13px] leading-relaxed text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          Hi. I&apos;m your AI travel assistant — ask me anything about planning, budgets or destinations.
        </div>

        {reply ? (
          <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 px-3.5 py-3 text-[13px] leading-relaxed text-slate-700 scroll-thin dark:border-slate-700 dark:text-slate-300">
            {reply.text.split('\n').map((line, i) => (
              <p key={i} className={i ? 'mt-1.5' : ''}>
                {line.replace(/\*\*/g, '')}
              </p>
            ))}
            <Button
              size="sm"
              variant="subtle"
              className="mt-3"
              onClick={() => navigate('/assistant')}
              iconRight={ArrowUpRight}
            >
              Continue in Assistant
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {prompts.map((p, i) => (
              <button
                key={p}
                type="button"
                onClick={() => submit(p)}
                className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-left text-[13px] text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50/50 dark:border-slate-700 dark:text-slate-300 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/10"
              >
                <span aria-hidden="true">{['☀️', '🍜', '🎒', '💡'][i % 4]}</span>
                <span className="min-w-0 flex-1 truncate">{p}</span>
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="relative"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask me anything…"
            aria-label="Ask the assistant"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            aria-label="Send"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-brand-600 p-2 text-white transition-colors hover:bg-brand-700"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { trips, upcoming, past, expenses, activity, visitedCountries, totalSpent } = useStore();
  const [spendRange, setSpendRange] = useState('year');
  const [mapScope, setMapScope] = useState('month');

  const spendData = useMemo(() => {
    const cutoff = spendRange === 'year' ? '2026-01-01' : spendRange === 'quarter' ? '2026-04-01' : '2020-01-01';
    const rows = expenses.filter((e) => (spendRange === 'all' ? true : e.date >= cutoff));
    const byCategory = new Map();
    for (const e of rows) byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amountInr);
    const list = [...byCategory.entries()]
      .map(([label, value]) => ({ key: label, label, value, color: CATEGORY_COLORS[label] || '#94a3b8' }))
      .sort((a, b) => b.value - a.value);
    const total = list.reduce((s, d) => s + d.value, 0);
    return { list, total };
  }, [expenses, spendRange]);

  const popular = useMemo(() => {
    const scope = mapScope === 'month' ? 6 : 5;
    return [...countries]
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, scope)
      .map((c, i) => ({
        id: c.countryId,
        lat: c.latitude,
        lng: c.longitude,
        label: `${c.name} · ${Math.round(c.popularity * 1.6)} trips`,
        country: c,
        trips: Math.round(c.popularity * (mapScope === 'month' ? 1.6 : 12)),
        color: ['#2563eb', '#3b82f6', '#f97316', '#f59e0b', '#f59e0b', '#10b981'][i % 6],
      }));
  }, [mapScope]);

  const [activePin, setActivePin] = useState('');

  const nextTrip = upcoming[0];
  const weatherCity = nextTrip ? getPrimaryCity(nextTrip.countryId) : getPrimaryCity('india');
  const forecast = weatherCity ? getForecast(weatherCity.cityId) : [];
  const today = forecast[0];

  const avgPerTrip = trips.length ? Math.round(totalSpent / trips.length) : 0;
  const totalBudget = trips.reduce((s, t) => s + t.budgetInr, 0);
  const budgetDelta = totalBudget ? Math.round(((totalSpent - totalBudget) / totalBudget) * 100) : 0;

  const feed = useMemo(() => {
    const fromActivity = activity.map((a) => ({
      id: a.id,
      kind: a.kind,
      title: a.title,
      detail: a.detail,
      to: a.to,
      when: relativeDays(a.at.slice(0, 10)),
    }));
    const seeded = [
      { id: 's1', kind: 'trip', title: `Trip to ${upcoming[0]?.city || 'Goa'}, ${upcoming[0]?.country || 'India'}`, detail: 'Itinerary created', to: upcoming[0] ? `/trips/${upcoming[0].id}` : '/trips', when: '10m ago' },
      { id: 's2', kind: 'document', title: `Hotel booked in ${upcoming[1]?.city || 'Manali'}`, detail: upcoming[1]?.hotelName || 'The Himalayan', to: '/hotels', when: '2h ago' },
      { id: 's3', kind: 'trip', title: 'Flight booked to Dubai', detail: 'IndiGo 6E 123', to: '/flights', when: 'Yesterday' },
      { id: 's4', kind: 'budget', title: 'Budget updated', detail: 'Switzerland trip', to: '/budget', when: '2 days ago' },
      { id: 's5', kind: 'saved', title: 'Added new destination', detail: 'Tokyo, Japan', to: '/saved', when: '3 days ago' },
    ];
    return [...fromActivity, ...seeded].slice(0, 5);
  }, [activity, upcoming]);

  return (
    <>
      <PageHeader
        title="Welcome ✈️"
        subtitle="Here's what's happening with your travel plans today."
        actions={
          <Button as={Link} to="/planner" icon={Plus}>
            Plan New Trip
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Upcoming Trips"
              value={num(upcoming.length)}
              sub={nextTrip ? `Next: ${nextTrip.city}, ${nextTrip.country}` : 'Nothing booked yet'}
              delta={nextTrip ? relativeDays(nextTrip.startDate) : undefined}
              deltaTone="up"
              icon={Briefcase}
              iconClass="bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400"
            />
            <StatCard
              label="Total Trips"
              value={num(trips.length)}
              sub="All time"
              delta={`↗ ${Math.max(0, Math.round((past.length / Math.max(1, trips.length)) * 100))}%`}
              deltaTone="up"
              icon={Wallet}
              iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
            />
            <StatCard
              label="Total Spent"
              value={inr(totalSpent)}
              sub="All time"
              delta={`${budgetDelta > 0 ? '↗' : '↘'} ${Math.abs(budgetDelta)}%`}
              deltaTone={budgetDelta > 0 ? 'down' : 'up'}
              icon={Wallet}
              iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400"
            />
            <StatCard
              label="Visited Countries"
              value={num(visitedCountries.length)}
              sub="Keep exploring!"
              delta={`↑ ${Math.max(1, Math.round(visitedCountries.length / 4))}`}
              deltaTone="up"
              icon={Globe2}
              iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400"
            />
          </div>

          {/* Map + spending */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Popular Destinations"
                action={
                  <SegmentedControl
                    size="sm"
                    value={mapScope}
                    onChange={setMapScope}
                    options={[
                      { value: 'month', label: 'This Month' },
                      { value: 'year', label: 'This Year' },
                    ]}
                  />
                }
              />
              <div className="px-5 pb-2 pt-3">
                <div className="aspect-[12/5] w-full">
                  <WorldMap pins={popular} onSelect={setActivePin} activeId={activePin} />
                </div>
              </div>
              <ul className="space-y-1 px-5 pb-5">
                {popular.map((p) => (
                  <li key={p.id}>
                    <Link
                      to={`/destinations/${p.id}`}
                      onMouseEnter={() => setActivePin(p.id)}
                      onMouseLeave={() => setActivePin('')}
                      className="flex items-center gap-2.5 rounded-lg px-1 py-1.5 text-[13px] transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
                      <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-300">
                        {getPrimaryCity(p.id)?.name}, {p.country.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">{p.trips} trips</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>

            <Card>
              <CardHeader
                title="Spending Overview"
                action={
                  <SegmentedControl
                    size="sm"
                    value={spendRange}
                    onChange={setSpendRange}
                    options={[
                      { value: 'year', label: 'This Year' },
                      { value: 'all', label: 'All Time' },
                    ]}
                  />
                }
              />
              <div className="flex flex-col items-center gap-5 px-5 pb-4 pt-4 sm:flex-row">
                <DonutChart
                  data={spendData.list}
                  size={168}
                  thickness={24}
                  centerValue={inr(spendData.total, { compact: true })}
                  centerLabel="Total"
                />
                <ChartLegend
                  data={spendData.list}
                  className="w-full min-w-0 flex-1"
                  format={(v) => inr(v, { compact: true })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">Average per trip</p>
                  <p className="mt-0.5 text-[15px] font-bold text-slate-900 dark:text-white">{inr(avgPerTrip)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">Budget vs actual</p>
                  <p
                    className={`mt-0.5 flex items-center gap-1 text-[15px] font-bold ${
                      budgetDelta <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {budgetDelta <= 0 ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
                    {budgetDelta > 0 ? '+' : ''}
                    {budgetDelta}%
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* Upcoming + weather */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader
                title="Upcoming Trips"
                action={
                  <Link to="/trips" className="text-[13px] font-medium text-brand-600 hover:underline dark:text-brand-400">
                    View All
                  </Link>
                }
              />
              <div className="px-5 pb-5 pt-4">
                {upcoming.length ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {upcoming.slice(0, 3).map((trip) => (
                      <TripCard key={trip.id} trip={trip} compact />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={Briefcase}
                    title="No upcoming trips"
                    description="Plan your next one and it'll show up here with a full itinerary and budget."
                    action={
                      <Button as={Link} to="/planner" icon={Plus}>
                        Plan a trip
                      </Button>
                    }
                  />
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Weather Overview"
                action={
                  <Link to="/weather" className="text-[13px] font-medium text-brand-600 hover:underline dark:text-brand-400">
                    View Full Forecast
                  </Link>
                }
              />
              <div className="px-5 pb-5 pt-4">
                {weatherCity && today ? (
                  <>
                    <p className="text-[13.5px] font-medium text-slate-700 dark:text-slate-300">
                      {weatherCity.name}, {nextTrip?.country || 'India'}
                    </p>
                    <div className="mt-3 flex items-center gap-4">
                      <WeatherIcon condition={today.condition} className="h-14 w-14" />
                      <div>
                        <p className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                          {Math.round(today.highC)}°C
                        </p>
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">{today.condition}</p>
                        <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                          Feels like {Math.round(today.highC + 3)}°C
                        </p>
                      </div>
                    </div>
                    <ForecastStrip forecast={forecast.slice(1, 6)} className="mt-5 grid-cols-5" />
                    {nextTrip ? (
                      <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
                        For <strong className="text-slate-900 dark:text-white">{nextTrip.title}</strong>, departing{' '}
                        {formatDate(nextTrip.startDate)}.
                      </p>
                    ) : null}
                  </>
                ) : (
                  <EmptyState icon={Star} title="No forecast" description="Add a trip to see its destination weather here." />
                )}
              </div>
            </Card>
          </div>
        </div>

        {/* Right rail */}
        <div className="min-w-0 space-y-4">
          <AssistantPanel />

          <Card>
            <CardHeader
              title="Recent Activity"
              action={
                <Link to="/trips" className="text-[13px] font-medium text-brand-600 hover:underline dark:text-brand-400">
                  View All
                </Link>
              }
            />
            <div className="space-y-0.5 px-3 pb-4 pt-3">
              {feed.map((item) => (
                <ActivityFeedItem key={item.id} item={item} />
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Quick actions</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button as={Link} to="/flights" variant="secondary" size="sm">
                Find flights
              </Button>
              <Button as={Link} to="/hotels" variant="secondary" size="sm">
                Find hotels
              </Button>
              <Button as={Link} to="/budget" variant="secondary" size="sm">
                Budget
              </Button>
              <Button as={Link} to="/destinations" variant="secondary" size="sm">
                Explore
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <Badge tone="brand">40 countries</Badge>
              <Badge tone="purple">400 hotels</Badge>
              <Badge tone="success">1,764 fares</Badge>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
