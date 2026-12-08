'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n/client';
import type { Outstanding } from './types';
import { statusLabel } from './i18n';

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Downloads the whole dues list (all pages, same filters) as a CSV that opens in Excel. */
export function ExportDues({ query }: { query: string }) {
  const [busy, setBusy] = useState(false);
  const t = useT();
  const lang = useLang();
  async function run() {
    setBusy(true);
    try {
      const rows: Outstanding['items'] = [];
      for (let page = 1; ; page++) {
        const q = new URLSearchParams(query);
        q.set('page', String(page));
        q.set('pageSize', '500');
        const r = await api<Outstanding>('/fees/outstanding?' + q);
        rows.push(...r.items);
        if (rows.length >= r.total || !r.items.length) break;
      }
      const head = [t('Adm. no.'), t('Student'), t('Class'), t('Parent'), t('Phone'), t('Due (₹)'), t('Oldest due date'), t('Status')];
      const lines = rows.map((r) =>
        [r.admissionNo, r.name, r.cls ?? '', r.guardianName ?? '', r.guardianPhone ?? '', (r.duePaise / 100).toFixed(2), r.oldestDueOn.slice(0, 10), lang === 'hi' ? t(statusLabel[r.status]) : r.status.replace('_', ' ').toLowerCase()].map(cell).join(','),
      );
      const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `fee-dues-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" onClick={run} disabled={busy} className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand disabled:opacity-60">
      {busy ? t('Preparing…') : t('Download list (Excel)')}
    </button>
  );
}
