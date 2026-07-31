import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eraser, Send, Sparkles, User } from 'lucide-react';
import { countries, datasetSummary, originAirports } from '../data/index.js';
import { ask } from '../lib/ai/engine.js';
import { num } from '../lib/format.js';
import { useStore } from '../lib/store.jsx';
import { PageHeader } from '../components/Layout.jsx';
import AssistantBlock from '../components/AssistantBlocks.jsx';
import { Avatar, Badge, Button, Card, Field, Select, cx } from '../components/ui.jsx';

const EXAMPLES = [
  { group: 'Plan', items: ['Plan 7 days in Japan for 2 people', 'Plan a 10-day budget trip to Vietnam', '5 days in Iceland in March'] },
  { group: 'Discover', items: ['Where should I go in December?', 'Beach destinations under ₹1 lakh', 'Best honeymoon destinations'] },
  { group: 'Compare', items: ['Japan vs South Korea', 'Thailand vs Vietnam for 7 days', 'Iceland vs Norway'] },
  { group: 'Practical', items: ['Visa for Turkey', 'Packing list for Ladakh in October', 'How much is ₹50,000 in Thailand?', 'Is Egypt safe?'] },
];

function Bubble({ role, children, className }) {
  const isUser = role === 'user';
  return (
    <div className={cx('flex gap-3', isUser && 'flex-row-reverse')}>
      <span
        className={cx(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
          isUser
            ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
            : 'bg-gradient-to-br from-brand-500 to-brand-700 text-white',
        )}
      >
        {isUser ? <User className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
      </span>
      <div className={cx('min-w-0 max-w-full flex-1', isUser && 'flex justify-end')}>
        <div
          className={cx(
            'inline-block max-w-full rounded-2xl px-4 py-3 text-[13.5px] leading-relaxed',
            isUser
              ? 'rounded-tr-sm bg-brand-600 text-white'
              : 'rounded-tl-sm bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
            className,
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** Renders the light markdown the engine emits (**bold**, bullets, numbered lists). */
function RichText({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <>
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-2" />;
        const parts = line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={j} className="font-semibold">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={j}>{part}</span>
          ),
        );
        const isBullet = /^\s*[•-]\s/.test(line);
        const isNumbered = /^\s*\d+\.\s/.test(line);
        return (
          <p key={i} className={cx(i > 0 && 'mt-1.5', (isBullet || isNumbered) && 'pl-1')}>
            {parts}
          </p>
        );
      })}
    </>
  );
}

export default function Assistant() {
  const { chat, actions, settings } = useStore();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [contextCountry, setContextCountry] = useState('');
  const [origin, setOrigin] = useState(settings.origin);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  const context = useMemo(
    () => ({
      countryId: contextCountry,
      origin,
      travellers: settings.defaultTravellers,
      style: settings.defaultStyle,
    }),
    [contextCountry, origin, settings.defaultTravellers, settings.defaultStyle],
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.length, thinking]);

  const send = (raw) => {
    const message = String(raw ?? input).trim();
    if (!message || thinking) return;

    actions.appendChat({ id: `u-${Date.now()}`, role: 'user', text: message });
    setInput('');
    setThinking(true);

    // Small delay so the typing indicator is visible; the engine itself is sync.
    window.setTimeout(() => {
      const reply = ask(message, context);
      actions.appendChat({
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: reply.text,
        blocks: reply.blocks,
        suggestions: reply.suggestions,
        intent: reply.intent,
        confidence: reply.confidence,
      });
      if (reply.entities?.countryId) setContextCountry(reply.entities.countryId);
      setThinking(false);
      inputRef.current?.focus();
    }, 260);
  };

  const savePlan = (plan) => {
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
    navigate(`/trips/${trip.id}`);
  };

  const lastSuggestions = [...chat].reverse().find((m) => m.role === 'assistant')?.suggestions || [];

  return (
    <>
      <PageHeader
        title="AI Assistant"
        subtitle={`Runs entirely on device against ${datasetSummary.countries} countries, ${num(datasetSummary.hotels)} hotels and ${num(datasetSummary.flights)} fares. No API key, no network.`}
        actions={
          chat.length ? (
            <Button variant="secondary" icon={Eraser} onClick={actions.clearChat}>
              Clear chat
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_290px]">
        <Card className="flex min-h-[70vh] flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 scroll-thin">
            <Bubble role="assistant">
              <RichText text={`Hi. I'm your travel planner.\n\nI can build day-by-day itineraries, cost them three ways, compare countries, tell you the best months, generate packing lists, and pull flights, hotels, visa rules and currency for **${datasetSummary.countries} countries**.\n\nAsk me anything below, or pick an example on the right.`} />
            </Bubble>

            {chat.map((message) =>
              message.role === 'user' ? (
                <Bubble key={message.id} role="user">
                  {message.text}
                </Bubble>
              ) : (
                <div key={message.id} className="space-y-1">
                  <Bubble role="assistant">
                    <RichText text={message.text} />
                    {message.intent ? (
                      <p className="mt-2 text-[11px] text-slate-400">
                        intent: {message.intent} · confidence {Math.round((message.confidence || 0) * 100)}%
                      </p>
                    ) : null}
                  </Bubble>
                  {message.blocks?.length ? (
                    <div className="pl-11">
                      {message.blocks.map((block, i) => (
                        <AssistantBlock key={`${message.id}-${i}`} block={block} onSave={savePlan} />
                      ))}
                    </div>
                  ) : null}
                </div>
              ),
            )}

            {thinking ? (
              <Bubble role="assistant">
                <span className="flex items-center gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-slate-400"
                      style={{ animationDelay: `${i * 160}ms` }}
                    />
                  ))}
                </span>
              </Bubble>
            ) : null}

            <div ref={bottomRef} />
          </div>

          {lastSuggestions.length ? (
            <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
              {lastSuggestions.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} disabled={thinking}>
                  <Badge tone="brand" className="cursor-pointer px-2.5 py-1 text-[12px] hover:opacity-80">
                    {s}
                  </Badge>
                </button>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="border-t border-slate-200 p-4 dark:border-slate-800"
          >
            <div className="relative">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about a destination, budget, itinerary, visa or the weather…"
                aria-label="Message the assistant"
                disabled={thinking}
                className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-4 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={thinking || !input.trim()}
                aria-label="Send message"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-brand-600 p-2.5 text-white transition-colors hover:bg-brand-700 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-[13px] font-semibold text-slate-900 dark:text-white">Conversation context</p>
            <Field label="Focused destination" className="mt-3">
              <Select
                value={contextCountry}
                onChange={(e) => setContextCountry(e.target.value)}
                placeholder="None — I'll infer it"
                options={countries.map((c) => ({ value: c.countryId, label: `${c.flag}  ${c.name}` }))}
              />
            </Field>
            <Field label="Departing from" className="mt-3">
              <Select
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                options={originAirports.map((o) => ({ value: o.iata, label: `${o.city} (${o.iata})` }))}
              />
            </Field>
            <p className="mt-3 text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
              Set a destination and follow-up questions like “what should I pack?” will resolve against it.
            </p>
          </Card>

          {EXAMPLES.map((group) => (
            <Card key={group.group} className="p-4">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">{group.group}</p>
              <div className="mt-2 space-y-1.5">
                {group.items.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => send(item)}
                    disabled={thinking}
                    className="w-full rounded-lg px-2.5 py-2 text-left text-[12.5px] text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </Card>
          ))}

          <Card className="p-4">
            <div className="flex items-center gap-2.5">
              <Avatar name="AI" size="sm" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-slate-900 dark:text-white">Offline by design</p>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">Deterministic, no data leaves the browser.</p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
