/** Reusable presentational primitives. No business logic lives here. */
import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, Star, X } from 'lucide-react';

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

/* -------------------------------------------------------------------------- */
/* Card                                                                       */
/* -------------------------------------------------------------------------- */
export function Card({ className, children, hover = false, as: Tag = 'div', ...rest }) {
  return (
    <Tag className={cx('card', hover && 'card-hover', className)} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({ title, subtitle, action, className, icon: Icon }) {
  return (
    <div className={cx('flex items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="min-w-0">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900 dark:text-white">
          {Icon ? <Icon className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" /> : null}
          <span className="truncate">{title}</span>
        </h3>
        {subtitle ? <p className="mt-0.5 truncate text-[13px] text-slate-500 dark:text-slate-400">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Button                                                                     */
/* -------------------------------------------------------------------------- */
const BUTTON_VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 shadow-sm disabled:bg-brand-300',
  secondary:
    'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 active:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700',
  ghost: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 active:bg-rose-800',
  subtle: 'bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/10 dark:text-brand-300 dark:hover:bg-brand-500/20',
};

const BUTTON_SIZES = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-[15px] gap-2 rounded-xl',
  icon: 'h-9 w-9 rounded-lg justify-center',
};

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', className, children, icon: Icon, iconRight: IconRight, as: Tag = 'button', ...rest },
  ref,
) {
  return (
    <Tag
      ref={ref}
      className={cx(
        'inline-flex select-none items-center justify-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary,
        BUTTON_SIZES[size] || BUTTON_SIZES.md,
        className,
      )}
      {...(Tag === 'button' ? { type: rest.type || 'button' } : null)}
      {...rest}
    >
      {Icon ? <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" /> : null}
      {children}
      {IconRight ? <IconRight className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" /> : null}
    </Tag>
  );
});

/* -------------------------------------------------------------------------- */
/* Badge                                                                      */
/* -------------------------------------------------------------------------- */
const BADGE_TONES = {
  neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  brand: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  warning: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  danger: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  purple: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
};

export function Badge({ tone = 'neutral', className, children, icon: Icon }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold',
        BADGE_TONES[tone] || BADGE_TONES.neutral,
        className,
      )}
    >
      {Icon ? <Icon className="h-3 w-3" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Form controls                                                              */
/* -------------------------------------------------------------------------- */
const FIELD_BASE =
  'w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-brand-500 disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800';

export function Field({ label, hint, error, children, className, htmlFor }) {
  return (
    <div className={cx('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={htmlFor} className="block text-[13px] font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
      ) : null}
      {children}
      {error ? <p className="text-[12px] font-medium text-rose-600 dark:text-rose-400">{error}</p> : null}
      {hint && !error ? <p className="text-[12px] text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(FIELD_BASE, 'h-10', className)} {...rest} />;
});

export const Textarea = forwardRef(function Textarea({ className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx(FIELD_BASE, 'py-2 leading-relaxed', className)} {...rest} />;
});

export function Select({ className, options = [], value, onChange, placeholder, ...rest }) {
  return (
    <div className="relative">
      <select
        className={cx(FIELD_BASE, 'h-10 appearance-none pr-9', className)}
        value={value}
        onChange={onChange}
        {...rest}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((opt) => {
          const val = typeof opt === 'object' ? opt.value : opt;
          const label = typeof opt === 'object' ? opt.label : opt;
          return (
            <option key={String(val)} value={val}>
              {label}
            </option>
          );
        })}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className, onClear, ...rest }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="search"
        className={cx(FIELD_BASE, 'h-10 pl-9 pr-9')}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        {...rest}
      />
      {value ? (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-slate-800 dark:text-slate-200">
          {label}
        </label>
        {description ? <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">{description}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}

export function RangeInput({ min, max, step = 1, value, onChange, className, ...rest }) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={onChange}
      className={cx(
        'h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-brand-600 dark:bg-slate-700',
        className,
      )}
      {...rest}
    />
  );
}

export function SegmentedControl({ options, value, onChange, size = 'md', className }) {
  return (
    <div
      role="tablist"
      className={cx(
        'inline-flex items-center gap-0.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800',
        className,
      )}
    >
      {options.map((opt) => {
        const val = typeof opt === 'object' ? opt.value : opt;
        const label = typeof opt === 'object' ? opt.label : opt;
        const active = val === value;
        return (
          <button
            key={String(val)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(val)}
            className={cx(
              'rounded-lg font-medium transition-colors',
              size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13px]',
              active
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function Checkbox({ checked, onChange, label, count }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 py-1 text-sm text-slate-700 dark:text-slate-300">
      <span
        className={cx(
          'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors',
          checked ? 'border-brand-600 bg-brand-600' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800',
        )}
      >
        {checked ? <Check className="h-3 w-3 text-white" strokeWidth={3} /> : null}
      </span>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined ? <span className="text-[12px] tabular-nums text-slate-400">{count}</span> : null}
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* Feedback / layout helpers                                                  */
/* -------------------------------------------------------------------------- */
export function ProgressBar({ value, max = 100, tone = 'brand', className, showLabel = false }) {
  const pctValue = Math.max(0, Math.min(100, (Number(value) / Number(max || 1)) * 100));
  const tones = {
    brand: 'bg-brand-600',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
  };
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className={cx('h-full rounded-full transition-[width] duration-500', tones[tone] || tones.brand)}
          style={{ width: `${pctValue}%` }}
          role="progressbar"
          aria-valuenow={Math.round(pctValue)}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      {showLabel ? (
        <span className="w-9 shrink-0 text-right text-[12px] font-semibold tabular-nums text-slate-600 dark:text-slate-400">
          {Math.round(pctValue)}%
        </span>
      ) : null}
    </div>
  );
}

export function Rating({ value = 0, count, size = 'sm', showValue = true }) {
  const dim = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  return (
    <span className="inline-flex items-center gap-1">
      <Star className={cx(dim, 'fill-amber-400 text-amber-400')} aria-hidden="true" />
      {showValue ? (
        <span className="text-[13px] font-semibold tabular-nums text-slate-800 dark:text-slate-200">
          {Number(value).toFixed(1)}
        </span>
      ) : null}
      {count !== undefined ? (
        <span className="text-[12px] text-slate-400">({Number(count).toLocaleString('en-IN')})</span>
      ) : null}
    </span>
  );
}

export function Stars({ count = 0 }) {
  return (
    <span className="inline-flex" aria-label={`${count} star`}>
      {Array.from({ length: Math.max(0, Math.min(5, count)) }, (_, i) => (
        <Star key={i} className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
      ))}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {Icon ? (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
      ) : null}
      <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[13px] text-slate-500 dark:text-slate-400">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cx('animate-pulseSoft rounded-lg bg-slate-200 dark:bg-slate-800', className)} />;
}

export function Tabs({ tabs, active, onChange, className }) {
  return (
    <div className={cx('flex gap-1 overflow-x-auto no-scrollbar border-b border-slate-200 dark:border-slate-800', className)} role="tablist">
      {tabs.map((tab) => {
        const val = typeof tab === 'object' ? tab.value : tab;
        const label = typeof tab === 'object' ? tab.label : tab;
        const count = typeof tab === 'object' ? tab.count : undefined;
        const isActive = val === active;
        return (
          <button
            key={String(val)}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(val)}
            className={cx(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors',
              isActive
                ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
            )}
          >
            {label}
            {count !== undefined ? (
              <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal                                                                      */
/* -------------------------------------------------------------------------- */
export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => panelRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl outline-none animate-slideUp sm:rounded-2xl dark:bg-slate-900',
          widths[size] || widths.md,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
            {description ? <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scroll-thin">{children}</div>
        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/60">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

/* -------------------------------------------------------------------------- */
/* Toaster                                                                    */
/* -------------------------------------------------------------------------- */
export function Toaster({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  const tones = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
    info: 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100',
    error: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200',
  };
  return createPortal(
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-xs flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cx(
            'pointer-events-auto flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-[13px] font-medium shadow-lift animate-slideUp',
            tones[t.tone] || tones.info,
          )}
        >
          <span className="flex-1">{t.message}</span>
          <button type="button" onClick={() => onDismiss(t.id)} aria-label="Dismiss" className="opacity-60 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/* -------------------------------------------------------------------------- */
/* Procedural destination artwork                                             */
/* -------------------------------------------------------------------------- */
const SCENE_PALETTES = [
  ['#0ea5e9', '#38bdf8', '#7dd3fc'],
  ['#6366f1', '#818cf8', '#c7d2fe'],
  ['#f97316', '#fb923c', '#fed7aa'],
  ['#10b981', '#34d399', '#a7f3d0'],
  ['#8b5cf6', '#a78bfa', '#ddd6fe'],
  ['#ec4899', '#f472b6', '#fbcfe8'],
  ['#14b8a6', '#2dd4bf', '#99f6e4'],
  ['#ef4444', '#f87171', '#fecaca'],
];

function hashString(value) {
  let hash = 2166136261;
  const text = String(value || '');
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function sceneKind(tags = []) {
  const set = new Set(tags);
  if (set.has('snow') || set.has('mountains') || set.has('trekking') || set.has('fjords') || set.has('glacier')) return 'mountain';
  if (set.has('beach') || set.has('islands') || set.has('surf') || set.has('diving') || set.has('overwater')) return 'beach';
  if (set.has('desert') || set.has('safari') || set.has('outback')) return 'desert';
  if (set.has('nature') || set.has('waterfalls') || set.has('amazon') || set.has('lakes') || set.has('wildlife')) return 'forest';
  if (set.has('aurora') || set.has('arctic')) return 'aurora';
  return 'city';
}

/**
 * Deterministic SVG artwork for a destination. Renders instantly, works
 * offline and never 404s — no remote image dependency anywhere in the app.
 */
export function SceneImage({ seed, tags = [], className, label, rounded = 'rounded-xl' }) {
  const hash = hashString(seed);
  const palette = SCENE_PALETTES[hash % SCENE_PALETTES.length];
  const kind = sceneKind(tags);
  const gid = `sc-${hash % 100000}`;
  const jitter = (n) => ((hash >> n) % 100) / 100;

  return (
    <div className={cx('relative overflow-hidden', rounded, className)} aria-label={label} role="img">
      <svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
        <defs>
          <linearGradient id={`${gid}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette[0]} />
            <stop offset="100%" stopColor={palette[2]} />
          </linearGradient>
          <linearGradient id={`${gid}-fg`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette[1]} stopOpacity="0.95" />
            <stop offset="100%" stopColor={palette[0]} stopOpacity="0.75" />
          </linearGradient>
        </defs>
        <rect width="400" height="240" fill={`url(#${gid}-sky)`} />
        <circle cx={60 + jitter(3) * 260} cy={54 + jitter(5) * 20} r="26" fill="#fff" opacity="0.55" />

        {kind === 'mountain' ? (
          <>
            <path d="M0 240 L92 96 L150 156 L214 68 L300 178 L400 118 L400 240Z" fill={`url(#${gid}-fg)`} />
            <path d="M214 68 L246 108 L214 118 L188 104Z" fill="#fff" opacity="0.85" />
            <path d="M92 96 L114 126 L92 132 L74 122Z" fill="#fff" opacity="0.8" />
            <path d="M0 240 L120 176 L240 216 L400 168 L400 240Z" fill="#0f172a" opacity="0.22" />
          </>
        ) : null}

        {kind === 'beach' ? (
          <>
            <rect y="150" width="400" height="90" fill={`url(#${gid}-fg)`} />
            <path d="M0 176 Q50 166 100 176 T200 176 T300 176 T400 176 L400 190 L0 190Z" fill="#fff" opacity="0.35" />
            <path d="M0 240 Q120 198 260 214 T400 206 L400 240Z" fill="#fde68a" opacity="0.9" />
            <path d="M318 214 L318 152" stroke="#065f46" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
            <path d="M318 152 q-30 -14 -44 4 q26 -6 44 6 q10 -22 40 -14 q-24 2 -40 4" fill="#059669" opacity="0.9" />
          </>
        ) : null}

        {kind === 'desert' ? (
          <>
            <circle cx="310" cy="66" r="30" fill="#fef3c7" opacity="0.9" />
            <path d="M0 240 Q80 168 176 200 T320 178 T400 200 L400 240Z" fill="#f59e0b" opacity="0.85" />
            <path d="M0 240 Q120 200 220 224 T400 218 L400 240Z" fill="#b45309" opacity="0.7" />
          </>
        ) : null}

        {kind === 'forest' ? (
          <>
            <path d="M0 240 Q100 150 200 190 T400 160 L400 240Z" fill={`url(#${gid}-fg)`} />
            {[40, 100, 160, 240, 310, 366].map((x, i) => (
              <g key={x} transform={`translate(${x} ${196 - (i % 3) * 12})`}>
                <path d="M0 0 L-16 30 L16 30Z" fill="#065f46" opacity="0.85" />
                <path d="M0 -14 L-12 12 L12 12Z" fill="#047857" opacity="0.9" />
              </g>
            ))}
          </>
        ) : null}

        {kind === 'aurora' ? (
          <>
            <path d="M-20 90 Q80 30 180 82 T420 60 L420 130 Q300 90 180 128 T-20 140Z" fill="#4ade80" opacity="0.45" />
            <path d="M-20 116 Q100 62 200 108 T420 92 L420 148 Q280 116 160 152 T-20 160Z" fill="#a78bfa" opacity="0.4" />
            <path d="M0 240 L80 186 L180 214 L280 178 L400 210 L400 240Z" fill="#0f172a" opacity="0.7" />
          </>
        ) : null}

        {kind === 'city' ? (
          <>
            <path d="M0 240 L0 168 L36 168 L36 138 L74 138 L74 178 L112 178 L112 116 L150 116 L150 158 L196 158 L196 96 L236 96 L236 150 L282 150 L282 126 L322 126 L322 172 L360 172 L360 144 L400 144 L400 240Z" fill={`url(#${gid}-fg)`} />
            {[20, 58, 96, 134, 172, 214, 256, 300, 342, 380].map((x, i) => (
              <rect key={x} x={x} y={186 - (i % 4) * 14} width="7" height="7" fill="#fef08a" opacity="0.8" />
            ))}
            <path d="M0 240 L400 240 L400 214 L0 222Z" fill="#0f172a" opacity="0.25" />
          </>
        ) : null}
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Misc                                                                       */
/* -------------------------------------------------------------------------- */
export function Avatar({ name, size = 'md', className, tone = 'brand' }) {
  const dims = { sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-[13px]', lg: 'h-14 w-14 text-base' };
  const tones = {
    brand: 'bg-gradient-to-br from-brand-500 to-brand-700 text-white',
    slate: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  };
  const text = String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        dims[size] || dims.md,
        tones[tone] || tones.brand,
        className,
      )}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}

export function KeyValue({ label, value, className }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-3 py-1.5', className)}>
      <span className="text-[13px] text-slate-500 dark:text-slate-400">{label}</span>
      <span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{value}</span>
    </div>
  );
}

/** Small helper for pages that need a "load more" button over a long list. */
export function useIncremental(list, step = 12) {
  const [limit, setLimit] = useState(step);
  useEffect(() => {
    setLimit(step);
  }, [list, step]);
  return {
    visible: list.slice(0, limit),
    hasMore: list.length > limit,
    loadMore: () => setLimit((n) => n + step),
    remaining: Math.max(0, list.length - limit),
  };
}
