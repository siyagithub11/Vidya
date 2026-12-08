'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useT } from '@/lib/i18n/client';
import { rs } from '@/lib/money';
import { Banner, Button, Card, Chip, Select } from '@/components/ui';
import type { Plan } from '../types';

export function PlanEditor({ p }: { p: Plan }) {
  const t = useT();
  const router = useRouter();
  const [to, setTo] = useState<Record<string, string>>(() => Object.fromEntries(p.rows.map((r) => [r.id, r.to ?? ''])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameOf = new Map(p.next.classes.map((c) => [c.id, c.name]));
  const counts = new Map<string, number>();
  for (const v of Object.values(to)) counts.set(v, (counts.get(v) ?? 0) + 1);
  const leaving = counts.get('') ?? 0;
  const setAll = (v: string) => setTo(Object.fromEntries(p.rows.map((r) => [r.id, v])));

  async function save() {
    setBusy(true); setError('');
    try {
      await api(`/new-year/classes/${p.cls.id}`, { method: 'PUT', body: { rows: p.rows.map((r) => ({ studentId: r.id, to: to[r.id] || null })) } });
      router.push('/new-year');
      router.refresh();
    } catch (e) { setError(e instanceof ApiError ? e.message : t('Something went wrong. Please try again.')); setBusy(false); }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[14px] text-muted">{t('Set everyone to:')}</span>
        {p.suggestedId && <Button type="button" variant="secondary" onClick={() => setAll(p.suggestedId!)}>{nameOf.get(p.suggestedId)}</Button>}
        {p.sameClassId && <Button type="button" variant="secondary" onClick={() => setAll(p.sameClassId!)}>{t('Same class ({cls})', { cls: nameOf.get(p.sameClassId) })}</Button>}
        <Button type="button" variant="secondary" onClick={() => setAll('')}>{p.cls.top ? t('Passes out') : t('Not coming back')}</Button>
      </div>
      <Card className="flex flex-col gap-2">
        <ul className="m-0 flex list-none flex-col p-0">
          {p.rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border py-2 last:border-0">
              <span className="w-8 shrink-0 text-right text-[14px] text-muted tabular-nums">{r.rollNo ?? '—'}</span>
              <span className="min-w-0 flex-1">
                <b>{r.name}</b>
                <span className="block text-[13px] text-muted">{t('Adm. {no}', { no: r.admissionNo })}{r.duesPaise > 0 ? ` · ${t('{amount} fees due', { amount: rs(r.duesPaise) })}` : ''}</span>
              </span>
              {to[r.id] === '' && <Chip tone="warning">{p.cls.top ? t('Passes out') : t('Not coming back')}</Chip>}
              {to[r.id] && to[r.id] === p.sameClassId && <Chip tone="info">{t('Stays in the same class')}</Chip>}
              <div className="w-full shrink-0 sm:w-48"><Select aria-label={t('Class next year for {name}', { name: r.name })} value={to[r.id]} onChange={(e) => setTo((x) => ({ ...x, [r.id]: e.target.value }))}>
                {p.next.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value="">{p.cls.top ? t('Passes out') : t('Not coming back')}</option>
              </Select></div>
            </li>
          ))}
        </ul>
      </Card>
      {error && <Banner tone="danger">! {error}</Banner>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={busy} onClick={save}>{busy ? t('Saving…') : t('Save plan for {cls}', { cls: p.cls.name })}</Button>
        <span className="text-[14px] text-muted">
          {[...counts.entries()].filter(([k]) => k).map(([k, n]) => `${nameOf.get(k)}: ${n}`).join(' · ')}{leaving ? ` · ${p.cls.top ? t('Passes out') : t('Not coming back')}: ${leaving}` : ''}
        </span>
      </div>
      <p className="m-0 text-[13px] text-muted">{t('Fees due stay with the student: they show in next year with this year’s name and can be paid at the counter.')}</p>
    </>
  );
}
