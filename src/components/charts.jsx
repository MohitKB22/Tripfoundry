/**
 * Hand-rolled SVG charts.
 *
 * No charting dependency: every chart is a pure function of its props, scales
 * to its container, respects dark mode and degrades to an empty state when
 * given no data.
 */
import { useId, useMemo, useState } from 'react';
import { cx } from './ui.jsx';

export const CHART_COLORS = [
  '#2563eb', '#8b5cf6', '#f97316', '#f59e0b', '#10b981',
  '#ec4899', '#06b6d4', '#ef4444', '#6366f1', '#84cc16',
];

function safeNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/* -------------------------------------------------------------------------- */
/* Donut                                                                      */
/* -------------------------------------------------------------------------- */
export function DonutChart({ data = [], size = 200, thickness = 26, centerLabel, centerValue, onSelect, activeKey }) {
  const rows = data.map((d, i) => ({ ...d, value: safeNumber(d.value), color: d.color || CHART_COLORS[i % CHART_COLORS.length] }));
  const total = rows.reduce((sum, d) => sum + d.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;

  if (!rows.length || total <= 0) {
    return (
      <div
        className="flex items-center justify-center rounded-full border-[10px] border-slate-100 text-[13px] text-slate-400 dark:border-slate-800"
        style={{ width: size, height: size }}
      >
        No data
      </div>
    );
  }

  let offset = 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness} className="stroke-slate-100 dark:stroke-slate-800" />
        {rows.map((d) => {
          const fraction = d.value / total;
          const dash = fraction * circumference;
          const el = (
            <circle
              key={d.key || d.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={d.color}
              strokeWidth={activeKey && activeKey === (d.key || d.label) ? thickness + 5 : thickness}
              strokeDasharray={`${Math.max(0, dash - 2)} ${circumference}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              className={cx('transition-all duration-300', onSelect && 'cursor-pointer')}
              onClick={onSelect ? () => onSelect(d.key || d.label) : undefined}
            >
              <title>{`${d.label}: ${Math.round(fraction * 100)}%`}</title>
            </circle>
          );
          offset += dash;
          return el;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {centerValue ? (
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">{centerValue}</span>
        ) : null}
        {centerLabel ? <span className="text-[12px] text-slate-500 dark:text-slate-400">{centerLabel}</span> : null}
      </div>
    </div>
  );
}

export function ChartLegend({ data = [], format, className, onSelect, activeKey }) {
  const total = data.reduce((sum, d) => sum + safeNumber(d.value), 0) || 1;
  return (
    <ul className={cx('space-y-2.5', className)}>
      {data.map((d, i) => {
        const key = d.key || d.label;
        return (
          <li key={key}>
            <button
              type="button"
              onClick={onSelect ? () => onSelect(key) : undefined}
              className={cx(
                'flex w-full items-center gap-2.5 rounded-lg px-1 py-0.5 text-left transition-colors',
                onSelect && 'hover:bg-slate-50 dark:hover:bg-slate-800',
                activeKey === key && 'bg-slate-50 dark:bg-slate-800',
              )}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: d.color || CHART_COLORS[i % CHART_COLORS.length] }}
              />
              <span className="min-w-0 flex-1 truncate text-[13px] text-slate-600 dark:text-slate-300">{d.label}</span>
              <span className="shrink-0 text-[12px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {Math.round((safeNumber(d.value) / total) * 100)}%
              </span>
              <span className="w-20 shrink-0 text-right text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                {format ? format(d.value) : d.value}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/* Bars                                                                       */
/* -------------------------------------------------------------------------- */
export function BarChart({ data = [], height = 200, format, color = '#2563eb', horizontal = false }) {
  const rows = data.map((d) => ({ ...d, value: safeNumber(d.value) }));
  const max = Math.max(1, ...rows.map((d) => d.value));

  if (!rows.length) {
    return <div className="flex items-center justify-center text-[13px] text-slate-400" style={{ height }}>No data</div>;
  }

  if (horizontal) {
    return (
      <div className="space-y-2.5">
        {rows.map((d, i) => (
          <div key={d.label} className="flex items-center gap-3">
            <span className="w-24 shrink-0 truncate text-[12px] text-slate-500 dark:text-slate-400" title={d.label}>
              {d.label}
            </span>
            <div className="h-5 flex-1 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-md transition-[width] duration-500"
                style={{ width: `${(d.value / max) * 100}%`, background: d.color || CHART_COLORS[i % CHART_COLORS.length] }}
              />
            </div>
            <span className="w-16 shrink-0 text-right text-[12px] font-semibold tabular-nums text-slate-700 dark:text-slate-300">
              {format ? format(d.value) : d.value}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {rows.map((d) => (
        <div key={d.label} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <span className="text-[10px] font-semibold tabular-nums text-slate-500 opacity-0 transition-opacity group-hover:opacity-100 dark:text-slate-400">
            {format ? format(d.value) : d.value}
          </span>
          <div
            className="w-full rounded-t-md transition-all duration-500 group-hover:opacity-80"
            style={{
              height: `${Math.max(2, (d.value / max) * (height - 40))}px`,
              background: d.color || color,
            }}
            title={`${d.label}: ${format ? format(d.value) : d.value}`}
          />
          <span className="w-full truncate text-center text-[10px] text-slate-500 dark:text-slate-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Line / area                                                                */
/* -------------------------------------------------------------------------- */
export function AreaChart({
  series = [],
  labels = [],
  height = 220,
  format,
  showDots = true,
  colors = CHART_COLORS,
}) {
  const uid = useId().replace(/:/g, '');
  const [hover, setHover] = useState(-1);

  const { paths, max, min, width } = useMemo(() => {
    const w = 600;
    const values = series.flatMap((s) => s.data.map(safeNumber));
    const hi = Math.max(1, ...values);
    const lo = Math.min(0, ...values);
    const span = hi - lo || 1;
    const count = Math.max(...series.map((s) => s.data.length), 1);
    const stepX = count > 1 ? w / (count - 1) : w;
    const inner = height - 34;

    const built = series.map((s, si) => {
      const points = s.data.map((v, i) => {
        const x = i * stepX;
        const y = 8 + inner - ((safeNumber(v) - lo) / span) * inner;
        return [x, y];
      });
      const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
      const area = points.length
        ? `${line} L${points[points.length - 1][0].toFixed(1)},${(inner + 8).toFixed(1)} L0,${(inner + 8).toFixed(1)} Z`
        : '';
      return { ...s, points, line, area, color: s.color || colors[si % colors.length] };
    });
    return { paths: built, max: hi, min: lo, width: w };
  }, [series, height, colors]);

  if (!series.length || !series[0].data.length) {
    return <div className="flex items-center justify-center text-[13px] text-slate-400" style={{ height }}>No data</div>;
  }

  const count = series[0].data.length;

  return (
    <div className="relative w-full" style={{ height }}>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <defs>
          {paths.map((p, i) => (
            <linearGradient key={p.name} id={`${uid}-g${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={p.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={p.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1="0"
            x2={width}
            y1={8 + f * (height - 34)}
            y2={8 + f * (height - 34)}
            className="stroke-slate-100 dark:stroke-slate-800"
            strokeWidth="1"
          />
        ))}
        {paths.map((p, i) => (
          <g key={p.name}>
            <path d={p.area} fill={`url(#${uid}-g${i})`} />
            <path d={p.line} fill="none" stroke={p.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {showDots
              ? p.points.map(([x, y], idx) => (
                <circle
                  key={idx}
                  cx={x}
                  cy={y}
                  r={hover === idx ? 5 : 3}
                  fill="#fff"
                  stroke={p.color}
                  strokeWidth="2.5"
                  className="transition-all"
                />
              ))
              : null}
          </g>
        ))}
        {Array.from({ length: count }, (_, i) => (
          <rect
            key={i}
            x={(i - 0.5) * (width / Math.max(1, count - 1))}
            y="0"
            width={width / Math.max(1, count - 1)}
            height={height}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(-1)}
          />
        ))}
      </svg>

      {labels.length ? (
        <div className="mt-1 flex justify-between text-[10px] text-slate-400">
          {labels.map((l, i) => (
            <span key={`${l}-${i}`} className={cx(count > 8 && i % 2 ? 'invisible sm:visible' : '')}>
              {l}
            </span>
          ))}
        </div>
      ) : null}

      {hover >= 0 ? (
        <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] shadow-lift dark:border-slate-700 dark:bg-slate-800">
          <p className="font-semibold text-slate-900 dark:text-white">{labels[hover] ?? `#${hover + 1}`}</p>
          {paths.map((p) => (
            <p key={p.name} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              {p.name}: <strong className="tabular-nums">{format ? format(p.data[hover]) : p.data[hover]}</strong>
            </p>
          ))}
        </div>
      ) : null}
      <span className="sr-only">{`Range ${min} to ${max}`}</span>
    </div>
  );
}

export function Sparkline({ data = [], color = '#2563eb', width = 96, height = 28 }) {
  const values = data.map(safeNumber);
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const d = values
    .map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Dotted world map with pins                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Equirectangular land mask.
 *
 * 72 columns of 5° longitude (-180°…180°) by 30 rows of 5° latitude
 * (85°N…-65°S). A "#" marks a cell containing land. The map is cropped below
 * 65°S — Antarctica carries no destinations and would leave a dead band at the
 * bottom of every card.
 *
 * Pins use the identical projection, so a pin always lands on the dots for its
 * own coordinates. `worldMapGeometry` is exported so tests can assert that.
 */
const LAND_MASK = [
  '..............#########.#########.......................................',
  '...........############..#########.....####...........#####.............',
  '....####.###############.#########.....####.############################',
  '...######################.########...###################################',
  '..################...#######...###..####################################',
  '..################...#####........##.###################################',
  '..####.###################........######################################',
  '...........##############..........################################.#...',
  '...........############.#.........########.##..###################......',
  '...........###########............##.##.#########################.......',
  '............#########.............###############################.......',
  '.............#####..#............############################...........',
  '...............###.###..........################.############...........',
  '...............###.#####........################..########..##..........',
  '.................###.####.......##############....###..###..##..........',
  '...................######........#############......#..###..##..........',
  '....................#######.......############.........#####............',
  '...................###########.......########..........########.........',
  '...................###########........#######...........#########.......',
  '....................##########........#########..........########.......',
  '.....................########.........#########.............######......',
  '......................#######.........######.##...........#########.....',
  '.....................######............####...............#########.....',
  '.....................#####.............####................########.....',
  '.....................####.......................................##....##',
  '.....................###.........................................#...###',
  '.....................##..............................................#..',
  '.....................##.................................................',
  '......................#.................................................',
  '........................................................................',
];

const MASK_ROWS = LAND_MASK.length; // 30
const MASK_COLS = LAND_MASK[0].length; // 72
const LAT_TOP = 85;
const LAT_BOTTOM = -65;
const LAT_SPAN = LAT_TOP - LAT_BOTTOM; // 150
const CELL = 10; // px per 5° cell — square cells keep the dot grid even
const MAP_W = MASK_COLS * CELL; // 720
const MAP_H = MASK_ROWS * CELL; // 300

/**
 * Longitude/latitude to viewBox coordinates.
 *
 * Latitudes outside the cropped band clamp to the frame. Longitudes wrap, and
 * a positive antimeridian (180°, or 540°) resolves to the right-hand edge
 * rather than jumping to the left — otherwise a pin at 180°E would render on
 * the opposite side of the map from its neighbours.
 */
export function projectToMap(lat, lng) {
  const safeLat = Number.isFinite(Number(lat)) ? Number(lat) : 0;
  const safeLng = Number.isFinite(Number(lng)) ? Number(lng) : 0;
  let wrapped = ((((safeLng + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && safeLng > 0) wrapped = 180;
  const x = ((wrapped + 180) / 360) * MAP_W;
  const yRatio = Math.min(1, Math.max(0, (LAT_TOP - safeLat) / LAT_SPAN));
  return [x, yRatio * MAP_H];
}

export const worldMapGeometry = Object.freeze({
  mask: LAND_MASK,
  rows: MASK_ROWS,
  cols: MASK_COLS,
  width: MAP_W,
  height: MAP_H,
  cell: CELL,
  project: projectToMap,
  /** True when the given coordinates fall on a land cell. */
  isOnLand(lat, lng) {
    const [x, y] = projectToMap(lat, lng);
    const col = Math.min(MASK_COLS - 1, Math.max(0, Math.floor(x / CELL)));
    const row = Math.min(MASK_ROWS - 1, Math.max(0, Math.floor(y / CELL)));
    return LAND_MASK[row][col] === '#';
  },
});

const LAND_DOTS = (() => {
  const out = [];
  for (let r = 0; r < MASK_ROWS; r += 1) {
    for (let c = 0; c < MASK_COLS; c += 1) {
      if (LAND_MASK[r][c] === '#') out.push([c * CELL + CELL / 2, r * CELL + CELL / 2]);
    }
  }
  return out;
})();

export function WorldMap({ pins = [], onSelect, activeId, className }) {
  // Keep pins clear of the frame edges so the marker head is never clipped.
  const placed = useMemo(
    () =>
      pins.map((pin, i) => {
        const [rawX, rawY] = projectToMap(pin.lat, pin.lng);
        return {
          ...pin,
          key: pin.id || `pin-${i}`,
          x: Math.min(MAP_W - 10, Math.max(10, rawX)),
          y: Math.min(MAP_H - 6, Math.max(22, rawY)),
          color: pin.color || CHART_COLORS[i % CHART_COLORS.length],
        };
      }),
    [pins],
  );

  return (
    <svg
      viewBox={`0 0 ${MAP_W} ${MAP_H}`}
      preserveAspectRatio="xMidYMid meet"
      className={cx('h-full w-full overflow-visible', className)}
      role="img"
      aria-label={`World map with ${placed.length} destination pins`}
    >
      <g aria-hidden="true">
        {LAND_DOTS.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="2.6" className="fill-brand-200 dark:fill-slate-700" />
        ))}
      </g>

      {placed.map((pin) => {
        const active = activeId === pin.id;
        return (
          <g
            key={pin.key}
            transform={`translate(${pin.x} ${pin.y})`}
            className={cx('transition-transform', onSelect && 'cursor-pointer')}
            onClick={onSelect ? () => onSelect(pin.id) : undefined}
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            onKeyDown={
              onSelect
                ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(pin.id);
                  }
                }
                : undefined
            }
          >
            <title>{pin.label}</title>
            {active ? <circle r="15" fill={pin.color} opacity="0.2" /> : null}
            <path
              d="M0 0 C-5 -7 -7.5 -10 -7.5 -13 A7.5 7.5 0 1 1 7.5 -13 C7.5 -10 5 -7 0 0 Z"
              fill={pin.color}
              stroke="#fff"
              strokeWidth="1.6"
              strokeLinejoin="round"
              transform={active ? 'scale(1.2)' : 'scale(1)'}
              className="transition-transform"
            />
            <circle cy="-13" r="2.8" fill="#fff" />
          </g>
        );
      })}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Compact stat card                                                          */
/* -------------------------------------------------------------------------- */
export function StatCard({ label, value, sub, delta, deltaTone, icon: Icon, iconClass, to, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  const toneClass =
    deltaTone === 'up'
      ? 'text-emerald-600 dark:text-emerald-400'
      : deltaTone === 'down'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-slate-500 dark:text-slate-400';
  return (
    <Tag
      onClick={onClick}
      className={cx(
        'card card-hover w-full px-4 py-4 text-left',
        onClick && 'cursor-pointer',
      )}
      data-to={to}
    >
      <div className="flex items-start gap-3">
        {Icon ? (
          <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', iconClass || 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400')}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="stat-label truncate">{label}</p>
          <p className="stat-value mt-0.5 truncate">{value}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="truncate text-[12px] text-slate-500 dark:text-slate-400">{sub}</span>
        {delta ? <span className={cx('shrink-0 text-[12px] font-semibold', toneClass)}>{delta}</span> : null}
      </div>
    </Tag>
  );
}
