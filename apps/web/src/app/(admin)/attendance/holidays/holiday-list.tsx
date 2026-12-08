'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Banner, Button, Card, Field, Input } from '@/components/ui';
import { useLang, useT } from '@/lib/i18n/client';
import { dayLabel, todayIndia } from '../types';
import type { Holidays } from './page';

export function HolidayList({ data, canEdit }: { data: Holidays; canEdit: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ date?: string; name?: string; form?: string }>({});
  const open = canEdit && data.session.status === 'OPEN';
  const today = todayIndia();

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr({});
    try {
      await api('/attendance/holidays', { body: { date, name } });
      setDate(''); setName('');
      router.refresh();
    } catch (x) {
      if (x instanceof ApiError && x.fields.length) setErr(Object.fromEntries(x.fields.map((f) => [f.field, f.message])));
      else setErr({ form: x instanceof Error ? x.message : t('Could not save') });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, label: string) {
    if (!confirm(t('Remove the holiday {name}? Attendance can then be taken on that day.', { name: label }))) return;
    try {
      await api(`/attendance/holidays/${id}`, { method: 'DELETE' });
      router.refresh();
    } catch (x) {
      setErr({ form: x instanceof Error ? x.message : t('Could not remove') });
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <thead><tr><th>{t('Date')}</th><th>{t('Holiday')}</th><th><span className="sr-only">{t('Action')}</span></th></tr></thead>
          <tbody>
            {data.holidays.map((h) => (
              <tr key={h.id} className={h.date < today ? 'text-muted' : ''}>
                <td className="whitespace-nowrap tabular-nums">{dayLabel(h.date, lang)} {h.date.slice(0, 4)}</td>
                <td className="font-semibold">{h.name}</td>
                <td className="text-right">
                  {open && <button onClick={() => remove(h.id, `${h.name} (${dayLabel(h.date, lang)})`)} className="min-h-12 px-2 font-semibold text-danger">{t('Remove')}</button>}
                </td>
              </tr>
            ))}
            {data.holidays.length === 0 && <tr><td colSpan={3} className="py-6 text-center text-muted">{t('No holidays added yet.')}</td></tr>}
          </tbody>
        </table>
      </section>
      {open && (
        <Card>
          <form onSubmit={add} className="flex flex-col gap-4">
            <h2 className="m-0 text-[17px] font-bold">{t('Add a holiday')}</h2>
            <Field label={t('Date')} error={err.date}>
              <Input type="date" required value={date} min={data.session.startsOn} max={data.session.endsOn} onChange={(e) => setDate(e.target.value)} aria-invalid={!!err.date} />
            </Field>
            <Field label={t('Name')} hint={t('For example: Diwali, Holi, Summer break day 1')} error={err.name}>
              <Input required value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-invalid={!!err.name} />
            </Field>
            {err.form && <Banner tone="danger"><b>! {err.form}</b></Banner>}
            <Button disabled={busy}>{busy ? t('Saving…') : t('Add holiday')}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
