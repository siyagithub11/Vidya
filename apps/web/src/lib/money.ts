/** ₹ amount from paise, Indian digit grouping: 123456700 → "₹12,34,567". */
export const rs = (p: number) => (p < 0 ? '−' : '') + '₹' + (Math.abs(p) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Date in India style; dates from the API are UTC-midnight for calendar days. Hindi: "4 दिसंबर 2026". */
export const fmtDate = (d: string | Date | null, lang: 'en' | 'hi' = 'en') =>
  d ? new Date(d).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: lang === 'hi' ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' }) : '—';

export const fmtTime = (d: string | Date, lang: 'en' | 'hi' = 'en') => new Date(d).toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** Locale for toLocale…String calls. Digits stay 0–9 in both. */
export const locale = (lang: 'en' | 'hi') => (lang === 'hi' ? 'hi-IN' : 'en-IN');

/** "12.50" rupees typed by a person → 1250 paise. NaN if it is not a number. */
export const toPaise = (rupees: string) => {
  const t = rupees.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
};

/** English names; show with t(modeLabel[m]). */
// i18n-keys
export const modeLabel: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CHEQUE: 'Cheque', CARD: 'Card', BANK_TRANSFER: 'Bank transfer' };
