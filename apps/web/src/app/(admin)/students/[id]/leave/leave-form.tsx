'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { fmtDate, rs } from '@/lib/money';
import { Banner, Button, Card, Field, Input } from '@/components/ui';
import { useLang, useT } from '@/lib/i18n/client';

export interface Leaving {
  student: { id: string; name: string; admissionNo: string; status: 'ACTIVE' | 'LEFT'; admittedOn: string | null; leftOn: string | null; leftReason: string | null; conduct: string | null; tcNo: string | null; tcIssuedOn: string | null };
  cls: string | null;
  duesPaise: number;
  tcLocked: string | null;
  canOverride: boolean;
}

const todayIndia = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
// i18n-keys
const REASONS = ['Family moved to another city', 'Joined another school', 'Fees too high', 'Completed school here'];

export function LeaveForm({ d }: { d: Leaving }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const s = d.student;
  const [leftOn, setLeftOn] = useState(todayIndia());
  const [reason, setReason] = useState('');
  const [conduct, setConduct] = useState(() => t('Good'));
  const [issueTc, setIssueTc] = useState(!d.tcLocked || d.canOverride);
  const [override, setOverride] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const needOverride = issueTc && !!d.tcLocked;

  async function run(fn: () => Promise<{ tcNo?: string | null }>) {
    setBusy(true); setErr({});
    try {
      const r = await fn();
      router.push(r.tcNo ? `/students/${s.id}/tc?print=1` : `/students/${s.id}`);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.fields.length) setErr(Object.fromEntries(e.fields.map((f) => [f.field, f.message])));
      else setErr({ form: e instanceof Error ? e.message : t('Could not save') });
      setBusy(false);
    }
  }

  const tcLockNote = d.tcLocked && (
    <Banner tone="warning">
      <p className="m-0"><b>! {lang === 'hi' ? t('TC locked — {amount} fees pending.', { amount: rs(d.duesPaise) }) : d.tcLocked}</b> {t('Library and store: not tracked in Vidya.')}</p>
      <p className="m-0 mt-1 text-[14px]">
        {d.canOverride
          ? t('A TC should not be held back only for unpaid fees. You can issue it with a reason; the dues stay on the record and can still be collected.')
          : t('Collect the fees first, or ask the owner — only the owner can issue a TC with fees pending.')}{' '}
        <Link href={`/fees/collect?student=${s.id}`} className="font-semibold">{t('Collect fees →')}</Link>
      </p>
    </Banner>
  );

  const overrideField = needOverride && d.canOverride && (
    <Field label={t('Reason for issuing with fees pending (required)')} hint={t('Saved in the audit log with your name and time.')} error={err.override}>
      <textarea value={override} onChange={(e) => setOverride(e.target.value)} rows={3} maxLength={300} required
        className="w-full rounded-md border border-border-strong bg-raised px-3 py-2 text-[16px]" placeholder={t('e.g. Family moving; dues of {amount} to be cleared by 31 Dec.', { amount: rs(d.duesPaise) })} />
    </Field>
  );

  if (s.status === 'LEFT') {
    return (
      <Card className="flex max-w-2xl flex-col gap-4">
        <p className="m-0 text-[16px]">
          {t('Left on')} <b>{fmtDate(s.leftOn, lang)}</b>{s.leftReason ? ` · ${s.leftReason}` : ''}{s.conduct ? ` · ${t('conduct: {c}', { c: s.conduct })}` : ''}{lang === 'hi' ? '।' : '.'}
        </p>
        {s.tcNo ? (
          <>
            <Banner tone="success"><b>✓ TC {s.tcNo}</b> {t('issued on {date}.', { date: fmtDate(s.tcIssuedOn, lang) })}</Banner>
            <Link href={`/students/${s.id}/tc`} className="inline-flex min-h-12 items-center self-start rounded-md bg-brand px-5 font-semibold text-on-brand no-underline">{t('Print TC')}</Link>
          </>
        ) : (
          <>
            <h2 className="m-0 text-[19px] font-bold">{t('Issue TC')}</h2>
            {tcLockNote}
            {overrideField}
            {err.form && <Banner tone="danger"><b>! {err.form}</b></Banner>}
            <div className="flex flex-wrap gap-3">
              <Button disabled={busy || (!!d.tcLocked && !d.canOverride)} onClick={() => run(() => api(`/students/${s.id}/tc`, { body: { override: override || undefined } }))}>
                {d.tcLocked ? t('Issue TC with reason') : t('Issue TC')}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => confirm(t('Mark {name} as studying here again?', { name: s.name })) && run(() => api(`/students/${s.id}/rejoin`, { method: 'POST' }))}>
                {t('Studying here again')}
              </Button>
            </div>
            <p className="m-0 text-[14px] text-muted">{t('“Studying here again” is for a mistake; once a TC is issued it is not possible.')}</p>
          </>
        )}
      </Card>
    );
  }

  return (
    <Card className="max-w-2xl">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => api(`/students/${s.id}/leave`, { body: { leftOn, reason, conduct, issueTc, override: needOverride ? override : undefined } }));
        }}
      >
        <Field label={t('Last day in school')} error={err.leftOn}>
          <Input type="date" value={leftOn} max={todayIndia()} min={s.admittedOn?.slice(0, 10)} onChange={(e) => setLeftOn(e.target.value)} required />
        </Field>
        <Field label={t('Why is the student leaving?')} error={err.reason}>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required list="leave-reasons" placeholder={t('e.g. Family moved to Pune')} />
        </Field>
        <datalist id="leave-reasons">{REASONS.map((r) => <option key={r} value={t(r)} />)}</datalist>
        <Field label={t('Conduct (printed on the TC)')} error={err.conduct}>
          <Input value={conduct} onChange={(e) => setConduct(e.target.value)} maxLength={60} required />
        </Field>

        <label className="flex min-h-12 items-center gap-3 text-[16px]">
          <input type="checkbox" className="size-5" checked={issueTc} disabled={!!d.tcLocked && !d.canOverride} onChange={(e) => setIssueTc(e.target.checked)} />
          {t('Issue the Transfer Certificate (TC) now')}
        </label>
        {tcLockNote}
        {overrideField}
        {!d.tcLocked && d.duesPaise === 0 && <p className="m-0 text-[14px] text-success">✓ {t('No fees pending up to this month.')}</p>}

        <Banner tone="info">
          {t('After this, {name} is not in class lists or attendance from the next day, and no new bills are made. The record, fees and history are kept.', { name: s.name })}
        </Banner>
        {err.form && <Banner tone="danger"><b>! {err.form}</b></Banner>}
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy}>{busy ? t('Saving…') : issueTc ? (d.tcLocked ? t('Mark as left and issue TC with reason') : t('Mark as left and issue TC')) : t('Mark as left')}</Button>
          <Link href={`/students/${s.id}`} className="inline-flex min-h-12 items-center px-2 font-semibold">{t('Cancel')}</Link>
        </div>
      </form>
    </Card>
  );
}
