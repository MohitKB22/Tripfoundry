/** Domain cards shared across pages. */
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Building2,
  Calendar,
  Clock,
  Heart,
  Leaf,
  MapPin,
  Plane,
  Ticket,
  Users,
} from 'lucide-react';
import { countryById, getCountry } from '../data/index.js';
import { duration, formatDateRange, inr, relativeDays } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { Badge, Button, Card, ProgressBar, Rating, SceneImage, Stars, cx } from './ui.jsx';

function SaveButton({ bucket, id, label, className }) {
  const { actions } = useStore();
  const saved = actions.isSaved(bucket, id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        actions.toggleSaved(bucket, id, label);
      }}
      aria-label={saved ? `Remove ${label} from saved` : `Save ${label}`}
      aria-pressed={saved}
      className={cx(
        'rounded-lg border border-slate-200 bg-white/90 p-1.5 backdrop-blur transition-colors hover:bg-white dark:border-slate-700 dark:bg-slate-800/90',
        saved ? 'text-rose-500' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200',
        className,
      )}
    >
      <Heart className={cx('h-4 w-4', saved && 'fill-current')} />
    </button>
  );
}

export { SaveButton };

/* -------------------------------------------------------------------------- */
export function TripCard({ trip, compact = false }) {
  const country = getCountry(trip.countryId);
  const isUpcoming = trip.status !== 'completed';
  return (
    <Card hover className="group overflow-hidden">
      <Link to={`/trips/${trip.id}`} className="block">
        <div className="relative">
          <SceneImage
            seed={`${trip.countryId}-${trip.city}`}
            tags={trip.tags}
            className={compact ? 'h-28' : 'h-36'}
            rounded="rounded-none"
            label={`${trip.city}, ${trip.country}`}
          />
          <div className="absolute right-2.5 top-2.5">
            {isUpcoming ? (
              <Badge tone="success">{relativeDays(trip.startDate)}</Badge>
            ) : (
              <Badge tone="neutral">Completed</Badge>
            )}
          </div>
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-semibold text-slate-900 dark:text-white">
                {trip.city}, {country ? country.name : trip.country}
              </p>
              <p className="mt-0.5 truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                {formatDateRange(trip.startDate, trip.endDate)}
              </p>
            </div>
            <span className="shrink-0 text-lg leading-none">{country ? country.flag : '🌍'}</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {trip.nights + 1} Days
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {trip.travellers} Traveller{trip.travellers === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[12.5px] text-slate-600 dark:text-slate-400">
            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
            {trip.style} Trip
            <span className="ml-auto font-semibold text-slate-900 dark:text-white">{inr(trip.budgetInr, { compact: true })}</span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <span className="text-[12px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">{trip.progress}%</span>
            <ProgressBar value={trip.progress} tone={trip.progress >= 100 ? 'success' : 'brand'} className="flex-1" />
          </div>
        </div>
      </Link>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
export function DestinationCard({ country, footer, showSave = true }) {
  return (
    <Card hover className="group overflow-hidden">
      <Link to={`/destinations/${country.countryId}`} className="block">
        <div className="relative">
          <SceneImage seed={country.countryId} tags={country.tags} className="h-32" rounded="rounded-none" label={country.name} />
          <div className="absolute left-2.5 top-2.5">
            <Badge tone="brand">{country.continent}</Badge>
          </div>
          {showSave ? (
            <div className="absolute right-2.5 top-2.5">
              <SaveButton bucket="countries" id={country.countryId} label={country.name} />
            </div>
          ) : null}
        </div>
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-[14.5px] font-semibold text-slate-900 dark:text-white">
              {country.flag} {country.name}
            </p>
            <Rating value={country.rating} showValue />
          </div>
          <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            {country.description}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {country.tags.slice(0, 3).map((t) => (
              <Badge key={t} tone="neutral">
                {t}
              </Badge>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[12.5px] dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">From</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {inr(country.dailyBudgetStandardInr)} <span className="font-normal text-slate-500">/ day</span>
            </span>
          </div>
          {footer}
        </div>
      </Link>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
export function HotelCard({ hotel, onSelect, selected = false, layout = 'grid' }) {
  const country = countryById.get(hotel.countryId);
  if (layout === 'row') {
    return (
      <Card
        className={cx(
          'flex flex-col gap-4 p-4 transition-colors sm:flex-row',
          selected && 'ring-2 ring-brand-500',
        )}
      >
        <SceneImage
          seed={hotel.hotelId}
          tags={[hotel.category, ...(country ? country.tags : [])]}
          className="h-32 w-full shrink-0 sm:h-28 sm:w-44"
          label={hotel.name}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[14.5px] font-semibold text-slate-900 dark:text-white">{hotel.name}</p>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {hotel.city}, {country ? country.name : ''} · {hotel.distanceFromCentreKm} km from centre
              </p>
            </div>
            <SaveButton bucket="hotels" id={hotel.hotelId} label={hotel.name} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Stars count={hotel.stars} />
            <Rating value={hotel.rating} count={hotel.reviewCount} />
            <Badge tone="neutral">{hotel.category}</Badge>
            {hotel.freeCancellation ? <Badge tone="success">Free cancellation</Badge> : null}
            {hotel.breakfastIncluded ? <Badge tone="brand">Breakfast</Badge> : null}
          </div>
          <p className="mt-2 line-clamp-1 text-[12px] text-slate-500 dark:text-slate-400">
            {hotel.amenities.slice(0, 5).join(' · ')}
          </p>
        </div>
        <div className="flex shrink-0 flex-row items-end justify-between gap-2 sm:flex-col sm:items-end">
          <div className="text-right">
            <p className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">{inr(hotel.pricePerNightInr)}</p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">per night</p>
          </div>
          {onSelect ? (
            <Button size="sm" variant={selected ? 'secondary' : 'primary'} onClick={() => onSelect(hotel)}>
              {selected ? 'Selected' : 'Select'}
            </Button>
          ) : (
            <Button size="sm" variant="secondary" as={Link} to={`/destinations/${hotel.countryId}`} iconRight={ArrowRight}>
              Details
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card hover className="overflow-hidden">
      <div className="relative">
        <SceneImage
          seed={hotel.hotelId}
          tags={[hotel.category, ...(country ? country.tags : [])]}
          className="h-32"
          rounded="rounded-none"
          label={hotel.name}
        />
        <div className="absolute right-2.5 top-2.5">
          <SaveButton bucket="hotels" id={hotel.hotelId} label={hotel.name} />
        </div>
        <div className="absolute left-2.5 top-2.5">
          <Badge tone="neutral">{hotel.category}</Badge>
        </div>
      </div>
      <div className="p-4">
        <p className="truncate text-[14px] font-semibold text-slate-900 dark:text-white">{hotel.name}</p>
        <p className="mt-0.5 truncate text-[12.5px] text-slate-500 dark:text-slate-400">
          {hotel.city} · {country ? country.name : ''}
        </p>
        <div className="mt-2 flex items-center gap-2.5">
          <Stars count={hotel.stars} />
          <Rating value={hotel.rating} count={hotel.reviewCount} />
        </div>
        <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="text-[12px] text-slate-500 dark:text-slate-400">per night</span>
          <span className="text-[15px] font-bold text-slate-900 dark:text-white">{inr(hotel.pricePerNightInr)}</span>
        </div>
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
export function FlightRow({ flight, onSelect, selected = false }) {
  const country = countryById.get(flight.countryId);
  const toneByTag = { Cheapest: 'success', Fastest: 'brand', 'Best value': 'purple' };
  return (
    <Card className={cx('p-4 transition-shadow', selected && 'ring-2 ring-brand-500')}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-3 lg:w-56">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
            <Plane className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">{flight.airline}</p>
            <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{flight.flightNumber}</p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="text-center">
            <p className="text-[15px] font-bold tabular-nums text-slate-900 dark:text-white">{flight.departureTime}</p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">{flight.originIata}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-center text-[11.5px] text-slate-500 dark:text-slate-400">{duration(flight.durationMinutes)}</p>
            <div className="relative my-1 h-px bg-slate-200 dark:bg-slate-700">
              <span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="absolute right-0 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-slate-300 dark:bg-slate-600" />
              {flight.stops > 0 ? (
                <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400" />
              ) : null}
            </div>
            <p className="text-center text-[11.5px] text-slate-500 dark:text-slate-400">
              {flight.stops === 0 ? 'Non-stop' : `${flight.stops} stop${flight.stops > 1 ? 's' : ''}`}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[15px] font-bold tabular-nums text-slate-900 dark:text-white">
              {flight.arrivalTime}
              {flight.arrivalDayOffset > 0 ? <sup className="ml-0.5 text-[10px] text-rose-500">+{flight.arrivalDayOffset}</sup> : null}
            </p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">{flight.destinationIata}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 lg:w-64 lg:justify-end">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={toneByTag[flight.tag] || 'neutral'}>{flight.tag}</Badge>
            <Badge tone="neutral" icon={Leaf}>
              {flight.carbonKg} kg
            </Badge>
          </div>
          <div className="text-right">
            <p className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">{inr(flight.priceInr)}</p>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">{country ? country.name : ''}</p>
          </div>
          {onSelect ? (
            <Button size="sm" variant={selected ? 'secondary' : 'primary'} onClick={() => onSelect(flight)}>
              {selected ? 'Selected' : 'Select'}
            </Button>
          ) : (
            <SaveButton bucket="flights" id={flight.flightId} label={`${flight.airline} ${flight.flightNumber}`} />
          )}
        </div>
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
export function AttractionCard({ attraction }) {
  return (
    <Card hover className="flex gap-3 p-3">
      <SceneImage seed={attraction.attractionId} tags={[attraction.category.toLowerCase()]} className="h-20 w-20 shrink-0" label={attraction.name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">{attraction.name}</p>
          <SaveButton bucket="attractions" id={attraction.attractionId} label={attraction.name} />
        </div>
        <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-slate-400">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {attraction.city} · {attraction.category}
          </span>
        </p>
        <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">{attraction.tip}</p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <Rating value={attraction.rating} count={attraction.reviewCount} />
          <span className="text-[12.5px] font-semibold text-slate-900 dark:text-white">
            {attraction.ticketPriceInr === 0 ? 'Free' : inr(attraction.ticketPriceInr)}
          </span>
        </div>
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
export function ActivityFeedItem({ item }) {
  const icons = {
    trip: { icon: Calendar, tone: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400' },
    budget: { icon: Ticket, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400' },
    document: { icon: Building2, tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400' },
    saved: { icon: Bookmark, tone: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400' },
  };
  const conf = icons[item.kind] || icons.trip;
  const Icon = conf.icon;
  return (
    <Link
      to={item.to || '/'}
      className="flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
    >
      <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', conf.tone)}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-slate-900 dark:text-white">{item.title}</p>
        <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{item.detail}</p>
      </div>
      <span className="shrink-0 text-[11.5px] text-slate-400">{item.when}</span>
    </Link>
  );
}
