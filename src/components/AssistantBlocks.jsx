/** Renders the structured payloads the AI engine returns alongside its prose. */
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { MONTH_NAMES, inr, num } from '../lib/format.js';
import { AttractionCard, FlightRow, HotelCard } from './cards.jsx';
import { ChartLegend, DonutChart, BarChart } from './charts.jsx';
import { ForecastStrip, WeatherIcon } from './weather.jsx';
import { ItineraryDays } from './itinerary.jsx';
import { Badge, Button, Card, KeyValue, Rating, SceneImage, cx } from './ui.jsx';

function Section({ title, children, className }) {
  return (
    <div className={cx('mt-3', className)}>
      {title ? <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-400">{title}</p> : null}
      {children}
    </div>
  );
}

export default function AssistantBlock({ block, onSave }) {
  if (!block) return null;

  switch (block.type) {
    case 'itinerary': {
      const { plan } = block;
      return (
        <Section>
          <Card className="mb-3 overflow-hidden">
            <SceneImage seed={plan.countryId} tags={plan.country.tags} className="h-24" rounded="rounded-none" label={plan.country.name} />
            <div className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-slate-900 dark:text-white">
                  {plan.days} days · {plan.cities.map((c) => c.name).join(' → ')}
                </p>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  {inr(plan.cost.total)} total · {inr(plan.cost.perPerson)} per person
                </p>
              </div>
              <div className="flex gap-2">
                {onSave ? (
                  <Button size="sm" onClick={() => onSave(plan)}>
                    Save trip
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" as={Link} to={`/planner?country=${plan.countryId}`} iconRight={ArrowRight}>
                  Refine
                </Button>
              </div>
            </div>
          </Card>
          <div className="max-h-[420px] overflow-y-auto pr-1 scroll-thin">
            <ItineraryDays plan={plan} />
          </div>
        </Section>
      );
    }

    case 'budget': {
      const data = block.breakdown.map((b, i) => ({
        key: b.key,
        label: b.key,
        value: b.amount,
        color: ['#2563eb', '#8b5cf6', '#f97316', '#f59e0b', '#10b981', '#06b6d4', '#94a3b8'][i % 7],
      }));
      return (
        <Section title="Cost breakdown">
          <Card className="flex flex-col items-center gap-4 p-4 sm:flex-row">
            <DonutChart data={data} size={130} thickness={20} centerValue={inr(block.total, { compact: true })} centerLabel="Total" />
            <ChartLegend data={data} className="w-full min-w-0 flex-1" format={(v) => inr(v, { compact: true })} />
          </Card>
        </Section>
      );
    }

    case 'budgetOptions': {
      const { result, country, days, travellers } = block;
      return (
        <Section title="Style comparison">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {result.options.map((o) => (
              <Card
                key={o.style}
                className={cx('p-4', o.style === result.recommended.style && 'ring-2 ring-brand-500')}
              >
                <div className="flex items-center justify-between">
                  <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white">{o.style}</p>
                  {o.style === result.recommended.style ? <Badge tone="brand">Best fit</Badge> : null}
                </div>
                <p className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">{inr(o.total)}</p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">{inr(o.perPerson)} per person</p>
                {o.hotel ? (
                  <p className="mt-2 truncate text-[12px] text-slate-500 dark:text-slate-400">Stay: {o.hotel.name}</p>
                ) : null}
              </Card>
            ))}
          </div>
          <ul className="mt-3 space-y-1.5">
            {result.tips.map((t) => (
              <li key={t} className="flex items-start gap-2 text-[12.5px] text-slate-600 dark:text-slate-400">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                {t}
              </li>
            ))}
          </ul>
          <Button size="sm" variant="secondary" className="mt-3" as={Link} to={`/budget?country=${country.countryId}&days=${days}&travellers=${travellers}`}>
            Open in Budget Planner
          </Button>
        </Section>
      );
    }

    case 'destinations':
      return (
        <Section title="Recommended destinations">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {block.picks.map((p) => (
              <Card key={p.country.countryId} hover className="overflow-hidden">
                <Link to={`/destinations/${p.country.countryId}`} className="block">
                  <SceneImage seed={p.country.countryId} tags={p.country.tags} className="h-20" rounded="rounded-none" label={p.country.name} />
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">
                        {p.country.flag} {p.country.name}
                      </p>
                      <Rating value={p.country.rating} />
                    </div>
                    <ul className="mt-1.5 space-y-1">
                      {p.reasons.map((r) => (
                        <li key={r} className="flex items-start gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-500" />
                          {r}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                      {inr(p.estimateInr, { compact: true })}
                      <span className="ml-1 text-[11.5px] font-normal text-slate-500">est. total</span>
                    </p>
                  </div>
                </Link>
              </Card>
            ))}
          </div>
        </Section>
      );

    case 'flights':
      return (
        <Section title="Fares">
          <div className="space-y-2.5">
            {block.rows.map((f) => (
              <FlightRow key={f.flightId} flight={f} />
            ))}
          </div>
          <Button size="sm" variant="secondary" className="mt-3" as={Link} to={`/flights?country=${block.country.countryId}`}>
            See all fares to {block.country.name}
          </Button>
        </Section>
      );

    case 'hotels':
      return (
        <Section title="Stays">
          <div className="space-y-2.5">
            {block.rows.map((h) => (
              <HotelCard key={h.hotelId} hotel={h} layout="row" />
            ))}
          </div>
          <Button size="sm" variant="secondary" className="mt-3" as={Link} to={`/hotels?country=${block.country.countryId}`}>
            See all {block.country.hotelCount} hotels
          </Button>
        </Section>
      );

    case 'attractions':
      return (
        <Section title={block.title || 'Experiences'}>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {block.rows.map((a) => (
              <AttractionCard key={a.attractionId} attraction={a} />
            ))}
          </div>
        </Section>
      );

    case 'packing': {
      const { list } = block;
      return (
        <Section title={`Packing list · ${list.total} items`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {list.groups.map((g) => (
              <Card key={g.category} className="p-3.5">
                <p className="text-[13px] font-semibold text-slate-900 dark:text-white">{g.category}</p>
                <ul className="mt-1.5 space-y-1">
                  {g.items.map((item) => (
                    <li key={item.id} className="flex items-start gap-2 text-[12.5px] text-slate-600 dark:text-slate-400">
                      <span className={cx('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', item.essential ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-600')} />
                      {item.item}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </Section>
      );
    }

    case 'weather': {
      const { city, country, forecast, current } = block;
      return (
        <Section title={`${city.name}, ${country.name}`}>
          <Card className="p-4">
            {current ? (
              <div className="flex items-center gap-4">
                <WeatherIcon condition={current.condition} className="h-12 w-12" />
                <div>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">{Math.round(current.avgHighC)}°C</p>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                    {current.condition} · {current.rainfallMm}mm · {current.crowdLevel.toLowerCase()} crowds
                  </p>
                </div>
              </div>
            ) : null}
            <ForecastStrip forecast={forecast} className="mt-4" />
            <Button size="sm" variant="secondary" className="mt-3" as={Link} to="/weather">
              Full climate detail
            </Button>
          </Card>
        </Section>
      );
    }

    case 'bestTime': {
      const { result } = block;
      return (
        <Section title="Month by month">
          <Card className="p-4">
            <BarChart
              data={result.months.map((m) => ({
                label: MONTH_NAMES[m.month - 1],
                value: Math.max(1, Math.round(m.high || 0)),
                color: '#10b981',
              }))}
              height={130}
              format={(v) => `${v}°C`}
            />
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {result.months.map((m) => (
                <KeyValue
                  key={m.month}
                  label={m.name}
                  value={`${m.high ?? '—'}° / ${m.low ?? '—'}° · ${m.rainfall ?? '—'}mm · ${m.crowd.toLowerCase()} crowds`}
                />
              ))}
            </div>
            {result.avoid.length ? (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                Avoid {result.avoid.map((a) => `${a.name} (${a.reason.toLowerCase()})`).join(', ')}.
              </p>
            ) : null}
          </Card>
        </Section>
      );
    }

    case 'visa': {
      const { visa, country } = block;
      return (
        <Section title="Visa detail">
          <Card className="p-4">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <KeyValue label="Type" value={visa.visaType} />
              <KeyValue label="Apply via" value={visa.applyVia} />
              <KeyValue label="Processing" value={visa.processingDays === 0 ? 'On arrival' : `${visa.processingDays} days`} />
              <KeyValue label="Fee" value={visa.feeInr === 0 ? 'Free' : inr(visa.feeInr)} />
              <KeyValue label="Max stay" value={visa.maxStayDays === 0 ? 'n/a' : `${visa.maxStayDays} days`} />
            </div>
            <Button size="sm" variant="secondary" className="mt-3" as={Link} to={`/destinations/${country.countryId}`}>
              Full country guide
            </Button>
          </Card>
        </Section>
      );
    }

    case 'currency': {
      const { country, amountInr, converted } = block;
      return (
        <Section title="Conversion">
          <Card className="p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">You have</p>
                <p className="text-xl font-bold text-slate-900 dark:text-white">{inr(amountInr)}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              <div className="text-right">
                <p className="text-[12px] text-slate-500 dark:text-slate-400">You get</p>
                <p className="text-xl font-bold text-slate-900 dark:text-white">
                  {country.currencySymbol}
                  {num(converted, converted < 100 ? 2 : 0)}
                </p>
              </div>
            </div>
          </Card>
        </Section>
      );
    }

    case 'compare':
      return (
        <Section title="Side by side">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {block.rows.map((r) => (
              <Card key={r.country.countryId} className="overflow-hidden">
                <SceneImage seed={r.country.countryId} tags={r.country.tags} className="h-20" rounded="rounded-none" label={r.country.name} />
                <div className="p-4">
                  <p className="text-[14px] font-semibold text-slate-900 dark:text-white">
                    {r.country.flag} {r.country.name}
                  </p>
                  <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    <KeyValue label={`Total (${block.days}d, ${block.travellers}p)`} value={inr(r.cost.total)} />
                    <KeyValue label="Per person" value={inr(r.cost.perPerson)} />
                    <KeyValue label="Daily budget" value={inr(r.country.dailyBudgetStandardInr)} />
                    <KeyValue label="Rating" value={`${r.country.rating} / 5`} />
                    <KeyValue label="Safety" value={`${r.country.safetyIndex} / 10`} />
                    <KeyValue label="Cities · sights" value={`${r.cities} · ${r.attractions}`} />
                    <KeyValue label="Best months" value={r.country.bestMonths.map((m) => MONTH_NAMES[Number(m) - 1]).join(', ')} />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </Section>
      );

    default:
      return null;
  }
}
