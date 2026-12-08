import { locale, rs } from '@/lib/money';
import { makeT, type Lang } from '@/lib/i18n/core';

/** Axis labels in Indian short form: 50000 rupees → "50k", 150000 → "1.5L". */
const compact = (paise: number) => {
  const r = paise / 100;
  if (r >= 1e5) return `${+(r / 1e5).toFixed(1)}L`;
  if (r >= 1e3) return `${+(r / 1e3).toFixed(1)}k`;
  return String(r);
};

/**
 * Money collected per day, one series. Bars grow from the baseline, rounded data-end,
 * a 2px gap between bars, a quiet grid, a value label on today only, and a tooltip on hover or keyboard focus.
 * Screen readers get the same numbers as a table.
 */
export function DayBars({ days, lang = 'en' }: { days: { day: string; paise: number; receipts: number }[]; lang?: Lang }) {
  const t = makeT(lang);
  const max = Math.max(...days.map((d) => d.paise), 0);
  // A round top for the scale so the grid lines read as plain numbers.
  const step = max ? 10 ** Math.floor(Math.log10(max / 100)) * 100 : 100000;
  const top = max ? Math.ceil(max / step) * step : 100000;
  const label = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString(locale(lang), { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  const last = days.length - 1;
  const total = days.reduce((a, d) => a + d.paise, 0);

  return (
    <figure className="m-0 flex flex-col gap-2">
      <div className="relative h-[180px]" aria-hidden>
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute right-0 left-12 border-t border-border" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -top-2.5 -left-12 w-10 text-right text-[12px] text-muted tabular-nums">{compact(top * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 left-12 flex items-end gap-[2px]">
          {days.map((d, i) => {
            const h = top ? (d.paise / top) * 100 : 0;
            return (
              <div key={d.day} tabIndex={0} className="group relative flex h-full flex-1 items-end justify-center outline-none focus-visible:ring-2 focus-visible:ring-brand">
                {i === last && d.paise > 0 && (
                  <span className="absolute text-[13px] font-semibold text-ink tabular-nums" style={{ bottom: `calc(${h}% + 4px)` }}>{rs(d.paise)}</span>
                )}
                <div className={`w-[60%] max-w-10 rounded-t-[4px] ${i === last ? 'bg-brand' : 'bg-brand opacity-70'} group-hover:opacity-100`} style={{ height: d.paise ? `max(${h}%, 2px)` : 0 }} />
                <div role="tooltip" style={{ bottom: `calc(${h}% + ${i === last ? 26 : 8}px)` }} className="pointer-events-none absolute z-10 hidden rounded-md border border-border bg-raised px-3 py-2 text-[13px] whitespace-nowrap text-ink shadow-card group-hover:block group-focus-visible:block">
                  <b>{label(d.day)}</b> · {rs(d.paise)}<br />{t(d.receipts === 1 ? '{n} receipt' : '{n} receipts', { n: d.receipts })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="ml-12 flex gap-[2px]" aria-hidden>
        {days.map((d, i) => <span key={d.day} className={`flex-1 text-center text-[12px] ${i === last ? 'font-semibold text-ink' : 'text-muted'}`}>{i === last ? t('Today') : label(d.day)}</span>)}
      </div>
      <table className="sr-only">
        <caption>{t('Fees collected per day, last {n} days, total {amount}', { n: days.length, amount: rs(total) })}</caption>
        <thead><tr><th>{t('Day')}</th><th>{t('Collected')}</th><th>{t('Receipts')}</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d.day}><td>{label(d.day)}</td><td>{rs(d.paise)}</td><td>{d.receipts}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
