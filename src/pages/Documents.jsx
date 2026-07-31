import { useMemo, useState } from 'react';
import { AlertTriangle, Download, FileText, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { formatDate } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { StatCard } from '../components/charts.jsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  SearchInput,
  Select,
  Tabs,
  cx,
} from '../components/ui.jsx';

const DOC_TYPES = ['Passport', 'Visa', 'Travel Insurance', 'Flight Ticket', 'Hotel Voucher', 'Vaccination Certificate', 'Driving Permit', 'Other'];

const TYPE_TONE = {
  Passport: 'brand',
  Visa: 'purple',
  'Travel Insurance': 'success',
  'Flight Ticket': 'warning',
  'Hotel Voucher': 'neutral',
  'Vaccination Certificate': 'success',
};

export default function Documents() {
  const { documents, trips, actions } = useStore();
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState({ name: '', type: 'Passport', tripId: '', expiryDate: '' });

  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);

  const enriched = useMemo(
    () =>
      documents.map((d) => {
        const expired = d.expiryDate && d.expiryDate < today;
        const expiring = d.expiryDate && !expired && d.expiryDate < soon;
        return { ...d, expired, expiring };
      }),
    [documents, today, soon],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter((d) => {
      if (tab === 'trip' && !d.tripId) return false;
      if (tab === 'personal' && d.tripId) return false;
      if (tab === 'attention' && !d.expired && !d.expiring) return false;
      if (q && !`${d.name} ${d.type}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [enriched, tab, query]);

  const attention = enriched.filter((d) => d.expired || d.expiring);

  const add = () => {
    if (!draft.name.trim()) return;
    const trip = trips.find((t) => t.id === draft.tripId);
    actions.addDocument({
      documentId: `doc-${Date.now()}`,
      name: draft.name.trim(),
      type: draft.type,
      tripId: draft.tripId,
      status: 'valid',
      expiryDate: draft.expiryDate,
      sizeKb: 420,
      uploadedOn: today,
      fileType: 'PDF',
      tripTitle: trip ? trip.title : '',
    });
    setDraft({ name: '', type: 'Passport', tripId: '', expiryDate: '' });
    setAddOpen(false);
  };

  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Passports, visas, insurance and booking confirmations, kept with the trip they belong to."
        actions={
          <Button icon={Plus} onClick={() => setAddOpen(true)}>
            Add document
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total documents" value={documents.length} sub="Stored locally" icon={FileText} />
        <StatCard label="Attached to trips" value={documents.filter((d) => d.tripId).length} sub={`${trips.length} trips`} icon={FileText} iconClass="bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400" />
        <StatCard label="Valid" value={enriched.filter((d) => !d.expired).length} sub="Not expired" icon={ShieldCheck} iconClass="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" />
        <StatCard
          label="Need attention"
          value={attention.length}
          sub={attention.length ? 'Expiring or expired' : 'All good'}
          icon={AlertTriangle}
          iconClass={attention.length ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}
        />
      </div>

      {attention.length ? (
        <Card className="mb-4 border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-[13.5px] font-semibold text-amber-900 dark:text-amber-200">
                {attention.length} document{attention.length === 1 ? '' : 's'} need{attention.length === 1 ? 's' : ''} attention
              </p>
              <p className="mt-0.5 text-[12.5px] text-amber-800 dark:text-amber-300">
                {attention.map((d) => `${d.type} (${d.expiryDate})`).join(', ')}. Many countries require six months of
                passport validity beyond your travel dates.
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      <Card className="mb-4 p-4">
        <SearchInput value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery('')} placeholder="Search documents…" />
      </Card>

      <Tabs
        tabs={[
          { value: 'all', label: 'All', count: documents.length },
          { value: 'trip', label: 'Trip documents', count: documents.filter((d) => d.tripId).length },
          { value: 'personal', label: 'Personal', count: documents.filter((d) => !d.tripId).length },
          { value: 'attention', label: 'Needs attention', count: attention.length },
        ]}
        active={tab}
        onChange={setTab}
        className="mb-4"
      />

      {filtered.length ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.map((doc) => {
            const trip = trips.find((t) => t.id === doc.tripId);
            return (
              <Card key={doc.id} className={cx('flex items-center gap-3.5 p-4', doc.expired && 'border-rose-200 dark:border-rose-500/40')}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">{doc.name}</p>
                  <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                    {doc.fileType} · {doc.sizeKb} KB · uploaded {formatDate(doc.uploadedOn, { withYear: false })}
                    {trip ? ` · ${trip.title}` : ''}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge tone={TYPE_TONE[doc.type] || 'neutral'}>{doc.type}</Badge>
                    {doc.expiryDate ? (
                      <Badge tone={doc.expired ? 'danger' : doc.expiring ? 'warning' : 'success'}>
                        {doc.expired ? 'Expired' : doc.expiring ? 'Expiring soon' : 'Valid'} · {doc.expiryDate}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">{doc.status}</Badge>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Download ${doc.name}`}
                    className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.removeDocument(doc.id)}
                    aria-label={`Delete ${doc.name}`}
                    className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={Upload}
            title={query ? 'No documents match that search' : 'Nothing in this folder'}
            description="Add your passport, visa and insurance so they're one tap away when you travel."
            action={
              <Button icon={Plus} onClick={() => setAddOpen(true)}>
                Add document
              </Button>
            }
          />
        </Card>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add a document"
        description="Records the metadata locally — nothing is uploaded anywhere."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={add} disabled={!draft.name.trim()}>
              Add document
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Name">
            <Input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder="Passport — full name" />
          </Field>
          <Field label="Type">
            <Select value={draft.type} onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value }))} options={DOC_TYPES} />
          </Field>
          <Field label="Attach to trip (optional)">
            <Select
              value={draft.tripId}
              onChange={(e) => setDraft((d) => ({ ...d, tripId: e.target.value }))}
              placeholder="Personal document"
              options={trips.map((t) => ({ value: t.id, label: t.title }))}
            />
          </Field>
          <Field label="Expiry date (optional)">
            <Input type="date" value={draft.expiryDate} onChange={(e) => setDraft((d) => ({ ...d, expiryDate: e.target.value }))} />
          </Field>
        </div>
      </Modal>
    </>
  );
}
