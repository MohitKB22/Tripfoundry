import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, Crown, Database, Download, Globe2, Lock, Palette, Trash2, User } from 'lucide-react';
import { currencies, datasetSummary, originAirports } from '../data/index.js';
import { PACE_OPTIONS, TRIP_STYLES } from '../lib/ai/planner.js';
import { num } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  KeyValue,
  Modal,
  SegmentedControl,
  Select,
  Tabs,
  Toggle,
} from '../components/ui.jsx';

const DATA_FILES = [
  ['countries.csv', 40],
  ['cities.csv', 211],
  ['hotels.csv', 400],
  ['attractions.csv', 314],
  ['flights.csv', 1764],
  ['airlines.csv', 30],
  ['weather_monthly.csv', 2532],
  ['weather_forecast.csv', 1477],
  ['currencies.csv', 34],
  ['visa_rules.csv', 40],
  ['offers.csv', 50],
  ['packing_rules.csv', 42],
  ['trips.csv', 12],
  ['expenses.csv', 60],
  ['documents.csv', 21],
];

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const { user, settings, theme, setTheme, actions, trips, expenses, documents, pushToast } = useStore();
  const [tab, setTab] = useState(params.get('tab') || 'profile');
  const [resetOpen, setResetOpen] = useState(false);

  const changeTab = (value) => {
    setTab(value);
    setParams({ tab: value }, { replace: true });
  };

  const exportData = () => {
    try {
      const payload = JSON.stringify({ user, settings, trips, expenses, documents }, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ai-travel-planner-data.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      pushToast('Your data was exported');
    } catch {
      pushToast('Export failed', 'error');
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Preferences, notifications and the data behind this app." />

      <Tabs
        tabs={[
          { value: 'profile', label: 'Profile' },
          { value: 'preferences', label: 'Preferences' },
          { value: 'notifications', label: 'Notifications' },
          { value: 'privacy', label: 'Privacy' },
          { value: 'plan', label: 'Plan' },
          { value: 'data', label: 'Data' },
          { value: 'about', label: 'About' },
        ]}
        active={tab}
        onChange={changeTab}
        className="mb-4"
      />

      {tab === 'profile' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Your profile" icon={User} />
            <div className="px-5 pb-5 pt-4">
              <div className="flex items-center gap-4">
                <Avatar name={user.name} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{user.name}</p>
                  <p className="truncate text-[13px] text-slate-500 dark:text-slate-400">{user.email}</p>
                  <Badge tone="brand" className="mt-1.5">
                    {user.tier}
                  </Badge>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <Field label="Full name">
                  <Input value={user.name} onChange={(e) => actions.patchUser({ name: e.target.value })} />
                </Field>
                <Field label="Email address">
                  <Input type="email" value={user.email} onChange={(e) => actions.patchUser({ email: e.target.value })} />
                </Field>
                <Field label="Home city">
                  <Input value={user.homeCity} onChange={(e) => actions.patchUser({ homeCity: e.target.value })} />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Travel profile" icon={Globe2} subtitle="Defaults applied when you plan a new trip" />
            <div className="space-y-4 px-5 pb-5 pt-4">
              <Field label="Default departure airport">
                <Select
                  value={settings.origin}
                  onChange={(e) => actions.patchSettings({ origin: e.target.value })}
                  options={originAirports.map((o) => ({ value: o.iata, label: `${o.city} (${o.iata})` }))}
                />
              </Field>
              <Field label="Default party size">
                <Select
                  value={settings.defaultTravellers}
                  onChange={(e) => actions.patchSettings({ defaultTravellers: Number(e.target.value) })}
                  options={[1, 2, 3, 4, 5, 6, 8].map((n) => ({ value: n, label: `${n} traveller${n === 1 ? '' : 's'}` }))}
                />
              </Field>
              <Field label="Default travel style">
                <SegmentedControl
                  options={TRIP_STYLES}
                  value={settings.defaultStyle}
                  onChange={(v) => actions.patchSettings({ defaultStyle: v })}
                  className="w-full"
                />
              </Field>
              <Field label="Default pace">
                <SegmentedControl
                  options={PACE_OPTIONS}
                  value={settings.defaultPace}
                  onChange={(v) => actions.patchSettings({ defaultPace: v })}
                  className="w-full"
                />
              </Field>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'preferences' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Appearance" icon={Palette} />
            <div className="space-y-4 px-5 pb-5 pt-4">
              <Field label="Theme">
                <SegmentedControl
                  options={[
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                  ]}
                  value={theme}
                  onChange={setTheme}
                  className="w-full"
                />
              </Field>
              <p className="text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                Your choice is applied before the first paint, so there&rsquo;s no flash of the wrong theme on reload.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Regional" icon={Globe2} />
            <div className="space-y-4 px-5 pb-5 pt-4">
              <Field label="Display currency" hint="Prices are stored in INR and converted for display.">
                <Select
                  value={settings.currency}
                  onChange={(e) => actions.patchSettings({ currency: e.target.value })}
                  options={currencies.map((c) => ({ value: c.currencyCode, label: `${c.currencyCode} — ${c.currencyName}` }))}
                />
              </Field>
              <Field label="Units">
                <SegmentedControl
                  options={[
                    { value: 'metric', label: 'Metric (°C, km)' },
                    { value: 'imperial', label: 'Imperial (°F, mi)' },
                  ]}
                  value={settings.units}
                  onChange={(v) => actions.patchSettings({ units: v })}
                  className="w-full"
                />
              </Field>
              <Field label="Language">
                <Select
                  value={settings.language}
                  onChange={(e) => actions.patchSettings({ language: e.target.value })}
                  options={[
                    { value: 'en-IN', label: 'English (India)' },
                    { value: 'en-GB', label: 'English (UK)' },
                    { value: 'en-US', label: 'English (US)' },
                  ]}
                />
              </Field>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'notifications' ? (
        <Card className="max-w-2xl">
          <CardHeader title="Notifications" icon={Bell} subtitle="What you'd like to hear about" />
          <div className="divide-y divide-slate-100 px-5 pb-5 pt-2 dark:divide-slate-800">
            <Toggle
              label="Price drop alerts"
              description="Tell me when a saved flight or hotel gets cheaper."
              checked={settings.notifications.priceDrops}
              onChange={(v) => actions.patchNotifications({ priceDrops: v })}
            />
            <Toggle
              label="Trip reminders"
              description="Countdown, check-in windows and document expiry warnings."
              checked={settings.notifications.tripReminders}
              onChange={(v) => actions.patchNotifications({ tripReminders: v })}
            />
            <Toggle
              label="Weather alerts"
              description="Heads-up if the forecast turns at your destination."
              checked={settings.notifications.weatherAlerts}
              onChange={(v) => actions.patchNotifications({ weatherAlerts: v })}
            />
            <Toggle
              label="Weekly digest"
              description="A Monday summary of deals matching your saved destinations."
              checked={settings.notifications.weeklyDigest}
              onChange={(v) => actions.patchNotifications({ weeklyDigest: v })}
            />
            <Toggle
              label="Product and marketing email"
              description="Occasional news about new features."
              checked={settings.notifications.marketing}
              onChange={(v) => actions.patchNotifications({ marketing: v })}
            />
          </div>
        </Card>
      ) : null}

      {tab === 'privacy' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Privacy" icon={Lock} />
            <div className="divide-y divide-slate-100 px-5 pb-5 pt-2 dark:divide-slate-800">
              <Toggle
                label="Share anonymous usage analytics"
                description="Helps prioritise features. Off by default."
                checked={settings.privacy.shareAnalytics}
                onChange={(v) => actions.patchPrivacy({ shareAnalytics: v })}
              />
              <Toggle
                label="Personalised deals"
                description="Rank offers using your saved destinations and past trips."
                checked={settings.privacy.personalisedDeals}
                onChange={(v) => actions.patchPrivacy({ personalisedDeals: v })}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Where your data lives" icon={Database} />
            <div className="px-5 pb-5 pt-4">
              <p className="text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
                This build runs entirely in your browser. Trips, expenses, documents and chat history are kept in
                localStorage on this device and never leave it. The travel dataset ships with the app as CSV, so there
                are no third-party API calls and nothing to leak.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="secondary" icon={Download} onClick={exportData}>
                  Export my data
                </Button>
                <Button variant="danger" icon={Trash2} onClick={() => setResetOpen(true)}>
                  Reset everything
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'plan' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-slate-400" />
              <p className="text-[15px] font-semibold text-slate-900 dark:text-white">Explorer</p>
              <Badge tone="success">Current plan</Badge>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
              Everything in this build: unlimited trips, the full dataset, the offline assistant and all analytics.
            </p>
            <ul className="mt-4 space-y-2">
              {['Unlimited trips and itineraries', 'Full 40-country dataset', 'Offline AI assistant', 'Budget and analytics', 'Local-only data storage'].map((f) => (
                <li key={f} className="flex items-start gap-2 text-[13px] text-slate-600 dark:text-slate-400">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  {f}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="border-violet-200 bg-gradient-to-br from-violet-50 to-brand-50 p-5 dark:border-violet-500/30 dark:from-violet-500/10 dark:to-brand-500/10">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <p className="text-[15px] font-semibold text-slate-900 dark:text-white">Premium</p>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
              Live pricing feeds, multi-device sync, group trip collaboration and priority support.
            </p>
            <ul className="mt-4 space-y-2">
              {['Live flight and hotel pricing', 'Sync across devices', 'Shared group itineraries', 'Concierge support', 'Price-drop automation'].map((f) => (
                <li key={f} className="flex items-start gap-2 text-[13px] text-slate-600 dark:text-slate-400">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
                  {f}
                </li>
              ))}
            </ul>
            <Button className="mt-5 w-full bg-gradient-to-r from-violet-600 to-brand-600 hover:from-violet-700 hover:to-brand-700" onClick={() => pushToast('Premium is not enabled in this build', 'info')}>
              Upgrade Now
            </Button>
          </Card>
        </div>
      ) : null}

      {tab === 'data' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Bundled dataset" icon={Database} subtitle={`Generated ${datasetSummary.generatedAt} · source of truth is /data/*.csv`} />
            <div className="overflow-x-auto px-5 pb-5 pt-3">
              <table className="w-full text-left">
                <thead className="text-[12px] uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="pb-2 font-semibold">File</th>
                    <th className="pb-2 text-right font-semibold">Rows</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {DATA_FILES.map(([file, rows]) => (
                    <tr key={file}>
                      <td className="py-2 font-mono text-[12.5px] text-slate-700 dark:text-slate-300">{file}</td>
                      <td className="py-2 text-right text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                        {num(rows)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title="Your local data" />
            <div className="divide-y divide-slate-100 px-5 pb-5 pt-3 dark:divide-slate-800">
              <KeyValue label="Trips" value={num(trips.length)} />
              <KeyValue label="Expenses" value={num(expenses.length)} />
              <KeyValue label="Documents" value={num(documents.length)} />
              <KeyValue label="Storage" value="Browser localStorage" />
            </div>
            <div className="px-5 pb-5">
              <Button variant="secondary" icon={Download} onClick={exportData} className="w-full">
                Export as JSON
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === 'about' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="section-title">About this build</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
              AI Travel Planner is a production-ready single-page React application. It ships with a curated CSV dataset
              of {datasetSummary.countries} countries, {num(datasetSummary.cities)} cities, {num(datasetSummary.hotels)} hotels,{' '}
              {num(datasetSummary.attractions)} attractions and {num(datasetSummary.flights)} fares, and a deterministic
              planning engine that turns a brief into a costed itinerary with no external API.
            </p>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              <KeyValue label="Version" value="1.0.0" />
              <KeyValue label="Stack" value="React 18 · Vite 5 · Tailwind 3" />
              <KeyValue label="Dataset generated" value={datasetSummary.generatedAt} />
              <KeyValue label="External API calls" value="None" />
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="section-title">How to work with it</h2>
            <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
              <p>
                <strong className="text-slate-900 dark:text-white">Edit the data</strong> — open any file in{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[12px] dark:bg-slate-800">/data</code> in
                Excel or a text editor, then run{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[12px] dark:bg-slate-800">npm run data:build</code>{' '}
                to recompile.
              </p>
              <p>
                <strong className="text-slate-900 dark:text-white">Regenerate from source</strong> — run{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[12px] dark:bg-slate-800">python3 tools/build_dataset.py</code>{' '}
                to rebuild every CSV from the curated Python sources.
              </p>
              <p>
                <strong className="text-slate-900 dark:text-white">Verify</strong> —{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[12px] dark:bg-slate-800">npm run verify</code>{' '}
                runs lint, the unit tests and a production build.
              </p>
            </div>
          </Card>
        </div>
      ) : null}

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset all local data?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                actions.resetAll();
                setResetOpen(false);
              }}
            >
              Reset everything
            </Button>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
          Your trips, expenses, documents, saved items and chat history will be cleared and the demo seed data restored.
          The bundled travel dataset is unaffected.
        </p>
      </Modal>
    </>
  );
}
