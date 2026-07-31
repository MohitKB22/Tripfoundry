/** Shared itinerary renderer used by the planner, trip detail and assistant. */
import { useState } from 'react';
import {
  Bed,
  CalendarDays,
  Clock,
  MapPin,
  Plane,
  Ticket,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { duration, formatDate, inr } from '../lib/format.js';
import { ChartLegend, DonutChart } from './charts.jsx';
import { WeatherIcon } from './weather.jsx';
import { Badge, Card, CardHeader, KeyValue, Rating, Stars, cx } from './ui.jsx';

const SLOT_STYLE = {
  transit: { icon: Plane, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400' },
  activity: { icon: Ticket, tone: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400' },
  meal: { icon: UtensilsCrossed, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400' },
};

export function DaySlot({ slot }) {
  const conf = SLOT_STYLE[slot.type] || SLOT_STYLE.activity;
  const Icon = conf.icon;
  return (
    <li className="flex gap-3">
      <div className="flex flex-col items-center">
        <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', conf.tone)}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="mt-1 w-px flex-1 bg-slate-200 dark:bg-slate-700" />
      </div>
      <div className="min-w-0 flex-1 pb-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">{slot.time}</span>
          {slot.category ? <Badge tone="neutral">{slot.category}</Badge> : null}
          {slot.bookingRequired ? <Badge tone="warning">Book ahead</Badge> : null}
        </div>
        <p className="mt-0.5 text-[14px] font-semibold text-slate-900 dark:text-white">{slot.title}</p>
        {slot.detail ? (
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">{slot.detail}</p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {duration((slot.durationHours || 0) * 60)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Wallet className="h-3 w-3" aria-hidden="true" />
            {slot.costInr ? inr(slot.costInr) : 'Free'}
          </span>
          {slot.rating ? <Rating value={slot.rating} /> : null}
        </div>
      </div>
    </li>
  );
}

export function ItineraryDays({ plan, collapsible = true }) {
  const [openDay, setOpenDay] = useState(collapsible ? 1 : -1);
  return (
    <div className="space-y-3">
      {plan.itinerary.map((day) => {
        const open = !collapsible || openDay === day.day || openDay === -1;
        return (
          <Card key={day.day} className="overflow-hidden">
            <button
              type="button"
              onClick={() => (collapsible ? setOpenDay(open ? 0 : day.day) : undefined)}
              className={cx(
                'flex w-full items-center gap-3 px-5 py-4 text-left',
                collapsible && 'transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60',
              )}
            >
              <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-600 text-white">
                <span className="text-[9px] font-semibold uppercase leading-none opacity-80">Day</span>
                <span className="text-[15px] font-bold leading-none">{day.day}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-slate-900 dark:text-white">
                  {day.city} · {formatDate(day.date, { withYear: false })}
                </p>
                <p className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                  {day.slots.filter((s) => s.type === 'activity').length} activities · {day.totalHours}h ·{' '}
                  {inr(day.dayCostInr)}
                </p>
              </div>
              {day.weather ? (
                <span className="flex shrink-0 items-center gap-1.5 text-[12.5px] text-slate-500 dark:text-slate-400">
                  <WeatherIcon condition={day.weather.condition} className="h-4 w-4" />
                  {Math.round(day.weather.avgHighC)}°
                </span>
              ) : null}
            </button>
            {open ? (
              <ul className="border-t border-slate-100 px-5 pt-4 dark:border-slate-800">
                {day.slots.map((slot, i) => (
                  <DaySlot key={`${day.day}-${i}`} slot={slot} />
                ))}
              </ul>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

export function PlanSummary({ plan, actions }) {
  const breakdown = plan.cost.breakdown.map((b, i) => ({
    key: b.key,
    label: b.key,
    value: b.amount,
    color: ['#2563eb', '#8b5cf6', '#f97316', '#f59e0b', '#10b981', '#06b6d4', '#94a3b8'][i % 7],
  }));

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] text-slate-500 dark:text-slate-400">Total for {plan.travellers} travellers</p>
            <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{inr(plan.cost.total)}</p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              {inr(plan.cost.perPerson)} each · {inr(plan.cost.perDay)} per day
            </p>
          </div>
          <Badge tone={plan.inSeason ? 'success' : 'warning'}>{plan.inSeason ? 'In season' : 'Off season'}</Badge>
        </div>
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
          <DonutChart data={breakdown} size={132} thickness={20} centerValue={inr(plan.cost.total, { compact: true })} centerLabel="Total" />
          <ChartLegend data={breakdown} className="w-full min-w-0 flex-1" format={(v) => inr(v, { compact: true })} />
        </div>
        {actions ? <div className="mt-4 flex flex-wrap gap-2">{actions}</div> : null}
      </Card>

      <Card>
        <CardHeader title="Trip at a glance" icon={CalendarDays} />
        <div className="divide-y divide-slate-100 px-5 pb-5 pt-2 dark:divide-slate-800">
          <KeyValue label="Destination" value={`${plan.country.flag} ${plan.country.name}`} />
          <KeyValue label="Route" value={plan.cities.map((c) => c.name).join(' → ')} />
          <KeyValue label="Dates" value={`${formatDate(plan.startDate)} – ${formatDate(plan.endDate)}`} />
          <KeyValue label="Length" value={`${plan.days} days / ${plan.nights} nights`} />
          <KeyValue label="Style" value={`${plan.style} · ${plan.pace} pace`} />
          <KeyValue label="Visa" value={plan.visa ? plan.visa.visaType : '—'} />
          {plan.weather ? (
            <KeyValue label="Expected weather" value={`${Math.round(plan.weather.avgHighC)}° / ${Math.round(plan.weather.avgLowC)}° · ${plan.weather.condition}`} />
          ) : null}
        </div>
      </Card>

      {plan.hotel ? (
        <Card>
          <CardHeader title="Recommended stay" icon={Bed} />
          <div className="px-5 pb-5 pt-3">
            <p className="text-[14px] font-semibold text-slate-900 dark:text-white">{plan.hotel.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-slate-500 dark:text-slate-400">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {plan.hotel.city} · {plan.hotel.distanceFromCentreKm} km from centre
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Stars count={plan.hotel.stars} />
              <Rating value={plan.hotel.rating} count={plan.hotel.reviewCount} />
              <Badge tone="neutral">{plan.hotel.category}</Badge>
            </div>
            <p className="mt-2 text-[12px] text-slate-500 dark:text-slate-400">{plan.hotel.amenities.slice(0, 5).join(' · ')}</p>
            <p className="mt-3 border-t border-slate-100 pt-3 text-[13px] dark:border-slate-800">
              <strong className="text-[15px] text-slate-900 dark:text-white">{inr(plan.hotel.pricePerNightInr)}</strong>
              <span className="text-slate-500 dark:text-slate-400"> per night · {inr(plan.hotel.pricePerNightInr * plan.nights)} total</span>
            </p>
          </div>
        </Card>
      ) : null}

      {plan.flight ? (
        <Card>
          <CardHeader title="Suggested flight" icon={Plane} />
          <div className="px-5 pb-5 pt-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-slate-900 dark:text-white">{plan.flight.airline}</p>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  {plan.flight.originIata} → {plan.flight.destinationIata} · {plan.flight.flightNumber}
                </p>
              </div>
              <p className="shrink-0 text-[15px] font-bold text-slate-900 dark:text-white">{inr(plan.flight.priceInr)}</p>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-slate-500 dark:text-slate-400">
              <span>{plan.flight.departureTime} → {plan.flight.arrivalTime}</span>
              <span>{duration(plan.flight.durationMinutes)}</span>
              <span>{plan.flight.stops === 0 ? 'Non-stop' : `${plan.flight.stops} stop`}</span>
              <span>{plan.flight.baggageKg} kg baggage</span>
            </div>
          </div>
        </Card>
      ) : null}

      {plan.highlights.length ? (
        <Card className="p-5">
          <h3 className="section-title">Highlights</h3>
          <ul className="mt-2.5 space-y-1.5">
            {plan.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2 text-[13px] text-slate-600 dark:text-slate-400">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                {h}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
