// Small language helpers shared by the fees screens (server and client).
import { Fragment, type ReactNode } from 'react';
import type { Lang, T } from '@/lib/i18n/core';
import { locale } from '@/lib/money';

/** "2026-04" → "April 2026" / "अप्रैल 2026". */
export const monthName = (m: string, lang: Lang) =>
  new Date(m + '-01T00:00:00Z').toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Bill status words (dues list, invoices). English names; show with t(statusLabel[s]). */
// i18n-keys
export const statusLabel: Record<string, string> = {
  DUE: 'Due', PART: 'Part paid', OVERDUE: 'Overdue', PART_OVERDUE: 'Part paid · overdue',
  PARTLY_PAID: 'Partly paid', PAID: 'Paid', WAIVED: 'Waived', CANCELLED: 'Cancelled',
};

// Fee names made by the setup wizard / Vidya itself. Names a school types are data and stay as they are.
// i18n-keys
const FEE_NAMES: Record<string, string> = {
  Tuition: 'Tuition fee', Admission: 'Admission fee', Transport: 'Transport fee',
  'Tuition fee': 'Tuition fee', 'Admission fee': 'Admission fee', 'Transport fee': 'Transport fee', 'Bus fee': 'Bus fee',
  'Exam fee': 'Exam fee', 'Annual charges': 'Annual charges', 'Late fine': 'Late fine', 'RTE concession': 'RTE concession',
  'Sibling discount': 'Sibling discount',
};

/** Fee head / bill line name: Hindi for the default names, anything else as typed. English is unchanged. */
export function feeName(lang: Lang, t: T, name: string): string {
  if (lang !== 'hi') return name;
  if (FEE_NAMES[name]) return t(FEE_NAMES[name]);
  const sib = name.match(/^Sibling discount (\d+(?:\.\d+)?)%$/);
  if (sib) return t('Sibling discount {pct}%', { pct: sib[1] });
  return name;
}

/** Puts React nodes into a translated text: rich(t('Receipt {no} for {name}.'), { no: <b>…</b>, name }). */
export function rich(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{\w+\})/).map((s, i) => {
    const k = s.match(/^\{(\w+)\}$/)?.[1];
    return <Fragment key={i}>{k && k in parts ? parts[k] : s}</Fragment>;
  });
}
