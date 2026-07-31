/** Formatting helpers. Every function is total — no input throws. */

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export { MONTH_NAMES, MONTH_FULL };

/** Indian-format currency: ₹2,45,680 */
export function inr(value, { compact = false, decimals = 0 } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '₹0';
  if (compact) {
    const abs = Math.abs(n);
    if (abs >= 1e7) return `₹${(n / 1e7).toFixed(abs >= 1e8 ? 0 : 1)}Cr`;
    if (abs >= 1e5) return `₹${(n / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`;
    if (abs >= 1e3) return `₹${(n / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  }
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: decimals,
      minimumFractionDigits: decimals,
    }).format(n);
  } catch {
    return `₹${Math.round(n).toLocaleString('en-IN')}`;
  }
}

/** Formats a number in a foreign currency using its symbol. */
export function money(value, symbol = '₹', decimals = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return `${symbol}0`;
  return `${symbol}${n.toLocaleString('en-IN', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  })}`;
}

export function num(value, decimals = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('en-IN', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
}

export function pct(value, decimals = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0%';
  return `${n.toFixed(decimals)}%`;
}

/** Parses YYYY-MM-DD as a *local* date so no timezone drift occurs. */
export function parseDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toISODate(date) {
  const d = date instanceof Date ? date : parseDate(date);
  if (!d) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "25 Aug 2026" */
export function formatDate(value, { withYear = true, long = false } = {}) {
  const d = parseDate(value);
  if (!d) return '—';
  const month = long ? MONTH_FULL[d.getMonth()] : MONTH_NAMES[d.getMonth()];
  return withYear ? `${d.getDate()} ${month} ${d.getFullYear()}` : `${d.getDate()} ${month}`;
}

/** "25 Aug – 01 Sep 2026" */
export function formatDateRange(start, end) {
  const a = parseDate(start);
  const b = parseDate(end);
  if (!a || !b) return '—';
  const sameYear = a.getFullYear() === b.getFullYear();
  const left = `${String(a.getDate()).padStart(2, '0')} ${MONTH_NAMES[a.getMonth()]}${sameYear ? '' : ` ${a.getFullYear()}`}`;
  const right = `${String(b.getDate()).padStart(2, '0')} ${MONTH_NAMES[b.getMonth()]} ${b.getFullYear()}`;
  return `${left} – ${right}`;
}

export function daysBetween(start, end) {
  const a = parseDate(start);
  const b = parseDate(end);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function addDays(value, days) {
  const d = parseDate(value);
  if (!d) return null;
  const next = new Date(d.getTime());
  next.setDate(next.getDate() + Number(days || 0));
  return next;
}

/** Whole days from today (negative = in the past). */
export function daysFromToday(value) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return daysBetween(today, value);
}

export function relativeDays(value) {
  const d = daysFromToday(value);
  if (!Number.isFinite(d)) return '—';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d > 0) return `in ${d} day${d === 1 ? '' : 's'}`;
  return `${Math.abs(d)} days ago`;
}

/** "2h 45m" from a minute count. */
export function duration(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (!h) return `${rest}m`;
  if (!rest) return `${h}h`;
  return `${h}h ${rest}m`;
}

export function plural(count, singular, pluralForm) {
  const n = Number(count) || 0;
  return `${n} ${n === 1 ? singular : pluralForm || `${singular}s`}`;
}

export function titleCase(value) {
  return String(value || '')
    .split(/[\s-_]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}
