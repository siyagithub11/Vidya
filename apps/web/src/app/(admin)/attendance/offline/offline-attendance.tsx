'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useLang, useT } from '@/lib/i18n/client';
import { fmtTime } from '@/lib/money';
import { Banner, Button, Card, Chip, PageHead } from '@/components/ui';
import { dayLabel, type ClassDay } from '../types';
import { Marker } from '../[id]/marker';
import { dropItem, getOutbox, getRoster, indiaToday, listRosters, OFFLINE_EVENT, syncOutbox, type CachedRoster, type OutboxItem } from '@/lib/offline/att-store';

/** Today's attendance sheet for a class, made from the list kept on the phone (and any unsent marks). */
function sheetFor(r: CachedRoster, waiting: OutboxItem | undefined, today: string): ClassDay {
  const sunday = new Date(today + 'T00:00:00Z').getUTCDay() === 0;
  const base: ClassDay = r.d.date === today ? r.d : {
    ...r.d, date: today, isToday: true, day: null, previousDay: null, lock: null, closed: null,
    rows: r.d.rows.map((x) => ({ ...x, status: null, absentBefore: false })),
  };
  const sent = waiting ? new Map(waiting.marks.map((m) => [m.enrollmentId, m.status])) : null;
  return {
    ...base,
    closed: sunday ? 'Sunday' : base.closed,
    lock: sunday ? 'School closed: Sunday.' : base.lock,
    rows: sent ? base.rows.map((x) => ({ ...x, status: sent.get(x.enrollmentId) ?? x.status })) : base.rows,
  };
}

export function OfflineAttendance() {
  const t = useT();
  const lang = useLang();
  const [ready, setReady] = useState(false);
  const [rosters, setRosters] = useState<CachedRoster[]>([]);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [pick, setPick] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const today = indiaToday();

  const load = useCallback(() => { setRosters(listRosters()); setOutbox(getOutbox()); }, []);
  useEffect(() => {
    load();
    setOnline(navigator.onLine);
    // Shown in place of /attendance/<class> when that page could not load: open that class straight away.
    const m = location.pathname.match(/^\/attendance\/([^/]+)$/);
    const want = new URLSearchParams(location.search).get('class') ?? (m && m[1] !== 'offline' ? m[1] : null);
    if (want && getRoster(want)) setPick(want);
    setReady(true);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off); window.addEventListener(OFFLINE_EVENT, load);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener(OFFLINE_EVENT, load); };
  }, [load]);

  async function send(force?: string) { setBusy(true); try { await syncOutbox(force); } finally { setBusy(false); load(); } }

  if (!ready) return null;
  const roster = pick ? rosters.find((r) => r.d.section.id === pick) : undefined;
  if (roster) {
    const d = sheetFor(roster, outbox.find((x) => x.sectionId === roster.d.section.id && x.date === today), today);
    return (
      <>
        <Banner tone="info">
          {t('No internet: this class list was saved on this phone at {time}, {day}.', { time: fmtTime(roster.savedAt, lang), day: dayLabel(indiaToday(new Date(roster.savedAt)), lang) })}{' '}
          <button type="button" className="font-semibold underline" onClick={() => setPick(null)}>{t('All classes')}</button>
        </Banner>
        <Marker key={d.section.id + d.date} d={d} title={dayLabel(d.date, lang)} offline back="/attendance/offline" />
      </>
    );
  }

  return (
    <>
      <PageHead title={t('Attendance without internet')} sub={t('Take attendance from the class list kept on this phone. Vidya sends it by itself when the internet is back.')} />
      {online && <Banner tone="success">✓ {t('You are online.')} <Link href="/attendance" className="font-semibold">{t('Open normal attendance →')}</Link></Banner>}

      {outbox.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('Saved on this phone, not sent yet')}</h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {outbox.map((x) => (
              <li key={x.id} className="flex flex-col gap-2 border-b border-border py-3 last:border-0">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="flex-1">{t('Class {cls}', { cls: x.cls })} · {dayLabel(x.date, lang)}</b>
                  {x.state === 'waiting' ? <Chip tone="info">{t('Waiting for internet')}</Chip> : x.state === 'conflict' ? <Chip tone="warning">! {t('Someone else saved it')}</Chip> : <Chip tone="danger">! {t('Not accepted')}</Chip>}
                </div>
                <span className="text-[14px] text-muted">{t('{p} present · {a} absent', { p: x.present, a: x.absent })} · {t('taken at {time}', { time: fmtTime(x.takenAt, lang) })}</span>
                {x.message && <p className="m-0 text-[14px]">{x.message}</p>}
                <div className="flex flex-wrap gap-2">
                  {x.state === 'waiting' && online && <Button type="button" disabled={busy} onClick={() => send()}>{t('Send now')}</Button>}
                  {x.state === 'conflict' && <Button type="button" disabled={busy || !online} onClick={() => send(x.id)}>{t('Send mine anyway')}</Button>}
                  {x.state === 'conflict' && <Button type="button" variant="secondary" disabled={busy} onClick={() => dropItem(x.id)}>{t('Keep theirs, delete mine')}</Button>}
                  {x.state === 'failed' && <Button type="button" variant="secondary" disabled={busy} onClick={() => dropItem(x.id)}>{t('Delete')}</Button>}
                  {x.state === 'failed' && online && <Link href={`/attendance/${x.sectionId}?date=${x.date}`} className="inline-flex min-h-12 items-center px-2 font-semibold">{t('Open the class and take it again →')}</Link>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="flex flex-col gap-2">
        <h2 className="m-0 font-display text-[21px] font-semibold">{t('Classes on this phone')}</h2>
        {rosters.length === 0 ? (
          <p className="m-0 text-muted">{t('No class list is saved on this phone yet. Open Vidya once with internet: your class list is saved by itself.')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {rosters.map((r) => (
              <li key={r.d.section.id} className="border-b border-border last:border-0">
                <button type="button" onClick={() => setPick(r.d.section.id)} className="flex min-h-14 w-full items-center gap-3 text-left">
                  <b className="flex-1">{t('Class {cls}', { cls: r.d.section.name })}</b>
                  <span className="text-[14px] text-muted">{t(r.d.rows.length === 1 ? '{n} student' : '{n} students', { n: r.d.rows.length })}</span>
                  <span className="font-semibold text-brand">{t('Take attendance')} →</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
