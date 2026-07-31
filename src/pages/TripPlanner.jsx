import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Save, Sparkles, Wand2 } from 'lucide-react';
import { allTags, countries, getCitiesOf, getCountry, originAirports } from '../data/index.js';
import { buildItinerary, recommendDestinations, PACE_OPTIONS, TRIP_STYLES } from '../lib/ai/planner.js';
import { addDays, formatDate, inr, toISODate } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ItineraryDays, PlanSummary } from '../components/itinerary.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Rating,
  SceneImage,
  SegmentedControl,
  Select,
  cx,
} from '../components/ui.jsx';

const STEPS = [
  { id: 1, label: 'Where' },
  { id: 2, label: 'When & who' },
  { id: 3, label: 'Style' },
  { id: 4, label: 'Your plan' },
];

const INTEREST_CHOICES = allTags
  .map((t) => t.tag)
  .filter((t) => !['transit', 'value', 'efficiency', 'diverse'].includes(t))
  .slice(0, 18);

export default function TripPlanner() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { settings, actions } = useStore();

  const [step, setStep] = useState(1);
  const [countryId, setCountryId] = useState(params.get('country') || '');
  const [cityId, setCityId] = useState('');
  const [startDate, setStartDate] = useState(toISODate(addDays(new Date(), 30)));
  const [days, setDays] = useState(7);
  const [travellers, setTravellers] = useState(settings.defaultTravellers);
  const [style, setStyle] = useState(settings.defaultStyle);
  const [pace, setPace] = useState(settings.defaultPace);
  const [interests, setInterests] = useState([]);
  const [origin, setOrigin] = useState(settings.origin);
  const [budget, setBudget] = useState('');
  const [plan, setPlan] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (params.get('country')) setStep(2);
  }, [params]);

  const country = countryId ? getCountry(countryId) : null;
  const cities = useMemo(() => (countryId ? getCitiesOf(countryId) : []), [countryId]);

  const suggestions = useMemo(
    () =>
      recommendDestinations({
        interests,
        month: Number(startDate.slice(5, 7)) || 0,
        days,
        travellers,
        budgetInr: Number(budget) || 0,
        origin,
        limit: 6,
      }),
    [interests, startDate, days, travellers, budget, origin],
  );

  const generate = () => {
    if (!countryId) return;
    const next = buildItinerary({
      countryId,
      cityId,
      startDate,
      days,
      travellers,
      style,
      pace,
      interests,
      origin,
    });
    setPlan(next);
    setSaved(false);
    setStep(4);
  };

  const savePlan = () => {
    if (!plan) return;
    const trip = actions.addTrip({
      title: `${plan.cities[0].name} ${plan.style} Trip`,
      countryId: plan.countryId,
      country: plan.country.name,
      cityId: plan.cities[0].cityId,
      city: plan.cities[0].name,
      startDate: plan.startDate,
      endDate: plan.endDate,
      nights: plan.nights,
      travellers: plan.travellers,
      style: plan.style,
      pace: plan.pace,
      status: 'upcoming',
      progress: 25,
      budgetInr: plan.cost.total,
      spentInr: 0,
      hotelId: plan.hotel ? plan.hotel.hotelId : '',
      hotelName: plan.hotel ? plan.hotel.name : '',
      tags: plan.cities[0].tags,
      interests: plan.interests,
      origin,
      notes: '',
    });
    setSaved(true);
    navigate(`/trips/${trip.id}`);
  };

  const toggleInterest = (tag) =>
    setInterests((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));

  const canContinue = step === 1 ? Boolean(countryId) : true;

  return (
    <>
      <PageHeader
        title="Trip Planner"
        subtitle="Answer four questions and the planner builds a costed, day-by-day itinerary from the dataset."
        actions={
          plan ? (
            <Button icon={Save} onClick={savePlan} disabled={saved}>
              {saved ? 'Saved' : 'Save to My Trips'}
            </Button>
          ) : null
        }
      />

      {/* Stepper */}
      <ol className="mb-5 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {STEPS.map((s, i) => {
          const state = step === s.id ? 'active' : step > s.id ? 'done' : 'todo';
          return (
            <li key={s.id} className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => (s.id < step || (s.id === 4 && plan) ? setStep(s.id) : undefined)}
                className={cx(
                  'flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors',
                  state === 'active' && 'bg-brand-600 text-white',
                  state === 'done' && 'bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300',
                  state === 'todo' && 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                )}
              >
                <span
                  className={cx(
                    'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold',
                    state === 'active' ? 'bg-white/25' : state === 'done' ? 'bg-brand-600 text-white' : 'bg-slate-200 dark:bg-slate-700',
                  )}
                >
                  {state === 'done' ? <Check className="h-3 w-3" /> : s.id}
                </span>
                {s.label}
              </button>
              {i < STEPS.length - 1 ? <span className="h-px w-4 bg-slate-200 dark:bg-slate-700" /> : null}
            </li>
          );
        })}
      </ol>

      {/* Step 1 — where */}
      {step === 1 ? (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Destination country" htmlFor="country">
                <Select
                  id="country"
                  value={countryId}
                  onChange={(e) => {
                    setCountryId(e.target.value);
                    setCityId('');
                  }}
                  placeholder="Choose a country"
                  options={countries.map((c) => ({ value: c.countryId, label: `${c.flag}  ${c.name}` }))}
                />
              </Field>
              <Field label="Starting city (optional)" hint="Leave blank and the planner picks the best route.">
                <Select
                  value={cityId}
                  onChange={(e) => setCityId(e.target.value)}
                  placeholder={cities.length ? 'Planner decides' : 'Pick a country first'}
                  disabled={!cities.length}
                  options={cities.map((c) => ({ value: c.cityId, label: c.name }))}
                />
              </Field>
            </div>

            <div className="mt-5">
              <p className="mb-2 text-[13px] font-medium text-slate-700 dark:text-slate-300">What do you want out of it?</p>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_CHOICES.map((tag) => (
                  <button key={tag} type="button" onClick={() => toggleInterest(tag)}>
                    <Badge tone={interests.includes(tag) ? 'brand' : 'neutral'} className="px-2.5 py-1 text-[12px]">
                      {tag}
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Not sure? Here's what fits"
              icon={Sparkles}
              subtitle={`Ranked for ${days} days in ${formatDate(startDate, { withYear: false })}${interests.length ? ` · ${interests.slice(0, 3).join(', ')}` : ''}`}
            />
            <div className="grid grid-cols-1 gap-3 px-5 pb-5 pt-4 sm:grid-cols-2 xl:grid-cols-3">
              {suggestions.map((s) => (
                <button
                  key={s.country.countryId}
                  type="button"
                  onClick={() => {
                    setCountryId(s.country.countryId);
                    setCityId('');
                    setStep(2);
                  }}
                  className={cx(
                    'overflow-hidden rounded-2xl border text-left transition-all hover:-translate-y-0.5 hover:shadow-lift',
                    countryId === s.country.countryId
                      ? 'border-brand-500 ring-2 ring-brand-500/30'
                      : 'border-slate-200 dark:border-slate-700',
                  )}
                >
                  <SceneImage seed={s.country.countryId} tags={s.country.tags} className="h-24" rounded="rounded-none" label={s.country.name} />
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[14px] font-semibold text-slate-900 dark:text-white">
                        {s.country.flag} {s.country.name}
                      </p>
                      <Rating value={s.country.rating} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] text-slate-500 dark:text-slate-400">{s.reasons[0]}</p>
                    <p className="mt-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                      {inr(s.estimateInr, { compact: true })}
                      <span className="ml-1 text-[11.5px] font-normal text-slate-500">for {travellers}</span>
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {/* Step 2 — when & who */}
      {step === 2 ? (
        <Card className="p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Start date" htmlFor="start">
              <Input id="start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} min={toISODate(new Date())} />
            </Field>
            <Field label="Trip length" hint={`Ends ${formatDate(addDays(startDate, days - 1))}`}>
              <Select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                options={[3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 18, 21].map((d) => ({ value: d, label: `${d} days` }))}
              />
            </Field>
            <Field label="Travellers">
              <Select
                value={travellers}
                onChange={(e) => setTravellers(Number(e.target.value))}
                options={[1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({ value: n, label: `${n} traveller${n === 1 ? '' : 's'}` }))}
              />
            </Field>
            <Field label="Flying from">
              <Select
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                options={originAirports.map((o) => ({ value: o.iata, label: `${o.city} (${o.iata})` }))}
              />
            </Field>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Total budget (optional)" hint="Used to pick the style that fits.">
              <Input
                type="number"
                min="0"
                step="5000"
                placeholder="e.g. 150000"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </Field>
            {country ? (
              <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-white">
                  {country.flag} {country.name}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Best months: {country.bestMonths.map((m) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]).join(', ')}.
                  {country.bestMonths.includes(String(Number(startDate.slice(5, 7))))
                    ? ' Your dates fall in peak season.'
                    : ' Your dates are outside the ideal window.'}
                </p>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {/* Step 3 — style */}
      {step === 3 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <Field label="Travel style">
              <SegmentedControl options={TRIP_STYLES} value={style} onChange={setStyle} className="w-full" />
            </Field>
            <p className="mt-2 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {style === 'Budget'
                ? 'Hostels and 3-star stays, street food, public transport, free attractions prioritised.'
                : style === 'Luxury'
                  ? 'Top-rated 5-star properties, private transfers, fine dining and premium experiences.'
                  : 'Well-rated 3–4 star hotels, a mix of local and sit-down meals, paid attractions included.'}
            </p>

            <Field label="Daily pace" className="mt-5">
              <SegmentedControl options={PACE_OPTIONS} value={pace} onChange={setPace} className="w-full" />
            </Field>
            <p className="mt-2 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
              {pace === 'Relaxed'
                ? 'One or two things a day, long lunches, time to sit still.'
                : pace === 'Packed'
                  ? 'Four or five stops a day. Early starts, full days, maximum ground covered.'
                  : 'Two or three activities a day with breathing room between them.'}
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-[13px] font-medium text-slate-700 dark:text-slate-300">Interests shaping the itinerary</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {INTEREST_CHOICES.map((tag) => (
                <button key={tag} type="button" onClick={() => toggleInterest(tag)}>
                  <Badge tone={interests.includes(tag) ? 'brand' : 'neutral'} className="px-2.5 py-1 text-[12px]">
                    {tag}
                  </Badge>
                </button>
              ))}
            </div>
            <div className="mt-5 rounded-xl bg-brand-50 p-4 dark:bg-brand-500/10">
              <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Ready to generate</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                {days} days in {country ? country.name : '—'} for {travellers}, {style.toLowerCase()} style at a {pace.toLowerCase()} pace,
                departing {formatDate(startDate)} from {origin}.
              </p>
              <Button icon={Wand2} className="mt-3 w-full" onClick={generate} disabled={!countryId}>
                Generate itinerary
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Step 4 — result */}
      {step === 4 && plan ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-4">
            <Card className="overflow-hidden">
              <SceneImage seed={plan.countryId} tags={plan.country.tags} className="h-32" rounded="rounded-none" label={plan.country.name} />
              <div className="p-5">
                <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  {plan.days} days in {plan.country.name} {plan.country.flag}
                </h2>
                <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                  {plan.cities.map((c) => c.name).join(' → ')} · {formatDate(plan.startDate)} – {formatDate(plan.endDate)}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone="brand">{plan.style}</Badge>
                  <Badge tone="purple">{plan.pace} pace</Badge>
                  <Badge tone="neutral">{plan.travellers} travellers</Badge>
                  {plan.interests.map((i) => (
                    <Badge key={i} tone="neutral">
                      {i}
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
            <ItineraryDays plan={plan} />
          </div>
          <div className="min-w-0">
            <PlanSummary
              plan={plan}
              actions={
                <>
                  <Button icon={Save} onClick={savePlan} disabled={saved} className="flex-1">
                    {saved ? 'Saved' : 'Save trip'}
                  </Button>
                  <Button variant="secondary" onClick={generate}>
                    Regenerate
                  </Button>
                </>
              }
            />
          </div>
        </div>
      ) : null}

      {/* Wizard controls */}
      {step < 4 ? (
        <div className="mt-5 flex items-center justify-between gap-3">
          <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1}>
            Back
          </Button>
          {step === 3 ? (
            <Button icon={Wand2} onClick={generate} disabled={!countryId}>
              Generate itinerary
            </Button>
          ) : (
            <Button iconRight={ArrowRight} onClick={() => setStep((s) => s + 1)} disabled={!canContinue}>
              Continue
            </Button>
          )}
        </div>
      ) : null}
    </>
  );
}
