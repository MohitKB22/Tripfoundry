import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Download, Plus, Printer } from 'lucide-react';
import { itineraryForTrip } from '../lib/ai/planner.js';
import { formatDate, formatDateRange, inr } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { getCountry } from '../data/index.js';
import { PageHeader } from '../components/Layout.jsx';
import { ItineraryDays, PlanSummary } from '../components/itinerary.jsx';
import { Badge, Button, Card, EmptyState, SceneImage, Tabs, cx } from '../components/ui.jsx';

function toPlainText(plan) {
  const lines = [
    `${plan.country.name} — ${plan.days} day itinerary`,
    `${formatDate(plan.startDate)} to ${formatDate(plan.endDate)} · ${plan.travellers} travellers · ${plan.style}`,
    `Route: ${plan.cities.map((c) => c.name).join(' -> ')}`,
    `Estimated total: ${inr(plan.cost.total)} (${inr(plan.cost.perPerson)} per person)`,
    '',
  ];
  for (const day of plan.itinerary) {
    lines.push(`DAY ${day.day} — ${day.city} — ${formatDate(day.date)}`);
    for (const slot of day.slots) {
      lines.push(`  [${slot.time}] ${slot.title}${slot.costInr ? ` (${inr(slot.costInr)})` : ''}`);
      if (slot.detail) lines.push(`      ${slot.detail}`);
    }
    lines.push('');
  }
  if (plan.hotel) lines.push(`Stay: ${plan.hotel.name} — ${inr(plan.hotel.pricePerNightInr)} per night`);
  if (plan.flight) lines.push(`Flight: ${plan.flight.airline} ${plan.flight.flightNumber} — ${inr(plan.flight.priceInr)}`);
  return lines.join('\n');
}

export default function Itineraries() {
  const { trips, upcoming, past, pushToast } = useStore();
  const [tab, setTab] = useState('upcoming');
  const [activeId, setActiveId] = useState(upcoming[0]?.id || trips[0]?.id || '');

  const list = tab === 'upcoming' ? upcoming : tab === 'past' ? past : trips;
  const active = trips.find((t) => t.id === activeId) || list[0];
  const plan = useMemo(() => (active ? itineraryForTrip(active) : null), [active]);

  const download = () => {
    if (!plan) return;
    try {
      const blob = new Blob([toPlainText(plan)], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${active.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-itinerary.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast('Itinerary downloaded');
    } catch {
      pushToast('Could not download the file', 'error');
    }
  };

  if (!trips.length) {
    return (
      <>
        <PageHeader title="Itineraries" subtitle="Every saved trip, expanded into a day-by-day plan." />
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="No itineraries yet"
            description="Plan a trip and its full day-by-day schedule will be generated automatically."
            action={
              <Button as={Link} to="/planner" icon={Plus}>
                Plan a trip
              </Button>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Itineraries"
        subtitle={`${trips.length} saved trips, each regenerated from the dataset every time you open it.`}
        actions={
          plan ? (
            <>
              <Button variant="secondary" icon={Download} onClick={download}>
                Export
              </Button>
              <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
            </>
          ) : null
        }
      />

      <Tabs
        tabs={[
          { value: 'upcoming', label: 'Upcoming', count: upcoming.length },
          { value: 'past', label: 'Past', count: past.length },
          { value: 'all', label: 'All', count: trips.length },
        ]}
        active={tab}
        onChange={setTab}
        className="mb-4"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-2.5 lg:sticky lg:top-20 lg:h-fit">
          {list.length ? (
            list.map((trip) => {
              const country = getCountry(trip.countryId);
              return (
                <button key={trip.id} type="button" onClick={() => setActiveId(trip.id)} className="w-full text-left">
                  <Card
                    className={cx(
                      'overflow-hidden transition-all hover:shadow-lift',
                      trip.id === active?.id && 'ring-2 ring-brand-500',
                    )}
                  >
                    <div className="flex items-center gap-3 p-3">
                      <SceneImage seed={`${trip.countryId}-${trip.city}`} tags={trip.tags} className="h-14 w-14 shrink-0" label={trip.city} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">{trip.title}</p>
                        <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                          {country?.flag} {formatDateRange(trip.startDate, trip.endDate)}
                        </p>
                        <p className="mt-1 text-[11.5px] text-slate-400">
                          {trip.nights + 1} days · {inr(trip.budgetInr, { compact: true })}
                        </p>
                      </div>
                    </div>
                  </Card>
                </button>
              );
            })
          ) : (
            <Card>
              <EmptyState icon={CalendarDays} title="Nothing here" description="Switch tabs to see other trips." />
            </Card>
          )}
        </div>

        {plan ? (
          <div className="min-w-0 space-y-4">
            <Card className="overflow-hidden">
              <SceneImage seed={plan.countryId} tags={plan.country.tags} className="h-28" rounded="rounded-none" label={plan.country.name} />
              <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">{active.title}</h2>
                  <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
                    {plan.cities.map((c) => c.name).join(' → ')} · {formatDate(plan.startDate)} – {formatDate(plan.endDate)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="brand">{plan.style}</Badge>
                  <Badge tone="purple">{plan.days} days</Badge>
                  <Badge tone={plan.inSeason ? 'success' : 'warning'}>{plan.inSeason ? 'In season' : 'Off season'}</Badge>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="min-w-0">
                <ItineraryDays plan={plan} collapsible={false} />
              </div>
              <div className="min-w-0">
                <PlanSummary
                  plan={plan}
                  actions={
                    <Button as={Link} to={`/trips/${active.id}`} className="flex-1">
                      Open trip
                    </Button>
                  }
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
