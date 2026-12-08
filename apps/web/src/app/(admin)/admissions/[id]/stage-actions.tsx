'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Button, Card, Field, Input } from '@/components/ui';
import { useT } from '@/lib/i18n/client';
import { stageLabel, type Stage } from '../types';

/** Move an admission along: called the family, visit booked, form filled, not joining (or back to enquiry). */
export function StageActions({ id, status, childName }: { id: string; status: Stage; childName: string }) {
  const router = useRouter();
  const t = useT();
  const [mode, setMode] = useState<'' | 'visit' | 'close'>('');
  const [visitOn, setVisitOn] = useState('');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(body: Record<string, unknown>) {
    setBusy(true); setErr('');
    try {
      await api(`/admissions/${id}`, { method: 'PATCH', body });
      setMode('');
      router.refresh();
    } catch (e) {
      const ae = e as ApiError;
      setErr(ae.fields?.[0]?.message ?? ae.message);
    } finally {
      setBusy(false);
    }
  }

  if (status === 'NOT_JOINING') {
    return (
      <Card className="flex flex-wrap items-center gap-3">
        <span className="flex-1">{t('The family came back?')}</span>
        <Button variant="secondary" disabled={busy} onClick={() => send({ status: 'ENQUIRY' })}>{t('Open again as enquiry')}</Button>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto font-semibold">{t('Next step for {name}', { name: childName.split(' ')[0] })}</span>
        <Button variant="ghost" disabled={busy} onClick={() => send({ touched: true })}>{t('Called the family ✓')}</Button>
        {status !== 'VISIT' && <Button variant="secondary" disabled={busy} onClick={() => setMode('visit')}>{t(stageLabel.VISIT)}</Button>}
        {status !== 'FORM' && <Button variant="secondary" disabled={busy} onClick={() => send({ status: 'FORM' })}>{t(stageLabel.FORM)}</Button>}
        <Button variant="danger" disabled={busy} onClick={() => setMode('close')}>{t(stageLabel.NOT_JOINING)}</Button>
      </div>
      {mode === 'visit' && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!visitOn) { setErr(t('Pick the visit date')); return; } send({ status: 'VISIT', visitOn }); }}>
          <Field label={t('Visit date')} error={err}>
            <Input type="date" value={visitOn} onChange={(e) => setVisitOn(e.target.value)} min={new Date().toISOString().slice(0, 10)} autoFocus />
          </Field>
          <Button type="submit" disabled={busy}>{t('Save visit')}</Button>
          <Button type="button" variant="ghost" onClick={() => setMode('')}>{t('Cancel')}</Button>
        </form>
      )}
      {mode === 'close' && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); send({ status: 'NOT_JOINING', closedReason: reason }); }}>
          <div className="min-w-[280px] flex-1">
            <Field label={t('Why not joining?')} hint={t('e.g. fees too high, chose another school, moved city')} error={err}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoFocus />
            </Field>
          </div>
          <Button type="submit" variant="danger" disabled={busy}>{t('Close admission')}</Button>
          <Button type="button" variant="ghost" onClick={() => setMode('')}>{t('Cancel')}</Button>
        </form>
      )}
      {err && !mode && <span role="status" className="font-semibold text-danger">{err}</span>}
    </Card>
  );
}
