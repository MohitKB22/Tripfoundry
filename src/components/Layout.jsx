/** Application shell: sidebar, top bar, global search and toast host. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookMarked,
  Briefcase,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Compass,
  CreditCard,
  Crown,
  FileText,
  Globe2,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Plane,
  PlaneTakeoff,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import { globalSearch } from '../data/index.js';
import { useStore, useToasts } from '../lib/store.jsx';
import { relativeDays } from '../lib/format.js';
import { Avatar, Badge, Button, Toaster, cx } from './ui.jsx';

const PRIMARY_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid, end: true },
  { to: '/planner', label: 'Trip Planner', icon: PlaneTakeoff },
  { to: '/trips', label: 'My Trips', icon: Briefcase },
  { to: '/destinations', label: 'Explore Destinations', icon: Globe2 },
  { to: '/flights', label: 'Flights', icon: Plane },
  { to: '/hotels', label: 'Hotels', icon: Building2 },
  { to: '/weather', label: 'Weather', icon: CloudSun },
  { to: '/assistant', label: 'AI Assistant', icon: Sparkles },
  { to: '/budget', label: 'Budget Planner', icon: Wallet },
  { to: '/itineraries', label: 'Itineraries', icon: Calendar },
  { to: '/documents', label: 'Documents', icon: FileText },
];

const SECONDARY_NAV = [
  { to: '/analytics', label: 'Analytics', icon: BarChart3, badge: 'NEW' },
  { to: '/offers', label: 'Offers & Deals', icon: Tag },
  { to: '/saved', label: 'Saved Items', icon: BookMarked },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

function NavItem({ item, collapsed, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cx(
          'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors',
          collapsed && 'justify-center px-2',
          isActive
            ? 'bg-brand-600 text-white shadow-sm'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
        )
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      {!collapsed ? (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.badge ? (
            <span className="shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
              {item.badge}
            </span>
          ) : null}
        </>
      ) : null}
    </NavLink>
  );
}

function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const { user } = useStore();

  const content = (
    <div className="flex h-full flex-col">
      <div className={cx('flex items-center gap-3 px-4 py-5', collapsed && 'justify-center px-2')}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
          <Plane className="h-5 w-5" aria-hidden="true" />
        </span>
        {!collapsed ? (
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold leading-tight text-slate-900 dark:text-white">AI Travel Planner</p>
            <p className="truncate text-[11.5px] text-slate-500 dark:text-slate-400">Plan smarter. Travel better.</p>
          </div>
        ) : null}
        <button
          type="button"
          onClick={onCloseMobile}
          className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4 scroll-thin" aria-label="Primary">
        {PRIMARY_NAV.map((item) => (
          <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onCloseMobile} />
        ))}
        <div className="my-3 border-t border-slate-200 dark:border-slate-800" />
        {SECONDARY_NAV.map((item) => (
          <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onCloseMobile} />
        ))}
      </nav>

      {!collapsed ? (
        <div className="px-3 pb-3">
          <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-brand-50 p-4 dark:from-violet-500/10 dark:to-brand-500/10">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              <p className="text-[13.5px] font-semibold text-slate-900 dark:text-white">Upgrade to Premium</p>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-slate-600 dark:text-slate-400">
              Unlock exclusive deals, AI insights and premium support.
            </p>
            <Button
              as={Link}
              to="/settings?tab=plan"
              className="mt-3 w-full bg-gradient-to-r from-violet-600 to-brand-600 hover:from-violet-700 hover:to-brand-700"
              size="sm"
              onClick={onCloseMobile}
            >
              Upgrade Now
            </Button>
          </div>
        </div>
      ) : null}

      <div className="border-t border-slate-200 px-3 py-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={cx(
            'hidden w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 lg:flex dark:text-slate-400 dark:hover:bg-slate-800',
            collapsed && 'justify-center px-2',
          )}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          {!collapsed ? <span>Collapse</span> : null}
        </button>
        <div className={cx('flex items-center gap-2.5 px-1 pt-2 lg:hidden', collapsed && 'justify-center')}>
          <Avatar name={user.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">{user.name}</p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{user.tier}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cx(
          'hidden shrink-0 border-r border-slate-200 bg-white transition-[width] duration-200 lg:block dark:border-slate-800 dark:bg-slate-900',
          collapsed ? 'w-[76px]' : 'w-[264px]',
        )}
      >
        <div className="sticky top-0 h-screen">{content}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-900/50" onClick={onCloseMobile} />
          <div className="relative h-full w-[280px] border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {content}
          </div>
        </div>
      ) : null}
    </>
  );
}

function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  const results = useMemo(() => globalSearch(query, 8), [query]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => setHighlight(0), [query]);

  const go = useCallback(
    (result) => {
      if (!result) return;
      navigate(result.to);
      setQuery('');
      setOpen(false);
      inputRef.current?.blur();
    },
    [navigate],
  );

  const onKeyDown = (e) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => (h + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => (h - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(results[highlight]);
    }
  };

  return (
    <div ref={wrapRef} className="relative w-full max-w-lg">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search destinations, trips, hotels, flights…"
        aria-label="Global search"
        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-16 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
      />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:block dark:border-slate-700 dark:bg-slate-900">
        Ctrl /
      </kbd>

      {open && query.trim().length >= 2 ? (
        <div className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lift animate-fadeIn dark:border-slate-700 dark:bg-slate-900">
          {results.length ? (
            <ul className="max-h-[60vh] overflow-y-auto py-1.5 scroll-thin">
              {results.map((r, i) => (
                <li key={`${r.type}-${r.id}`}>
                  <button
                    type="button"
                    onMouseEnter={() => setHighlight(i)}
                    onClick={() => go(r)}
                    className={cx(
                      'flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors',
                      i === highlight ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-slate-900 dark:text-white">{r.title}</span>
                      <span className="block truncate text-[12px] text-slate-500 dark:text-slate-400">{r.subtitle}</span>
                    </span>
                    <Badge tone="neutral">{r.type}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-5 text-center text-[13px] text-slate-500 dark:text-slate-400">
              Nothing matched &ldquo;{query}&rdquo;. Try a country, city or hotel name.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const { upcoming, documents } = useStore();
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const items = useMemo(() => {
    const list = upcoming.slice(0, 3).map((t) => ({
      id: `trip-${t.id}`,
      title: `${t.title} starts ${relativeDays(t.startDate)}`,
      detail: `${t.city}, ${t.country} · ${t.travellers} travellers`,
      to: `/trips/${t.id}`,
    }));
    const expiring = documents.filter((d) => d.expiryDate && d.expiryDate < '2027-01-01').slice(0, 2);
    expiring.forEach((d) =>
      list.push({ id: `doc-${d.id}`, title: `${d.type} expires ${d.expiryDate}`, detail: d.name, to: '/documents' }),
    );
    return list.slice(0, 5);
  }, [upcoming, documents]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications (${items.length})`}
        className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
      >
        <Bell className="h-[18px] w-[18px]" />
        {items.length ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {items.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-40 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lift animate-fadeIn dark:border-slate-700 dark:bg-slate-900">
          <p className="border-b border-slate-200 px-4 py-3 text-[13px] font-semibold text-slate-900 dark:border-slate-800 dark:text-white">
            Notifications
          </p>
          {items.length ? (
            <ul className="max-h-80 overflow-y-auto scroll-thin">
              {items.map((n) => (
                <li key={n.id}>
                  <Link
                    to={n.to}
                    onClick={() => setOpen(false)}
                    className="block px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <p className="text-[13px] font-medium text-slate-900 dark:text-white">{n.title}</p>
                    <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">{n.detail}</p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-[13px] text-slate-500">You&rsquo;re all caught up.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function UserMenu() {
  const [open, setOpen] = useState(false);
  const { user, actions } = useStore();
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
        aria-label="Account menu"
      >
        <Avatar name={user.name} size="sm" />
        <span className="hidden min-w-0 text-left sm:block">
          <span className="block truncate text-[13px] font-semibold leading-tight text-slate-900 dark:text-white">{user.name}</span>
          <span className="block truncate text-[11.5px] leading-tight text-slate-500 dark:text-slate-400">{user.tier}</span>
        </span>
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-40 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lift animate-fadeIn dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
            <p className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">{user.name}</p>
            <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
              {user.email || `${user.tier} · ${user.homeCity}`}
            </p>
          </div>
          <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
            <SettingsIcon className="h-4 w-4" /> Settings
          </Link>
          <Link to="/budget" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
            <CreditCard className="h-4 w-4" /> Billing & budget
          </Link>
          <button
            type="button"
            onClick={() => {
              actions.resetAll();
              setOpen(false);
            }}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
          >
            <LogOut className="h-4 w-4" /> Reset local data
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Topbar({ onOpenMobile }) {
  const { theme, toggleTheme } = useStore();
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onOpenMobile}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <GlobalSearch />
        <div className="ml-auto flex items-center gap-2">
          <NotificationsMenu />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
          >
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

export function AppLayout({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { toasts, dismissToast } = useToasts();
  const { pathname } = useLocation();

  // Close the mobile drawer and return to the top of the page on navigation.
  useEffect(() => {
    setMobileOpen(false);
    try {
      window.scrollTo(0, 0);
    } catch {
      /* not available in some embedded/test environments */
    }
  }, [pathname]);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobile={() => setMobileOpen(true)} />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6">{children}</main>
        <footer className="border-t border-slate-200 px-4 py-4 sm:px-6 dark:border-slate-800">
          <div className="flex flex-col items-center justify-between gap-3 text-[12.5px] text-slate-500 sm:flex-row dark:text-slate-400">
            <p>AI Travel Planner © {new Date().getFullYear()}</p>
            <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <Link to="/settings?tab=about" className="hover:text-slate-800 dark:hover:text-slate-200">Documentation</Link>
              <Link to="/assistant" className="hover:text-slate-800 dark:hover:text-slate-200">Help Center</Link>
              <Link to="/settings?tab=privacy" className="hover:text-slate-800 dark:hover:text-slate-200">Privacy Policy</Link>
              <Link to="/settings?tab=about" className="hover:text-slate-800 dark:hover:text-slate-200">Terms of Service</Link>
            </nav>
            <p className="flex items-center gap-1.5">
              Made with <span className="text-rose-500">♥</span> for travellers
            </p>
          </div>
        </footer>
      </div>
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, breadcrumb }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {breadcrumb ? <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] text-slate-500 dark:text-slate-400">{breadcrumb}</div> : null}
        <h1 className="truncate text-[22px] font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">{title}</h1>
        {subtitle ? <p className="mt-1 text-[13.5px] text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export { Compass };
