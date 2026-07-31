/** Weather presentation helpers shared by the dashboard and weather page. */
import { Cloud, CloudLightning, CloudRain, CloudSun, Snowflake, Sun } from 'lucide-react';
import { cx } from './ui.jsx';

const ICONS = {
  Sunny: { icon: Sun, className: 'text-amber-500' },
  'Cold & clear': { icon: Sun, className: 'text-sky-400' },
  'Partly cloudy': { icon: CloudSun, className: 'text-slate-400' },
  Cloudy: { icon: Cloud, className: 'text-slate-400' },
  Showers: { icon: CloudRain, className: 'text-sky-500' },
  'Heavy rain': { icon: CloudLightning, className: 'text-indigo-500' },
  Snow: { icon: Snowflake, className: 'text-sky-300' },
};

export function WeatherIcon({ condition, className }) {
  const conf = ICONS[condition] || ICONS['Partly cloudy'];
  const Icon = conf.icon;
  return <Icon className={cx(conf.className, className || 'h-6 w-6')} aria-label={condition} />;
}

export function ForecastStrip({ forecast = [], className }) {
  if (!forecast.length) return null;
  const shortDay = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
  };
  return (
    <div className={cx('grid grid-cols-5 gap-1 sm:grid-cols-7', className)}>
      {forecast.slice(0, 7).map((day) => (
        <div key={day.dayOffset} className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2">
          <span className="text-[12px] font-medium text-slate-600 dark:text-slate-400">{shortDay(day.dayOffset)}</span>
          <WeatherIcon condition={day.condition} className="h-6 w-6" />
          <span className="text-[11.5px] tabular-nums text-slate-700 dark:text-slate-300">
            <strong className="font-semibold text-slate-900 dark:text-white">{Math.round(day.highC)}°</strong>/
            {Math.round(day.lowC)}°
          </span>
        </div>
      ))}
    </div>
  );
}
