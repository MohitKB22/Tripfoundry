import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, Download, FileText, Plus, Printer, Trash2 } from 'lucide-react';
import { getCountry, getForecast, getHotelsInCity } from '../data/index.js';
import { buildPackingList, itineraryForTrip } from '../lib/ai/planner.js';
import { formatDate, formatDateRange, inr, relativeDays } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { HotelCard } from '../components/cards.jsx';
import { ItineraryDays, PlanSummary } from '../components/itinerary.jsx';
import { BarChart } from '../components/charts.jsx';
import { ForecastStrip } from '../components/weather.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  EmptyState,
  Field,
  Input,
  KeyValue,
  Modal,
  ProgressBar,
  SceneImage,
  Select,
  Tabs,
  Textarea,
} from '../components/ui.jsx';

const EXPENSE_CATEGORIES = ['Flights', 'Hotels', 'Activities', 'Food', 'Transport', 'Shopping', 'Other'];

export default function TripDetail() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const { trips, expenses, documents, actions } = useStore();
  const trip = trips.find((t) => t.id === tripId);

  const [tab, setTab] = useState('itinerary');
  const [checked, setChecked] = useState({});
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [notes, setNotes] = useState(trip?.notes || '');
  const [newExpense, setNewExpense] = useState({ category: 'Food', amountInr: '', note: '' });

  const plan = useMemo(() => (trip ? itineraryForTrip(trip) : null), [trip]);
  const packing = useMemo(
    () =>
      trip
        ? buildPackingList({
          countryId: trip.countryId,
          cityId: trip.cityId,
          month: Number(trip.startDate.slice(5, 7)),
          days: trip.nights + 1,
          interests: trip.interests || [],
        })
        : null,
    [trip],
  );

  const tripExpenses = useMemo(() => expenses.filter((e) => e.tripId === tripId), [expenses, tripId]);
  const tripDocuments = useMemo(() => documents.filter((d) => d.tripId === tripId), [documents, tripId]);

  if (!trip) {
    return (
      <Card>
        <EmptyState
          icon={Briefcase}
          title="Trip not found"
          description="It may have been deleted, or the link is wrong."
          action={
            <Button as={Link} to="/trips">
              Back to My Trips
            </Button>
          }
        />
      </Card>
    );
  }

  const country = getCountry(trip.countryId);
  const forecast = getForecast(trip.cityId);
  const cityHotels = getHotelsInCity(trip.cityId);
  const spent = tripExpenses.reduce((s, e) => s + (e.amountInr || 0), 0);
  const remaining = trip.budgetInr - spent;

  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    label: c,
    value: tripExpenses.filter((e) => e.category === c).reduce((s, e) => s + e.amountInr, 0),
  })).filter((r) => r.value > 0);

  const packingItems = packing ? packing.groups.flatMap((g) => g.items) : [];
  const packedCount = packingItems.filter((i) => checked[i.id]).length;

  const addExpense = () => {
    const amount = Number(newExpense.amountInr);
    if (!Number.isFinite(amount) || amount <= 0) return;
    actions.addExpense({
      tripId: trip.id,
      countryId: trip.countryId,
      category: newExpense.category,
      amountInr: Math.round(amount),
      budgetedInr: 0,
      date: formatDate(new Date()) && new Date().toISOString().slice(0, 10),
      paymentMethod: 'Credit card',
      note: newExpense.note,
    });
    actions.updateTrip(trip.id, { spentInr: spent + Math.round(amount) });
    setNewExpense({ category: 'Food', amountInr: '', note: '' });
    setExpenseOpen(false);
  };

  return (
    <>
      <PageHeader
        breadcrumb={
          <>
            <Link to="/trips" className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200">
              <ArrowLeft className="h-3.5 w-3.5" /> My Trips
            </Link>
            <span>/</span>
            <span>{trip.country}</span>
          </>
        }
        title={trip.title}
        subtitle={`${formatDateRange(trip.startDate, trip.endDate)} · ${trip.travellers} travellers · ${trip.style}`}
        actions={
          <>
            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
              Print
            </Button>
            <Button variant="secondary" icon={Trash2} onClick={() => setDeleteOpen(true)}>
              Delete
            </Button>
          </>
        }
      />

      <Card className="mb-4 overflow-hidden">
        <div className="relative">
          <SceneImage seed={`${trip.countryId}-${trip.city}`} tags={trip.tags} className="h-36" rounded="rounded-none" label={trip.city} />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
            <div>
              <p className="text-lg font-bold">
                {country ? country.flag : '🌍'} {trip.city}, {trip.country}
              </p>
              <p className="text-[13px] opacity-90">
                {trip.status === 'completed' ? 'Completed' : `Departs ${relativeDays(trip.startDate)}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="brand">{trip.style}</Badge>
              <Badge tone="neutral">{trip.nights + 1} days</Badge>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 px-5 py-4 sm:grid-cols-4">
          <div>
            <p className="stat-label">Budget</p>
            <p className="mt-0.5 text-[16px] font-bold text-slate-900 dark:text-white">{inr(trip.budgetInr)}</p>
          </div>
          <div>
            <p className="stat-label">Spent</p>
            <p className="mt-0.5 text-[16px] font-bold text-slate-900 dark:text-white">{inr(spent)}</p>
          </div>
          <div>
            <p className="stat-label">Remaining</p>
            <p className={`mt-0.5 text-[16px] font-bold ${remaining < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {inr(remaining)}
            </p>
          </div>
          <div>
            <p className="stat-label">Planning</p>
            <ProgressBar value={trip.progress} showLabel className="mt-2" tone={trip.progress >= 100 ? 'success' : 'brand'} />
          </div>
        </div>
      </Card>

      <Tabs
        tabs={[
          { value: 'itinerary', label: 'Itinerary' },
          { value: 'budget', label: 'Budget', count: tripExpenses.length },
          { value: 'stays', label: 'Stays', count: cityHotels.length },
          { value: 'packing', label: 'Packing', count: packingItems.length },
          { value: 'documents', label: 'Documents', count: tripDocuments.length },
          { value: 'notes', label: 'Notes' },
        ]}
        active={tab}
        onChange={setTab}
        className="mb-4"
      />

      {tab === 'itinerary' && plan ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <ItineraryDays plan={plan} />
          </div>
          <div className="min-w-0 space-y-4">
            <Card>
              <CardHeader title="Weather at the destination" />
              <div className="px-5 pb-5 pt-4">
                <ForecastStrip forecast={forecast} />
              </div>
            </Card>
            <PlanSummary plan={plan} />
          </div>
        </div>
      ) : null}

      {tab === 'budget' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <CardHeader
              title="Expenses"
              subtitle={`${tripExpenses.length} entries`}
              action={
                <Button size="sm" icon={Plus} onClick={() => setExpenseOpen(true)}>
                  Add
                </Button>
              }
            />
            {tripExpenses.length ? (
              <div className="overflow-x-auto px-5 pb-5 pt-3">
                <table className="w-full min-w-[420px] text-left">
                  <thead className="text-[12px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="pb-2 font-semibold">Category</th>
                      <th className="pb-2 font-semibold">Method</th>
                      <th className="pb-2 text-right font-semibold">Amount</th>
                      <th className="pb-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {tripExpenses.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 text-[13.5px] font-medium text-slate-900 dark:text-white">{e.category}</td>
                        <td className="py-2.5 text-[12.5px] text-slate-500 dark:text-slate-400">{e.paymentMethod}</td>
                        <td className="py-2.5 text-right text-[13.5px] font-semibold tabular-nums text-slate-900 dark:text-white">
                          {inr(e.amountInr)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => actions.removeExpense(e.id)}
                            aria-label="Remove expense"
                            className="rounded p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={Plus} title="No expenses yet" description="Add one to start tracking against your budget." />
            )}
          </Card>

          <div className="space-y-4">
            <Card className="p-5">
              <h3 className="section-title">Where the money goes</h3>
              <div className="mt-4">
                <BarChart data={byCategory} horizontal format={(v) => inr(v, { compact: true })} />
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="section-title">Budget health</h3>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                <KeyValue label="Planned" value={inr(trip.budgetInr)} />
                <KeyValue label="Recorded" value={inr(spent)} />
                <KeyValue label="Remaining" value={inr(remaining)} />
                <KeyValue label="Per person" value={inr(Math.round(trip.budgetInr / Math.max(1, trip.travellers)))} />
                <KeyValue label="Per day" value={inr(Math.round(trip.budgetInr / Math.max(1, trip.nights + 1)))} />
              </div>
              <ProgressBar
                value={Math.min(100, (spent / Math.max(1, trip.budgetInr)) * 100)}
                showLabel
                tone={spent > trip.budgetInr ? 'danger' : spent > trip.budgetInr * 0.85 ? 'warning' : 'success'}
                className="mt-4"
              />
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'stays' ? (
        <div className="space-y-3">
          {cityHotels.length ? (
            cityHotels.map((h) => (
              <HotelCard
                key={h.hotelId}
                hotel={h}
                layout="row"
                selected={h.hotelId === trip.hotelId}
                onSelect={(hotel) => actions.updateTrip(trip.id, { hotelId: hotel.hotelId, hotelName: hotel.name })}
              />
            ))
          ) : (
            <Card>
              <EmptyState icon={Briefcase} title="No hotels for this city" description="Browse all properties in the country instead." action={<Button as={Link} to={`/hotels?country=${trip.countryId}`}>Browse hotels</Button>} />
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'packing' && packing ? (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="section-title">Packing list</h3>
                <p className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
                  {packedCount} of {packingItems.length} packed
                  {packing.weather ? ` · expect ${Math.round(packing.weather.avgHighC)}°C / ${Math.round(packing.weather.avgLowC)}°C` : ''}
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setChecked({})}>
                Reset
              </Button>
            </div>
            <ProgressBar value={packedCount} max={Math.max(1, packingItems.length)} showLabel className="mt-3" tone="success" />
          </Card>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {packing.groups.map((group) => (
              <Card key={group.category} className="p-4">
                <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white">{group.category}</p>
                <div className="mt-2 space-y-0.5">
                  {group.items.map((item) => (
                    <Checkbox
                      key={item.id}
                      checked={Boolean(checked[item.id])}
                      onChange={(v) => setChecked((c) => ({ ...c, [item.id]: v }))}
                      label={
                        <span className={checked[item.id] ? 'line-through opacity-60' : ''}>
                          {item.item}
                          {item.essential ? <span className="ml-1.5 text-[10px] font-bold text-rose-500">ESSENTIAL</span> : null}
                        </span>
                      }
                    />
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'documents' ? (
        <div className="space-y-3">
          {tripDocuments.length ? (
            tripDocuments.map((doc) => (
              <Card key={doc.id} className="flex items-center gap-3 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">{doc.name}</p>
                  <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                    {doc.type} · {doc.fileType} · {doc.sizeKb} KB{doc.expiryDate ? ` · expires ${doc.expiryDate}` : ''}
                  </p>
                </div>
                <Badge tone={doc.status === 'valid' || doc.status === 'confirmed' ? 'success' : 'warning'}>{doc.status}</Badge>
                <Button size="sm" variant="secondary" icon={Download}>
                  Open
                </Button>
              </Card>
            ))
          ) : (
            <Card>
              <EmptyState icon={FileText} title="No documents on this trip" description="Add passports, visas and booking confirmations to keep them together." action={<Button as={Link} to="/documents">Go to documents</Button>} />
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'notes' ? (
        <Card className="p-5">
          <Field label="Trip notes" hint="Saved to your browser as you type.">
            <Textarea
              rows={10}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                actions.updateTrip(trip.id, { notes: e.target.value });
              }}
              placeholder="Restaurant recommendations, confirmation numbers, who's bringing what…"
            />
          </Field>
        </Card>
      ) : null}

      <Modal
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        title="Add an expense"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setExpenseOpen(false)}>
              Cancel
            </Button>
            <Button onClick={addExpense} disabled={!Number(newExpense.amountInr)}>
              Add expense
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Category">
            <Select
              value={newExpense.category}
              onChange={(e) => setNewExpense((s) => ({ ...s, category: e.target.value }))}
              options={EXPENSE_CATEGORIES}
            />
          </Field>
          <Field label="Amount (₹)">
            <Input
              type="number"
              min="1"
              value={newExpense.amountInr}
              onChange={(e) => setNewExpense((s) => ({ ...s, amountInr: e.target.value }))}
              placeholder="2500"
            />
          </Field>
          <Field label="Note (optional)">
            <Input
              value={newExpense.note}
              onChange={(e) => setNewExpense((s) => ({ ...s, note: e.target.value }))}
              placeholder="Dinner at the night market"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this trip?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                actions.removeTrip(trip.id);
                navigate('/trips');
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-[13.5px] text-slate-600 dark:text-slate-400">
          “{trip.title}” and its {tripExpenses.length} expenses and {tripDocuments.length} documents will be removed from
          this browser.
        </p>
      </Modal>
    </>
  );
}
