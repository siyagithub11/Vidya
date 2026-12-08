'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n/client';
import type { Role } from '@/lib/types';
import type { ClassDay, DayView } from '@/app/(admin)/attendance/types';
import { claimFor, getOutbox, OFFLINE_EVENT, saveRoster, syncOutbox, type OutboxItem } from '@/lib/offline/att-store';

const PREP_KEY = 'vidya.att.prepAt';
const PREP_EVERY = 15 * 60_000;

/**
 * In the staff layout: keeps attendance working without internet.
 * Saves the offline page and (for teachers) their class lists while online, sends attendance saved offline,
 * and shows a thin bar when there is no internet or something is waiting.
 */
export function OfflineSync({ userId, role }: { userId: string; role: Role }) {
  const t = useT();
  const [online, setOnline] = useState(true);
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [sent, setSent] = useState(0);
  const refresh = useCallback(() => setItems(getOutbox()), []);

  const sync = useCallback(async () => {
    if (!navigator.onLine || !getOutbox().some((x) => x.state === 'waiting')) return;
    const n = await syncOutbox();
    if (n) setSent(n);
  }, []);

  useEffect(() => {
    claimFor(userId);
    setOnline(navigator.onLine);
    refresh();
    const on = () => { setOnline(true); sync(); };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener(OFFLINE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    const timer = setInterval(sync, 30_000);
    sync();

    // Only the built app registers the service worker (pnpm dev reloads code all the time).
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
        if (role !== 'ACCOUNTANT' && navigator.onLine) reg.active?.postMessage('save-offline');
      }).catch(() => null);
    }
    // Teachers: keep today's list of their own classes on the phone, so attendance opens with no internet.
    if (role === 'TEACHER' && navigator.onLine && Date.now() - Number(localStorage.getItem(PREP_KEY) ?? 0) > PREP_EVERY) {
      (async () => {
        const day = await api<DayView>('/attendance/day');
        for (const s of day.sections) saveRoster(await api<ClassDay>(`/attendance/classes/${s.id}`));
        localStorage.setItem(PREP_KEY, String(Date.now()));
      })().catch(() => null);
    }
    return () => {
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
      window.removeEventListener(OFFLINE_EVENT, refresh); window.removeEventListener('storage', refresh);
      clearInterval(timer);
    };
  }, [userId, role, refresh, sync]);

  useEffect(() => { if (sent) { const x = setTimeout(() => setSent(0), 6000); return () => clearTimeout(x); } }, [sent]);

  const waiting = items.filter((x) => x.state === 'waiting').length;
  const stuck = items.filter((x) => x.state !== 'waiting');
  if (online && !waiting && !stuck.length && !sent) return null;
  const tone = stuck.length ? 'bg-warning-soft text-warning' : !online ? 'bg-sunken text-ink' : sent ? 'bg-success-soft text-success' : 'bg-info-soft text-info';
  return (
    <div role="status" className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[14px] font-semibold lg:px-8 print:hidden ${tone}`}>
      {stuck.length > 0 ? (
        <span>! {stuck.length === 1 ? t('Attendance for {cls} could not be sent.', { cls: stuck[0].cls }) : t('{n} attendance could not be sent.', { n: stuck.length })}</span>
      ) : !online ? (
        <span>{t('No internet. You can still take attendance: it is kept on this phone and sent later.')}</span>
      ) : sent ? (
        <span>✓ {sent === 1 ? t('Attendance saved without internet is now sent.') : t('{n} attendance saved without internet are now sent.', { n: sent })}</span>
      ) : null}
      {waiting > 0 && <span>{waiting === 1 ? t('1 attendance waiting to send.') : t('{n} attendance waiting to send.', { n: waiting })}</span>}
      {(stuck.length > 0 || waiting > 0 || !online) && <Link href="/attendance/offline" className="underline">{stuck.length ? t('See and fix →') : t('See →')}</Link>}
      {online && waiting > 0 && <button type="button" onClick={() => sync()} className="min-h-10 underline">{t('Send now')}</button>}
    </div>
  );
}
