import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, Grid3x3, List, RotateCcw } from 'lucide-react';
import { countries, getCitiesOf, getHotelsOf, hotels as allHotels, searchHotels } from '../data/index.js';
import { inr } from '../lib/format.js';
import { PageHeader } from '../components/Layout.jsx';
import { HotelCard } from '../components/cards.jsx';
import { StatCard } from '../components/charts.jsx';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Field,
  RangeInput,
  SearchInput,
  SegmentedControl,
  Select,
  cx,
  useIncremental,
} from '../components/ui.jsx';

const SORTS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'priceLow', label: 'Price: low to high' },
  { value: 'priceHigh', label: 'Price: high to low' },
  { value: 'rating', label: 'Guest rating' },
  { value: 'reviews', label: 'Most reviewed' },
  { value: 'distance', label: 'Closest to centre' },
];

const CATEGORIES = [
  'luxury', 'boutique', 'resort', 'midrange', 'business', 'hostel', 'heritage',
  'lodge', 'camp', 'riad', 'ryokan', 'eco', 'wellness', 'overwater', 'wine', 'design', 'cave',
];

const AMENITIES = ['Free WiFi', 'Spa', 'Breakfast Included', 'Private Beach', 'Fitness Centre', 'Airport Transfer', 'Rooftop Bar'];

export default function Hotels() {
  const [params] = useSearchParams();
  const [countryId, setCountryId] = useState(params.get('country') || '');
  const [cityId, setCityId] = useState('');
  const [query, setQuery] = useState(params.get('q') || '');
  const [minStars, setMinStars] = useState(0);
  const [maxPrice, setMaxPrice] = useState(300000);
  const [minRating, setMinRating] = useState(0);
  const [categories, setCategories] = useState([]);
  const [amenities, setAmenities] = useState([]);
  const [sort, setSort] = useState('recommended');
  const [view, setView] = useState('list');
  const [showFilters, setShowFilters] = useState(false);

  const cities = useMemo(() => (countryId ? getCitiesOf(countryId) : []), [countryId]);
  const scope = useMemo(() => (countryId ? getHotelsOf(countryId) : allHotels), [countryId]);

  const results = useMemo(
    () =>
      searchHotels({
        countryId,
        cityId,
        query,
        minStars,
        maxPrice,
        minRating,
        categories,
        amenities,
        sort,
      }),
    [countryId, cityId, query, minStars, maxPrice, minRating, categories, amenities, sort],
  );

  const { visible, hasMore, loadMore, remaining } = useIncremental(results, view === 'grid' ? 12 : 8);

  const stats = useMemo(() => {
    if (!results.length) return null;
    const prices = results.map((h) => h.pricePerNightInr);
    return {
      cheapest: Math.min(...prices),
      average: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
      topRated: Math.max(...results.map((h) => h.rating)),
      fiveStar: results.filter((h) => h.stars === 5).length,
    };
  }, [results]);

  const availableCategories = useMemo(() => {
    const counts = new Map();
    for (const h of scope) counts.set(h.category, (counts.get(h.category) || 0) + 1);
    return CATEGORIES.filter((c) => counts.has(c)).map((c) => ({ category: c, count: counts.get(c) }));
  }, [scope]);

  const reset = () => {
    setCountryId('');
    setCityId('');
    setQuery('');
    setMinStars(0);
    setMaxPrice(300000);
    setMinRating(0);
    setCategories([]);
    setAmenities([]);
    setSort('recommended');
  };

  const toggle = (setter) => (value) =>
    setter((cur) => (cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]));

  return (
    <>
      <PageHeader
        title="Hotels"
        subtitle={`${results.length} of ${allHotels.length} properties — every country in the dataset has exactly 10.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setShowFilters((v) => !v)} className="lg:hidden">
              Filters
            </Button>
            <SegmentedControl
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'list', label: <List className="h-3.5 w-3.5" /> },
                { value: 'grid', label: <Grid3x3 className="h-3.5 w-3.5" /> },
              ]}
            />
            <Select value={sort} onChange={(e) => setSort(e.target.value)} options={SORTS} className="w-48" />
          </>
        }
      />

      {stats ? (
        <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Lowest nightly rate" value={inr(stats.cheapest)} sub="On current filters" icon={Building2} />
          <StatCard label="Average rate" value={inr(stats.average)} sub={`${results.length} properties`} icon={Building2} iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" />
          <StatCard label="Best rating" value={stats.topRated.toFixed(1)} sub="Guest score out of 5" icon={Building2} iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" />
          <StatCard label="Five-star" value={stats.fiveStar} sub="Properties in results" icon={Building2} iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card className={cx('h-fit p-5 lg:sticky lg:top-20', !showFilters && 'hidden lg:block')}>
          <Field label="Country">
            <Select
              value={countryId}
              onChange={(e) => {
                setCountryId(e.target.value);
                setCityId('');
              }}
              placeholder="All countries"
              options={countries.map((c) => ({ value: c.countryId, label: `${c.flag}  ${c.name}` }))}
            />
          </Field>

          <Field label="City" className="mt-4">
            <Select
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              placeholder={cities.length ? 'All cities' : 'Pick a country first'}
              disabled={!cities.length}
              options={cities.map((c) => ({ value: c.cityId, label: c.name }))}
            />
          </Field>

          <Field label={`Max per night — ${inr(maxPrice, { compact: true })}`} className="mt-4">
            <RangeInput min={1000} max={300000} step={1000} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} />
            <div className="flex justify-between text-[11.5px] text-slate-400">
              <span>₹1K</span>
              <span>₹3L</span>
            </div>
          </Field>

          <Field label="Minimum stars" className="mt-4">
            <SegmentedControl
              size="sm"
              value={minStars}
              onChange={setMinStars}
              className="w-full"
              options={[
                { value: 0, label: 'Any' },
                { value: 3, label: '3+' },
                { value: 4, label: '4+' },
                { value: 5, label: '5' },
              ]}
            />
          </Field>

          <Field label="Minimum guest rating" className="mt-4">
            <SegmentedControl
              size="sm"
              value={minRating}
              onChange={setMinRating}
              className="w-full"
              options={[
                { value: 0, label: 'Any' },
                { value: 4, label: '4.0+' },
                { value: 4.5, label: '4.5+' },
                { value: 4.8, label: '4.8+' },
              ]}
            />
          </Field>

          <div className="mt-5">
            <p className="mb-2 text-[13px] font-medium text-slate-700 dark:text-slate-300">Property type</p>
            <div className="max-h-52 space-y-0.5 overflow-y-auto pr-1 scroll-thin">
              {availableCategories.map(({ category, count }) => (
                <Checkbox
                  key={category}
                  checked={categories.includes(category)}
                  onChange={() => toggle(setCategories)(category)}
                  label={category}
                  count={count}
                />
              ))}
            </div>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-[13px] font-medium text-slate-700 dark:text-slate-300">Amenities</p>
            <div className="space-y-0.5">
              {AMENITIES.map((a) => (
                <Checkbox key={a} checked={amenities.includes(a)} onChange={() => toggle(setAmenities)(a)} label={a} />
              ))}
            </div>
          </div>

          <Button variant="secondary" size="sm" icon={RotateCcw} onClick={reset} className="mt-5 w-full">
            Reset filters
          </Button>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card className="p-4">
            <SearchInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery('')}
              placeholder="Search by hotel name, city or type…"
            />
            {(categories.length || amenities.length || countryId) && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {countryId ? <Badge tone="brand">{countries.find((c) => c.countryId === countryId)?.name}</Badge> : null}
                {categories.map((c) => (
                  <Badge key={c} tone="neutral">
                    {c}
                  </Badge>
                ))}
                {amenities.map((a) => (
                  <Badge key={a} tone="purple">
                    {a}
                  </Badge>
                ))}
              </div>
            )}
          </Card>

          {results.length ? (
            <>
              {view === 'grid' ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {visible.map((h) => (
                    <HotelCard key={h.hotelId} hotel={h} />
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {visible.map((h) => (
                    <HotelCard key={h.hotelId} hotel={h} layout="row" />
                  ))}
                </div>
              )}
              {hasMore ? (
                <div className="flex justify-center pt-1">
                  <Button variant="secondary" onClick={loadMore}>
                    Show {Math.min(view === 'grid' ? 12 : 8, remaining)} more
                  </Button>
                </div>
              ) : (
                <p className="text-center text-[12.5px] text-slate-400">Showing all {results.length} properties</p>
              )}
            </>
          ) : (
            <Card>
              <EmptyState
                icon={Building2}
                title="No properties match those filters"
                description="Raise the nightly cap, lower the star or rating minimum, or clear the amenity list."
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
