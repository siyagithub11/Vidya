'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Banner, Button } from '@/components/ui';
import { useT } from '@/lib/i18n/client';

export interface Rolls {
  section: { id: string; name: string };
  closed: boolean;
  rows: { enrollmentId: string; rollNo: number | null; studentId: string; name: string; admissionNo: string }[];
}

export function RollEditor({ r }: { r: Rolls }) {
  const router = useRouter();
  const t = useT();
  const [nums, setNums] = useState<Record<string, string>>(() => Object.fromEntries(r.rows.map((x) => [x.enrollmentId, x.rollNo?.toString() ?? ''])));
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const counts = new Map<string, number>();
  for (const v of Object.values(nums)) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  const dupes = [...counts].filter(([, n]) => n > 1).map(([v]) => v);

  const numberBy = (key: 'name' | 'admissionNo') => {
    const sorted = [...r.rows].sort((a, b) => (key === 'name' ? a.name.localeCompare(b.name) : a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true })));
    setNums(Object.fromEntries(sorted.map((x, i) => [x.enrollmentId, String(i + 1)])));
    setMsg(null);
  };

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const res = await api<{ changed: number }>(`/classes/${r.section.id}/rolls`, {
        method: 'PUT',
        body: { rolls: r.rows.map((x) => ({ enrollmentId: x.enrollmentId, rollNo: nums[x.enrollmentId] ? Number(nums[x.enrollmentId]) : null })) },
      });
      setMsg({ tone: 'success', text: '✓ ' + (res.changed ? t(res.changed === 1 ? 'Saved {n} roll number for {cls}.' : 'Saved {n} roll numbers for {cls}.', { n: res.changed, cls: r.section.name }) : t('Nothing changed.')) });
      router.refresh();
    } catch (e) {
      setMsg({ tone: 'danger', text: '! ' + (e instanceof Error ? e.message : t('Could not save')) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {r.closed && <Banner tone="warning"><b>! {t('This session is closed.')}</b> {t('Roll numbers can only be seen.')}</Banner>}
      {!r.closed && (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => numberBy('name')}>{t('Number A–Z by name')}</Button>
          <Button variant="secondary" onClick={() => numberBy('admissionNo')}>{t('Number by admission no.')}</Button>
          <Button variant="ghost" onClick={() => setNums(Object.fromEntries(r.rows.map((x) => [x.enrollmentId, ''])))}>{t('Clear all')}</Button>
        </div>
      )}
      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <caption className="sr-only">{t('Roll numbers of {cls}', { cls: r.section.name })}</caption>
          <thead><tr><th className="w-32">{t('Roll no.')}</th><th>{t('Student')}</th><th>{t('Adm. no.')}</th></tr></thead>
          <tbody>
            {r.rows.map((x) => {
              const v = nums[x.enrollmentId];
              const bad = !!v && dupes.includes(v);
              return (
                <tr key={x.enrollmentId}>
                  <td>
                    <input
                      type="number" min={1} max={999} inputMode="numeric" value={v} disabled={r.closed}
                      aria-label={t('Roll number of {name}', { name: x.name })} aria-invalid={bad}
                      onChange={(e) => { setNums((n) => ({ ...n, [x.enrollmentId]: e.target.value })); setMsg(null); }}
                      className="min-h-12 w-24 rounded-md border border-border-strong bg-raised px-3 text-[16px] tabular-nums aria-[invalid=true]:border-danger"
                    />
                    {bad && <span className="ml-2 text-[13px] font-semibold text-danger">! {t('twice')}</span>}
                  </td>
                  <td><Link href={`/students/${x.studentId}`} className="font-semibold">{x.name}</Link></td>
                  <td>{x.admissionNo}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      {msg && <Banner tone={msg.tone}><b>{msg.text}</b></Banner>}
      {!r.closed && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={busy || dupes.length > 0}>{busy ? t('Saving…') : t('Save roll numbers for {cls}', { cls: r.section.name })}</Button>
          {dupes.length > 0 && <span className="text-[14px] font-semibold text-danger">! {t('Roll {list} is given twice. Fix it to save.', { list: dupes.join(', ') })}</span>}
        </div>
      )}
    </div>
  );
}
