export const rs = (p: number) => (p < 0 ? '−' : '') + '₹' + (Math.abs(p) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const fmtDate = (d: string | Date | null, lang: 'en' | 'hi' = 'en') =>
  d ? new Date(d).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: lang === 'hi' ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
