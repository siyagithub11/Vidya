'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { fmtTime } from '@/lib/money';
import { useLang, useT } from '@/lib/i18n/client';
import { translateApi } from '@/lib/i18n/core';
import { Banner, Button, Card, Chip } from '@/components/ui';
import { dayLabel, markLabel, type ClassDay, type Mark } from '../types';
import { rich } from '../rich';
import { queue, saveRoster } from '@/lib/offline/att-store';

// `short` is shown with t(): P / A / Late / Leave.
const OPTIONS: { v: Mark; short: string; on: string }[] = [
  { v: 'PRESENT', short: 'P', on: 'bg-success text-on-brand border-success' },
  { v: 'ABSENT', short: 'A', on: 'bg-danger text-on-brand border-danger' },
  { v: 'LATE', short: 'Late', on: 'bg-warning text-on-brand border-warning' },
  { v: 'LEAVE', short: 'Leave', on: 'bg-info text-on-brand border-info' },
];

/** `offline`: opened from the class list kept on this phone (no internet); saving puts it in the outbox. */
export function Marker({ d, title, offline = false, back: backTo }: { d: ClassDay; title: string; offline?: boolean; back?: string }) {
  const t = useT();
  const lang = useLang();
  // Everyone starts as Present (design rule), unless attendance was already taken.
  const [marks, setMarks] = useState<Record<string, Mark>>(() => Object.fromEntries(d.rows.map((r) => [r.enrollmentId, r.status ?? 'PRESENT'])));
  const [step, setStep] = useState<'mark' | 'check' | 'done'>('mark');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState('');
  const [result, setResult] = useState<{ present: number; absent: number; kept?: boolean } | null>(null);
  const readOnly = !!d.lock;
  const hasRoll = d.rows.some((r) => r.rollNo != null);

  const counts = useMemo(() => {
    const c = { PRESENT: 0, ABSENT: 0, LATE: 0, LEAVE: 0 };
    for (const r of d.rows) c[marks[r.enrollmentId]]++;
    return c;
  }, [marks, d.rows]);
  const present = counts.PRESENT + counts.LATE;
  const absent = counts.ABSENT + counts.LEAVE;
  const notPresent = d.rows.filter((r) => marks[r.enrollmentId] !== 'PRESENT');
  const changed = d.day ? d.rows.filter((r) => r.status !== marks[r.enrollmentId]).length : null;
  const back = backTo ?? `/attendance${d.isToday ? '' : `?date=${d.date}`}`;

  // Keep today's class list on this phone, so attendance can be taken here tomorrow morning with no internet.
  useEffect(() => { if (!offline && d.isToday && !readOnly) saveRoster(d); }, [d, offline, readOnly]);

  function keep() {
    queue({ sectionId: d.section.id, cls: d.section.name, date: d.date, version: d.day?.version ?? null, takenAt: new Date().toISOString(), present, absent,
      marks: d.rows.map((x) => ({ enrollmentId: x.enrollmentId, status: marks[x.enrollmentId] })) });
    setResult({ present, absent, kept: true });
    setStep('done');
  }

  async function save(confirm = false) {
    setBusy(true); setError(''); setConflict('');
    if (offline || !navigator.onLine) { keep(); setBusy(false); return; }
    try {
      const r = await api<{ present: number; absent: number }>(`/attendance/classes/${d.section.id}`, {
        method: 'PUT',
        body: { date: d.date, version: d.day?.version ?? null, confirm, marks: d.rows.map((x) => ({ enrollmentId: x.enrollmentId, status: marks[x.enrollmentId] })) },
      });
      setResult(r);
      setStep('done');
    } catch (e) {
      if (!(e instanceof ApiError) || e.status >= 500) keep(); // the internet dropped while saving
      else if (e.code === 'ALREADY_SAVED') setConflict(e.message);
      else setError(e instanceof Error ? e.message : t('Could not save. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (step === 'done' && result) {
    return (
      <Card className="mx-auto flex w-full max-w-lg flex-col gap-3">
        <h1 className="m-0 text-[22px] font-bold">✓ {result.kept ? t('Saved on this phone · {cls}', { cls: d.section.name }) : t(d.day ? 'Attendance saved · {cls}' : 'Attendance done · {cls}', { cls: d.section.name })}</h1>
        <p className="m-0 text-[16px]">{t('{p} present · {a} absent', { p: result.present, a: result.absent })} · {dayLabel(d.date, lang)}</p>
        {result.kept
          ? <Banner tone="info">{t('There is no internet right now. Vidya will send this attendance by itself when the internet is back. Keep Vidya open or open it again later; do not log out.')}</Banner>
          : <p className="m-0 text-[14px] text-muted">{t('Parent messages for absent students come with WhatsApp in a later release.')}</p>}
        <div className="flex flex-wrap gap-3">
          <Link href={back} className="inline-flex min-h-12 items-center rounded-md bg-brand px-5 font-semibold text-on-brand no-underline">{t('Back to Attendance')}</Link>
          {!result.kept && <Link href="/home" className="inline-flex min-h-12 items-center px-2 font-semibold">{t('Home')}</Link>}
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-28">
      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Link href={back} className="text-[14px] font-semibold">← {t('Attendance')}</Link>
          <h1 className="m-0 font-display text-[26px] leading-[34px] font-semibold">{t('Attendance · {cls}', { cls: d.section.name })}</h1>
          <p className="m-0 text-[15px] text-muted">{title}{d.isToday ? ` ${t('(today)')}` : ''} · {t(d.rows.length === 1 ? '{n} student' : '{n} students', { n: d.rows.length })}{d.section.teacher ? ` · ${t('class teacher {name}', { name: d.section.teacher })}` : ''}</p>
        </div>
        <div className="flex gap-2" aria-live="polite">
          <Chip tone="success">✓ {t('{n} Present', { n: present })}</Chip>
          <Chip tone="danger">! {t('{n} Absent', { n: absent })}</Chip>
        </div>
      </header>

      {d.lock && <Banner tone="warning"><b>! {d.closed && d.lock === `School closed: ${d.closed}.` ? t('School closed: {why}.', { why: t(d.closed) }) : translateApi(lang, d.lock)}</b></Banner>}
      {d.day && (
        <Banner tone="info">
          {rich(t('Taken by {who} at {time}', { time: fmtTime(d.day.markedAt, lang) }), { who: <b>{d.day.markedBy}</b> })}
          {d.day.updatedBy && <> · {rich(t('last changed by {who} at {time}', { time: fmtTime(d.day.updatedAt, lang) }), { who: <b>{d.day.updatedBy}</b> })}</>}{lang === 'hi' ? '।' : '.'}
          {!readOnly && ` ${t('Change anyone below and save again.')}`}
        </Banner>
      )}
      {!d.day && !readOnly && d.rows.length > 0 && (
        <Banner tone="info">
          {rich(t('Everyone starts as {present}. Tap {a} only for students who are absent. {late} counts as present; {leave} means the parent told the school.'), {
            present: <b>{t('Present')}</b>, a: <b>{t('A')}</b>, late: <b>{t('Late')}</b>, leave: <b>{t('Leave')}</b>,
          })}
        </Banner>
      )}
      {d.rows.length === 0 && <Card><p className="m-0">{t('No students in {cls} on this day.', { cls: d.section.name })}</p></Card>}

      {step === 'mark' && d.rows.length > 0 && (
        <ul className="m-0 flex list-none flex-col rounded-lg border border-border bg-raised p-0">
          {d.rows.map((r) => {
            const m = marks[r.enrollmentId];
            return (
              <li key={r.enrollmentId} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2 last:border-0 sm:px-4">
                {hasRoll && <span className="w-8 shrink-0 text-right text-[14px] text-muted tabular-nums">{r.rollNo ?? '—'}</span>}
                <div className="min-w-0 flex-1">
                  <span className="font-semibold">{r.name}</span>
                  <span className="block text-[13px] text-muted">
                    {t('Adm. {no}', { no: r.admissionNo })}
                    {r.absentBefore && d.previousDay && <> · {t('absent on {day}', { day: dayLabel(d.previousDay, lang) })}</>}
                  </span>
                </div>
                <div role="group" aria-label={`${r.name}: ${t(markLabel[m])}`} className="flex gap-1">
                  {OPTIONS.map((o) => (
                    <button
                      key={o.v}
                      type="button"
                      disabled={readOnly}
                      aria-pressed={m === o.v}
                      aria-label={t(markLabel[o.v])}
                      onClick={() => setMarks((x) => ({ ...x, [r.enrollmentId]: o.v }))}
                      className={`min-h-12 min-w-12 rounded-md border px-2 text-[15px] font-bold disabled:cursor-not-allowed ${m === o.v ? o.on : 'border-border-strong bg-raised text-muted'} ${readOnly && m !== o.v ? 'opacity-50' : ''}`}
                    >
                      {t(o.short)}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {step === 'check' && (
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 text-[19px] font-bold">{notPresent.length ? (d.day ? t('Check before you save') : t('Check before you submit')) : t('Everyone is present')}</h2>
          {notPresent.length > 0 && (
            <ul className="m-0 flex list-none flex-col p-0">
              {notPresent.map((r) => (
                <li key={r.enrollmentId} className="flex min-h-12 items-center justify-between gap-3 border-b border-border last:border-0">
                  <span><b>{r.name}</b> {r.rollNo != null && <span className="text-muted">· {t('roll {n}', { n: r.rollNo })}</span>}</span>
                  <Chip tone={marks[r.enrollmentId] === 'ABSENT' ? 'danger' : marks[r.enrollmentId] === 'LATE' ? 'warning' : 'info'}>{t(markLabel[marks[r.enrollmentId]])}</Chip>
                </li>
              ))}
            </ul>
          )}
          <p className="m-0">{rich(t('Everyone else ({n}) is marked {present}.', { n: counts.PRESENT }), { present: <b>{t('Present')}</b> })}</p>
        </Card>
      )}

      {error && <p role="alert" className="m-0 font-semibold text-danger">! {error}</p>}
      {conflict && (
        <Banner tone="warning">
          <p className="m-0"><b>! {conflict}</b></p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Button onClick={() => save(true)} disabled={busy}>{t('Yes, save mine')}</Button>
            <Button variant="secondary" onClick={() => location.reload()}>{t('See theirs')}</Button>
          </div>
        </Banner>
      )}

      {!readOnly && d.rows.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-raised px-4 py-3 shadow-card lg:left-[240px] print:hidden">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
            {step === 'mark' ? (
              <>
                <Button onClick={() => setStep('check')} disabled={changed === 0}>
                  {d.day ? (changed ? t(changed === 1 ? 'Check & save ({n} change)' : 'Check & save ({n} changes)', { n: changed }) : t('No changes')) : t('Check & submit ({n} absent)', { n: absent })}
                </Button>
                <span className="text-[14px] text-muted">{t('Next: you will see the absent names once more.')}</span>
              </>
            ) : (
              <>
                <Button onClick={() => save(false)} disabled={busy}>{busy ? t('Saving…') : d.day ? t('Yes, save changes') : t('Yes, submit attendance')}</Button>
                <Button variant="secondary" onClick={() => setStep('mark')} disabled={busy}>{t('Go back and check')}</Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
