import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Tag, Ticket } from 'lucide-react';
import { getCountry, offers } from '../data/index.js';
import { inr } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { StatCard } from '../components/charts.jsx';
import { Badge, Button, Card, EmptyState, SearchInput, SegmentedControl, Select, SceneImage, cx } from '../components/ui.jsx';

const TYPES = ['All', 'Flight', 'Hotel', 'Package', 'Activity', 'Insurance'];

const TYPE_TONE = { Flight: 'brand', Hotel: 'purple', Package: 'success', Activity: 'warning', Insurance: 'neutral' };

export default function Offers() {
  const { actions, pushToast } = useStore();
  const [type, setType] = useState('All');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('discount');
  const [copied, setCopied] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = offers.filter((o) => {
      if (type !== 'All' && o.type !== type) return false;
      if (q && !`${o.country} ${o.title} ${o.partner} ${o.code}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const sorters = {
      discount: (a, b) => b.discountPct - a.discountPct,
      expiry: (a, b) => a.validUntil.localeCompare(b.validUntil),
      minSpend: (a, b) => a.minSpendInr - b.minSpendInr,
      country: (a, b) => a.country.localeCompare(b.country),
    };
    return [...rows].sort(sorters[sort] || sorters.discount);
  }, [type, query, sort]);

  const copy = async (code) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const el = document.createElement('textarea');
        el.value = code;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopied(code);
      pushToast(`Code ${code} copied`);
      window.setTimeout(() => setCopied(''), 2000);
    } catch {
      pushToast('Could not copy — select the code manually', 'error');
    }
  };

  const best = offers.reduce((a, b) => (b.discountPct > a.discountPct ? b : a), offers[0]);
  const avgDiscount = Math.round(offers.reduce((s, o) => s + o.discountPct, 0) / Math.max(1, offers.length));

  return (
    <>
      <PageHeader
        title="Offers & Deals"
        subtitle={`${offers.length} active offers across ${new Set(offers.map((o) => o.countryId)).size} destinations.`}
        actions={
          <Select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-48"
            options={[
              { value: 'discount', label: 'Biggest discount' },
              { value: 'expiry', label: 'Expiring soonest' },
              { value: 'minSpend', label: 'Lowest minimum' },
              { value: 'country', label: 'Destination A–Z' },
            ]}
          />
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active offers" value={offers.length} sub="Across all partners" icon={Tag} />
        <StatCard label="Best discount" value={`${best?.discountPct}%`} sub={best?.country} icon={Ticket} iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" />
        <StatCard label="Average discount" value={`${avgDiscount}%`} sub="Across every offer" icon={Tag} iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" />
        <StatCard label="Matching filters" value={results.length} sub={type === 'All' ? 'All types' : type} icon={Tag} iconClass="bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400" />
      </div>

      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <SearchInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery('')}
            placeholder="Search by destination, partner or code…"
            className="flex-1"
          />
          <SegmentedControl options={TYPES} value={type} onChange={setType} className="overflow-x-auto no-scrollbar" />
        </div>
      </Card>

      {results.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((offer) => {
            const country = getCountry(offer.countryId);
            const saved = actions.isSaved('offers', offer.offerId);
            return (
              <Card key={offer.offerId} hover className="overflow-hidden">
                <div className="relative">
                  <SceneImage seed={offer.offerId} tags={country ? country.tags : []} className="h-24" rounded="rounded-none" label={offer.country} />
                  <div className="absolute right-2.5 top-2.5">
                    <span className="rounded-lg bg-white/95 px-2 py-1 text-[13px] font-bold text-rose-600 shadow-sm dark:bg-slate-900/95">
                      -{offer.discountPct}%
                    </span>
                  </div>
                  <div className="absolute left-2.5 top-2.5">
                    <Badge tone={TYPE_TONE[offer.type] || 'neutral'}>{offer.type}</Badge>
                  </div>
                </div>
                <div className="p-4">
                  <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">
                    {country?.flag} {offer.country}
                  </p>
                  <p className="mt-0.5 text-[14px] font-semibold leading-snug text-slate-900 dark:text-white">{offer.title}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500 dark:text-slate-400">
                    <span>Min spend {inr(offer.minSpendInr, { compact: true })}</span>
                    <span>·</span>
                    <span>{offer.partner}</span>
                    <span>·</span>
                    <span>to {offer.validUntil}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => copy(offer.code)}
                    className={cx(
                      'mt-3 flex w-full items-center justify-between gap-2 rounded-xl border border-dashed px-3 py-2.5 text-left transition-colors',
                      copied === offer.code
                        ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10'
                        : 'border-slate-300 hover:border-brand-400 hover:bg-brand-50/40 dark:border-slate-600 dark:hover:bg-brand-500/10',
                    )}
                  >
                    <span className="font-mono text-[13px] font-bold tracking-wide text-slate-900 dark:text-white">{offer.code}</span>
                    {copied === offer.code ? (
                      <span className="flex items-center gap-1 text-[12px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="h-3.5 w-3.5" /> Copied
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[12px] font-medium text-slate-500 dark:text-slate-400">
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </span>
                    )}
                  </button>

                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="secondary" className="flex-1" as={Link} to={`/destinations/${offer.countryId}`}>
                      View destination
                    </Button>
                    <Button
                      size="sm"
                      variant={saved ? 'primary' : 'subtle'}
                      onClick={() => actions.toggleSaved('offers', offer.offerId, offer.title)}
                    >
                      {saved ? 'Saved' : 'Save'}
                    </Button>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{offer.terms}</p>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={Tag}
            title="No offers match those filters"
            description="Try a different type, or clear the search."
            action={
              <Button
                onClick={() => {
                  setType('All');
                  setQuery('');
                }}
              >
                Clear filters
              </Button>
            }
          />
        </Card>
      )}
    </>
  );
}
