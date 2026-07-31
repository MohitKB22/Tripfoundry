import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookMarked, Trash2 } from 'lucide-react';
import { attractionById, countryById, flightById, hotelById, offers } from '../data/index.js';
import { inr } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { AttractionCard, DestinationCard, FlightRow, HotelCard } from '../components/cards.jsx';
import { Badge, Button, Card, EmptyState, Tabs } from '../components/ui.jsx';

export default function Saved() {
  const { saved, actions, savedCount } = useStore();
  const [tab, setTab] = useState('countries');

  const resolved = useMemo(
    () => ({
      countries: (saved.countries || []).map((id) => countryById.get(id)).filter(Boolean),
      hotels: (saved.hotels || []).map((id) => hotelById.get(id)).filter(Boolean),
      flights: (saved.flights || []).map((id) => flightById.get(id)).filter(Boolean),
      attractions: (saved.attractions || []).map((id) => attractionById.get(id)).filter(Boolean),
      offers: (saved.offers || []).map((id) => offers.find((o) => o.offerId === id)).filter(Boolean),
    }),
    [saved],
  );

  const tabs = [
    { value: 'countries', label: 'Destinations', count: resolved.countries.length },
    { value: 'hotels', label: 'Hotels', count: resolved.hotels.length },
    { value: 'flights', label: 'Flights', count: resolved.flights.length },
    { value: 'attractions', label: 'Experiences', count: resolved.attractions.length },
    { value: 'offers', label: 'Offers', count: resolved.offers.length },
  ];

  const current = resolved[tab] || [];

  const totalHotelValue = resolved.hotels.reduce((s, h) => s + h.pricePerNightInr, 0);
  const totalFlightValue = resolved.flights.reduce((s, f) => s + f.priceInr, 0);

  return (
    <>
      <PageHeader
        title="Saved Items"
        subtitle={
          savedCount
            ? `${savedCount} saved · ${inr(totalHotelValue)} of nightly rates and ${inr(totalFlightValue)} of fares shortlisted.`
            : 'Tap the heart on any destination, hotel, flight or experience to shortlist it here.'
        }
      />

      <Tabs tabs={tabs} active={tab} onChange={setTab} className="mb-4" />

      {current.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookMarked}
            title="Nothing saved here yet"
            description={
              tab === 'countries'
                ? 'Browse destinations and tap the heart to shortlist them.'
                : tab === 'hotels'
                  ? 'Shortlist properties from the Hotels page or any destination guide.'
                  : tab === 'flights'
                    ? 'Save fares from the Flights page to compare them later.'
                    : tab === 'offers'
                      ? 'Save promo codes from the Offers page.'
                      : 'Save experiences from a destination guide.'
            }
            action={
              <Button
                as={Link}
                to={
                  tab === 'countries'
                    ? '/destinations'
                    : tab === 'hotels'
                      ? '/hotels'
                      : tab === 'flights'
                        ? '/flights'
                        : tab === 'offers'
                          ? '/offers'
                          : '/destinations'
                }
              >
                Browse {tabs.find((t) => t.value === tab)?.label.toLowerCase()}
              </Button>
            }
          />
        </Card>
      ) : null}

      {tab === 'countries' && current.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {current.map((c) => (
            <DestinationCard key={c.countryId} country={c} />
          ))}
        </div>
      ) : null}

      {tab === 'hotels' && current.length ? (
        <div className="space-y-3">
          {current.map((h) => (
            <HotelCard key={h.hotelId} hotel={h} layout="row" />
          ))}
        </div>
      ) : null}

      {tab === 'flights' && current.length ? (
        <div className="space-y-3">
          {current.map((f) => (
            <FlightRow key={f.flightId} flight={f} />
          ))}
        </div>
      ) : null}

      {tab === 'attractions' && current.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {current.map((a) => (
            <AttractionCard key={a.attractionId} attraction={a} />
          ))}
        </div>
      ) : null}

      {tab === 'offers' && current.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {current.map((o) => (
            <Card key={o.offerId} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">{o.country}</p>
                  <p className="mt-0.5 text-[14px] font-semibold text-slate-900 dark:text-white">{o.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => actions.toggleSaved('offers', o.offerId, o.title)}
                  aria-label="Remove from saved"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Badge tone="brand">{o.type}</Badge>
                <Badge tone="success">-{o.discountPct}%</Badge>
              </div>
              <p className="mt-2 font-mono text-[13px] font-bold text-slate-900 dark:text-white">{o.code}</p>
              <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">Valid until {o.validUntil}</p>
            </Card>
          ))}
        </div>
      ) : null}
    </>
  );
}
