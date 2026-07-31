/**
 * Global application state.
 *
 * A single reducer holds trips, saved items, expenses, documents, chat history
 * and settings. Everything is persisted to localStorage behind the safe wrapper
 * in storage.js, so a blocked or full storage never breaks the app.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { seedDocuments, seedExpenses, seedTrips } from '../data/index.js';
import { daysBetween, toISODate } from './format.js';
import { readRaw, readStorage, writeRaw, writeStorage } from './storage.js';

const STORAGE_KEY = 'state.v1';
const THEME_KEY = 'theme';

const DEFAULT_USER = {
  name: 'Traveller',
  email: '',
  tier: 'Explorer',
  homeCity: 'Mumbai',
  memberSince: '2023-04-11',
};

const DEFAULT_SETTINGS = {
  origin: 'BOM',
  currency: 'INR',
  language: 'en-IN',
  units: 'metric',
  defaultTravellers: 2,
  defaultStyle: 'Standard',
  defaultPace: 'Balanced',
  notifications: {
    priceDrops: true,
    tripReminders: true,
    weatherAlerts: true,
    weeklyDigest: false,
    marketing: false,
  },
  privacy: {
    shareAnalytics: false,
    personalisedDeals: true,
  },
};

const EMPTY_SAVED = { countries: [], hotels: [], flights: [], attractions: [], offers: [] };

function normaliseTrip(row) {
  return {
    id: row.tripId,
    title: row.title,
    countryId: row.countryId,
    country: row.country,
    cityId: row.cityId,
    city: row.city,
    startDate: row.startDate,
    endDate: row.endDate,
    nights: row.nights,
    travellers: row.travellers,
    style: row.style,
    pace: 'Balanced',
    status: row.status,
    progress: row.planningProgressPct,
    budgetInr: row.budgetInr,
    spentInr: row.spentInr,
    hotelId: row.hotelId,
    hotelName: row.hotelName,
    tags: row.coverTags,
    notes: row.notes || '',
    interests: [],
    origin: 'BOM',
    createdAt: row.startDate,
  };
}

function initialState() {
  const persisted = readStorage(STORAGE_KEY, null);
  const base = {
    user: DEFAULT_USER,
    settings: DEFAULT_SETTINGS,
    trips: seedTrips.map(normaliseTrip),
    expenses: seedExpenses.map((e) => ({ ...e, id: e.expenseId })),
    documents: seedDocuments.map((d) => ({ ...d, id: d.documentId })),
    saved: EMPTY_SAVED,
    chat: [],
    activity: [],
    seeded: true,
  };
  if (!persisted || typeof persisted !== 'object') return base;

  return {
    ...base,
    ...persisted,
    user: { ...DEFAULT_USER, ...(persisted.user || {}) },
    settings: {
      ...DEFAULT_SETTINGS,
      ...(persisted.settings || {}),
      notifications: { ...DEFAULT_SETTINGS.notifications, ...(persisted.settings?.notifications || {}) },
      privacy: { ...DEFAULT_SETTINGS.privacy, ...(persisted.settings?.privacy || {}) },
    },
    trips: Array.isArray(persisted.trips) ? persisted.trips : base.trips,
    expenses: Array.isArray(persisted.expenses) ? persisted.expenses : base.expenses,
    documents: Array.isArray(persisted.documents) ? persisted.documents : base.documents,
    saved: { ...EMPTY_SAVED, ...(persisted.saved || {}) },
    chat: Array.isArray(persisted.chat) ? persisted.chat : [],
    activity: Array.isArray(persisted.activity) ? persisted.activity : [],
  };
}

function withActivity(state, entry) {
  const activity = [
    { id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), ...entry },
    ...state.activity,
  ].slice(0, 40);
  return { ...state, activity };
}

function reducer(state, action) {
  switch (action.type) {
    case 'trip/add': {
      const trip = action.trip;
      const next = withActivity({ ...state, trips: [trip, ...state.trips] }, {
        kind: 'trip',
        title: `Trip to ${trip.city || trip.country}`,
        detail: 'Itinerary created',
        to: `/trips/${trip.id}`,
      });
      return next;
    }
    case 'trip/update': {
      const trips = state.trips.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t));
      return { ...state, trips };
    }
    case 'trip/remove': {
      return {
        ...state,
        trips: state.trips.filter((t) => t.id !== action.id),
        expenses: state.expenses.filter((e) => e.tripId !== action.id),
        documents: state.documents.filter((d) => d.tripId !== action.id),
      };
    }
    case 'expense/add':
      return withActivity({ ...state, expenses: [action.expense, ...state.expenses] }, {
        kind: 'budget',
        title: 'Budget updated',
        detail: `${action.expense.category} · ${action.expense.tripId}`,
        to: '/budget',
      });
    case 'expense/remove':
      return { ...state, expenses: state.expenses.filter((e) => e.id !== action.id) };
    case 'document/add':
      return withActivity({ ...state, documents: [action.document, ...state.documents] }, {
        kind: 'document',
        title: 'Document added',
        detail: action.document.name,
        to: '/documents',
      });
    case 'document/remove':
      return { ...state, documents: state.documents.filter((d) => d.id !== action.id) };
    case 'saved/toggle': {
      const { bucket, id } = action;
      const list = state.saved[bucket] || [];
      const exists = list.includes(id);
      const saved = { ...state.saved, [bucket]: exists ? list.filter((x) => x !== id) : [id, ...list] };
      return exists
        ? { ...state, saved }
        : withActivity({ ...state, saved }, {
          kind: 'saved',
          title: 'Saved for later',
          detail: action.label || id,
          to: '/saved',
        });
    }
    case 'settings/patch':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'settings/notifications':
      return { ...state, settings: { ...state.settings, notifications: { ...state.settings.notifications, ...action.patch } } };
    case 'settings/privacy':
      return { ...state, settings: { ...state.settings, privacy: { ...state.settings.privacy, ...action.patch } } };
    case 'user/patch':
      return { ...state, user: { ...state.user, ...action.patch } };
    case 'chat/append':
      return { ...state, chat: [...state.chat, action.message].slice(-80) };
    case 'chat/clear':
      return { ...state, chat: [] };
    case 'state/reset':
      return { ...initialStateFresh() };
    default:
      return state;
  }
}

function initialStateFresh() {
  return {
    user: DEFAULT_USER,
    settings: DEFAULT_SETTINGS,
    trips: seedTrips.map(normaliseTrip),
    expenses: seedExpenses.map((e) => ({ ...e, id: e.expenseId })),
    documents: seedDocuments.map((d) => ({ ...d, id: d.documentId })),
    saved: EMPTY_SAVED,
    chat: [],
    activity: [],
    seeded: true,
  };
}

const StoreContext = createContext(null);
const ToastContext = createContext(null);

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const [theme, setThemeState] = useState(() => readRaw(THEME_KEY, null) || 'light');
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  // Persist on every change (cheap — the state object is small).
  useEffect(() => {
    writeStorage(STORAGE_KEY, state);
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    writeRaw(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')), []);
  const setTheme = useCallback((next) => setThemeState(next === 'dark' ? 'dark' : 'light'), []);

  const pushToast = useCallback((message, tone = 'success') => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((list) => [...list, { id, message, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3600);
  }, []);

  const dismissToast = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  // ------------------------------------------------------------------ //
  // Derived collections
  // ------------------------------------------------------------------ //
  const derived = useMemo(() => {
    const today = toISODate(new Date());
    const trips = [...state.trips].sort((a, b) => a.startDate.localeCompare(b.startDate));
    const upcoming = trips
      .filter((t) => t.status !== 'completed' && t.endDate >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = trips
      .filter((t) => t.status === 'completed' || t.endDate < today)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));

    const totalSpent = state.expenses.reduce((sum, e) => sum + (e.amountInr || 0), 0);
    const totalBudget = state.trips.reduce((sum, t) => sum + (t.budgetInr || 0), 0);

    const spendByCategory = new Map();
    for (const e of state.expenses) {
      spendByCategory.set(e.category, (spendByCategory.get(e.category) || 0) + (e.amountInr || 0));
    }

    const visitedCountries = new Set(past.map((t) => t.countryId));
    const nextTrip = upcoming[0] || null;

    return {
      trips,
      upcoming,
      past,
      nextTrip,
      totalSpent,
      totalBudget,
      spendByCategory: [...spendByCategory.entries()]
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
      visitedCountries: [...visitedCountries],
      daysToNextTrip: nextTrip ? daysBetween(today, nextTrip.startDate) : null,
      savedCount: Object.values(state.saved).reduce((sum, list) => sum + list.length, 0),
    };
  }, [state.trips, state.expenses, state.saved]);

  // ------------------------------------------------------------------ //
  // Actions
  // ------------------------------------------------------------------ //
  const actions = useMemo(
    () => ({
      addTrip(trip) {
        const id = trip.id || `trip-${Date.now().toString(36)}`;
        const record = { ...trip, id, createdAt: toISODate(new Date()) };
        dispatch({ type: 'trip/add', trip: record });
        pushToast(`“${record.title}” added to your trips`);
        return record;
      },
      updateTrip(id, patch) {
        dispatch({ type: 'trip/update', id, patch });
      },
      removeTrip(id) {
        dispatch({ type: 'trip/remove', id });
        pushToast('Trip deleted', 'info');
      },
      addExpense(expense) {
        const record = { id: `exp-${Date.now().toString(36)}`, ...expense };
        dispatch({ type: 'expense/add', expense: record });
        pushToast('Expense recorded');
        return record;
      },
      removeExpense(id) {
        dispatch({ type: 'expense/remove', id });
      },
      addDocument(document) {
        const record = { id: `doc-${Date.now().toString(36)}`, ...document };
        dispatch({ type: 'document/add', document: record });
        pushToast('Document added');
        return record;
      },
      removeDocument(id) {
        dispatch({ type: 'document/remove', id });
        pushToast('Document removed', 'info');
      },
      toggleSaved(bucket, id, label) {
        const isSaved = (state.saved[bucket] || []).includes(id);
        dispatch({ type: 'saved/toggle', bucket, id, label });
        pushToast(isSaved ? 'Removed from saved' : 'Saved', isSaved ? 'info' : 'success');
      },
      isSaved(bucket, id) {
        return (state.saved[bucket] || []).includes(id);
      },
      patchSettings(patch) {
        dispatch({ type: 'settings/patch', patch });
      },
      patchNotifications(patch) {
        dispatch({ type: 'settings/notifications', patch });
      },
      patchPrivacy(patch) {
        dispatch({ type: 'settings/privacy', patch });
      },
      patchUser(patch) {
        dispatch({ type: 'user/patch', patch });
      },
      appendChat(message) {
        dispatch({ type: 'chat/append', message });
      },
      clearChat() {
        dispatch({ type: 'chat/clear' });
        pushToast('Conversation cleared', 'info');
      },
      resetAll() {
        dispatch({ type: 'state/reset' });
        pushToast('All local data reset', 'info');
      },
    }),
    [pushToast, state.saved],
  );

  const value = useMemo(
    () => ({ ...state, ...derived, theme, toggleTheme, setTheme, actions, pushToast }),
    [state, derived, theme, toggleTheme, setTheme, actions, pushToast],
  );

  const toastValue = useMemo(() => ({ toasts, pushToast, dismissToast }), [toasts, pushToast, dismissToast]);

  return (
    <StoreContext.Provider value={value}>
      <ToastContext.Provider value={toastValue}>{children}</ToastContext.Provider>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside <AppProvider>');
  return ctx;
}

export function useToasts() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToasts must be used inside <AppProvider>');
  return ctx;
}
