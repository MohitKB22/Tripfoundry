import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Compass, Filter, RotateCcw, X } from 'lucide-react';
import { allTags, continents, searchDestinations } from '../data/index.js';
import { MONTH_NAMES, inr } from '../lib/format.js';
import { PageHeader } from '../components/Layout.jsx';
import { DestinationCard } from '../components/cards.jsx';
import { WorldMap } from '../components/charts.jsx';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Field,
  RangeInput,
  SearchInput,
  Select,
  cx,
  useIncremental,
} from '../components/ui.jsx';

const SORTS = [
  { value: 'popularity', label: 'Most popular' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'budgetLow', label: 'Cheapest first' },
  { value: 'budgetHigh', label: 'Most expensive' },
  { value: 'safety', label: 'Safest first' },
  { value: 'name', label: 'A–Z' },
];

const BUDGET_MAX = 26000;

export default function Destinations() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [continent, setContinent] = useState('');
  const [month, setMonth] = useState(0);
  const [maxBudget, setMaxBudget] = useState(BUDGET_MAX);
  const [tags, setTags] = useState(() => (params.get('tag') ? [params.get('tag')] : []));
  const [sort, setSort] = useState('popularity');
  const [showFilters, setShowFilters] = useState(false);

  const results = useMemo(
    () =>
      searchDestinations({
        query,
        tags,
        continent,
        month,
        maxDailyBudget: maxBudget >= BUDGET_MAX ? Infinity : maxBudget,
        sort,
      }),
    [query, tags, continent, month, maxBudget, sort],
  );

  const { visible, hasMore, loadMore, remaining } = useIncremental(results, 12);

  const pins = useMemo(
    () =>
      results.slice(0, 40).map((c) => ({
        id: c.countryId,
        lat: c.latitude,
        lng: c.longitude,
        label: `${c.name} · ${inr(c.dailyBudgetStandardInr)}/day`,
      })),
    [results],
  );

  const toggleTag = (tag) => {
    setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]));
    setParams({}, { replace: true });
  };

  const reset = () => {
    setQuery('');
    setContinent('');
    setMonth(0);
    setMaxBudget(BUDGET_MAX);
    setTags([]);
    setSort('popularity');
    setParams({}, { replace: true });
  };

  const activeFilters = [
    continent && { label: continent, clear: () => setContinent('') },
    month && { label: MONTH_NAMES[month - 1], clear: () => setMonth(0) },
    maxBudget < BUDGET_MAX && { label: `≤ ${inr(maxBudget)}/day`, clear: () => setMaxBudget(BUDGET_MAX) },
    ...tags.map((t) => ({ label: t, clear: () => toggleTag(t) })),
  ].filter(Boolean);

  const filterPanel = (
    <div className="space-y-5">
      <Field label="Continent">
        <Select value={continent} onChange={(e) => setContinent(e.target.value)} options={continents} placeholder="Anywhere" />
      </Field>

      <Field label="Travelling in">
        <Select
          value={month}
          onChange={(e) => setMonth(Number(e.target.value))}
          options={[{ value: 0, label: 'Any month' }, ...MONTH_NAMES.map((m, i) => ({ value: i + 1, label: m }))]}
        />
      </Field>

      <Field label={`Daily budget — up to ${maxBudget >= BUDGET_MAX ? 'any' : inr(maxBudget)}`}>
        <RangeInput min={1500} max={BUDGET_MAX} step={500} value={maxBudget} onChange={(e) => setMaxBudget(Number(e.target.value))} />
        <div className="flex justify-between text-[11.5px] text-slate-400">
          <span>₹1,500</span>
          <span>Any</span>
        </div>
      </Field>

      <div>
        <p className="mb-2 text-[13px] font-medium text-slate-700 dark:text-slate-300">Interests</p>
        <div className="max-h-64 space-y-0.5 overflow-y-auto pr-1 scroll-thin">
          {allTags.slice(0, 26).map(({ tag, count }) => (
            <Checkbox key={tag} checked={tags.includes(tag)} onChange={() => toggleTag(tag)} label={tag} count={count} />
          ))}
        </div>
      </div>

      <Button variant="secondary" size="sm" icon={RotateCcw} onClick={reset} className="w-full">
        Reset filters
      </Button>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Explore Destinations"
        subtitle={`${results.length} of 40 countries match your filters — every one has 10 hotels, real attractions and month-by-month climate data.`}
        actions={
          <>
            <Button variant="secondary" icon={Filter} onClick={() => setShowFilters((v) => !v)} className="lg:hidden">
              Filters{activeFilters.length ? ` (${activeFilters.length})` : ''}
            </Button>
            <Select value={sort} onChange={(e) => setSort(e.target.value)} options={SORTS} className="w-44" />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className={cx('h-fit p-5 lg:sticky lg:top-20', !showFilters && 'hidden lg:block')}>{filterPanel}</Card>

        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <SearchInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery('')}
              placeholder="Search a country, city or vibe — “Japan”, “Bali”, “northern lights”…"
            />
            {activeFilters.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] text-slate-500 dark:text-slate-400">Active:</span>
                {activeFilters.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={f.clear}
                    className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11.5px] font-medium text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300"
                  >
                    {f.label}
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            ) : null}
          </Card>

          {results.length ? (
            <>
              <Card className="p-4">
                <div className="aspect-[12/5] w-full">
                  <WorldMap pins={pins} />
                </div>
              </Card>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((country) => (
                  <DestinationCard key={country.countryId} country={country} />
                ))}
              </div>

              {hasMore ? (
                <div className="flex justify-center pt-2">
                  <Button variant="secondary" onClick={loadMore}>
                    Load {Math.min(12, remaining)} more
                  </Button>
                </div>
              ) : (
                <p className="pt-1 text-center text-[12.5px] text-slate-400">
                  Showing all {results.length} matching destinations
                </p>
              )}
            </>
          ) : (
            <Card>
              <EmptyState
                icon={Compass}
                title="No destinations match those filters"
                description="Try widening the budget, clearing the month, or removing an interest."
                action={
                  <Button onClick={reset} icon={RotateCcw}>
                    Reset filters
                  </Button>
                }
              />
            </Card>
          )}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] text-slate-500 dark:text-slate-400">Popular searches:</span>
        {['beach', 'mountains', 'safari', 'islands', 'snow', 'food', 'budget', 'luxury'].map((t) => (
          <button key={t} type="button" onClick={() => toggleTag(t)}>
            <Badge tone={tags.includes(t) ? 'brand' : 'neutral'}>{t}</Badge>
          </button>
        ))}
      </div>
    </>
  );
}
