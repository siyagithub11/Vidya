'use client';
import { useT } from '@/lib/i18n/client';

const cell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Downloads rows already on the page as a CSV that opens in Excel (BOM keeps ₹ and Hindi names right). Pass `head` already translated. */
export function DownloadCsv({ filename, head, rows }: { filename: string; head: string[]; rows: unknown[][] }) {
  const t = useT();
  function run() {
    const text = '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <button type="button" onClick={run} disabled={!rows.length} className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand disabled:opacity-60">
      {t('Download (Excel)')}
    </button>
  );
}
