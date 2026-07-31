import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Grid3x3, List, Plus, Trash2 } from 'lucide-react';
import { formatDateRange, inr, relativeDays } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { getCountry } from '../data/index.js';
import { PageHeader } from '../components/Layout.jsx';
import { TripCard } from '../components/cards.jsx';
import { StatCard } from '../components/charts.jsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  ProgressBar,
  SearchInput,
  SegmentedControl,
  Select,
  Tabs,
} from '../components/ui.jsx';

const SORTS = [
  { value: 'soonest', label: 'Starting soonest' },
  { value: 'latest', label: 'Most recent' },
  { value: 'budgetHigh', label: 'Highest budget' },
  { value: 'budgetLow', label: 'Lowest budget' },
  { value: 'name', label: 'A–Z' },
];

export default function MyTrips() {
  const { trips, upcoming, past, actions, totalSpent } = useStore();
  const [tab, setTab] = useState('upcoming');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('soonest');
  const [view, setView] = useState('grid');
  const [confirmDelete, setConfirmDelete] = useState(null);

  const source = tab === 'upcoming' ? upcoming : tab === 'past' ? past : trips;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = source.filter((t) =>
      !q ? true : `${t.title} ${t.city} ${t.country} ${t.style}`.toLowerCase().includes(q),
    );
    const sorters = {
      soonest: (a, b) => a.startDate.localeCompare(b.startDate),
      latest: (a, b) => b.startDate.localeCompare(a.startDate),
      budgetHigh: (a, b) => b.budgetInr - a.budgetInr,
      budgetLow: (a, b) => a.budgetInr - b.budgetInr,
      name: (a, b) => a.title.localeCompare(b.title),
    };
    return [...rows].sort(sorters[sort] || sorters.soonest);
  }, [source, query, sort]);

  const countriesVisited = new Set(past.map((t) => t.countryId)).size;
  const nights = trips.reduce((s, t) => s + t.nights, 0);

  return (
    <>
      <PageHeader
        title="My Trips"
        subtitle={`${trips.length} trips · ${nights} nights · ${countriesVisited} countries visited`}
        actions={
          <>
            <SegmentedControl
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'grid', label: <Grid3x3 className="h-3.5 w-3.5" /> },
                { value: 'list', label: <List className="h-3.5 w-3.5" /> },
              ]}
            />
            <Button as={Link} to="/planner" icon={Plus}>
              Plan New Trip
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Upcoming" value={upcoming.length} sub={upcoming[0] ? `Next ${relativeDays(upcoming[0].startDate)}` : 'None planned'} icon={Briefcase} />
        <StatCard label="Completed" value={past.length} sub={`${countriesVisited} countries`} icon={Briefcase} iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" />
        <StatCard label="Total nights" value={nights} sub="Across all trips" icon={Briefcase} iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" />
        <StatCard label="Total spent" value={inr(totalSpent, { compact: true })} sub="All time" icon={Briefcase} iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" />
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery('')}
            placeholder="Search your trips…"
            className="flex-1"
          />
          <Select value={sort} onChange={(e) => setSort(e.target.value)} options={SORTS} className="sm:w-52" />
        </div>
      </Card>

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

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Briefcase}
            title={query ? 'No trips match that search' : 'No trips here yet'}
            description={
              query
                ? 'Try a different city, country or trip name.'
                : 'Plan one and it will appear here with its full itinerary, budget and documents.'
            }
            action={
              <Button as={Link} to="/planner" icon={Plus}>
                Plan a trip
              </Button>
            }
          />
        </Card>
      ) : view === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead className="border-b border-slate-200 bg-slate-50 text-[12px] uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Trip</th>
                  <th className="px-4 py-3 font-semibold">Dates</th>
                  <th className="px-4 py-3 font-semibold">Style</th>
                  <th className="px-4 py-3 font-semibold">Budget</th>
                  <th className="px-4 py-3 font-semibold">Progress</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((trip) => {
                  const country = getCountry(trip.countryId);
                  return (
                    <tr key={trip.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-3">
                        <Link to={`/trips/${trip.id}`} className="block">
                          <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white">{trip.title}</p>
                          <p className="text-[12px] text-slate-500 dark:text-slate-400">
                            {country ? country.flag : '🌍'} {trip.city}, {trip.country}
                          </p>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-slate-600 dark:text-slate-400">
                        {formatDateRange(trip.startDate, trip.endDate)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={trip.status === 'completed' ? 'neutral' : 'success'}>{trip.style}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                        {inr(trip.budgetInr)}
                      </td>
                      <td className="px-4 py-3">
                        <ProgressBar value={trip.progress} showLabel tone={trip.progress >= 100 ? 'success' : 'brand'} className="w-32" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(trip)}
                          aria-label={`Delete ${trip.title}`}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Delete this trip?"
        description={confirmDelete ? `“${confirmDelete.title}” and its expenses and documents will be removed.` : ''}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                actions.removeTrip(confirmDelete.id);
                setConfirmDelete(null);
              }}
            >
              Delete trip
            </Button>
          </>
        }
      >
        <p className="text-[13.5px] text-slate-600 dark:text-slate-400">
          This only affects data stored in your browser. You can always plan the trip again.
        </p>
      </Modal>
    </>
  );
}
