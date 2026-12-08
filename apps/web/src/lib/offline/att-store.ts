'use client';
// Attendance without internet. Kept in this browser (localStorage), per staff login:
//  - rosters: the class list last seen online, so the page can open with no internet;
//  - outbox: attendance saved with no internet, sent by syncOutbox() when the internet is back.
// Cleared on log out (clearOffline). Nothing here is trusted by the server: it checks everything again on send.
import { api, ApiError } from '@/lib/api';
import type { ClassDay, Mark } from '@/app/(admin)/attendance/types';

const ROSTER = 'vidya.att.roster.';
const OUTBOX = 'vidya.att.outbox';
const OWNER = 'vidya.att.user';
export const OFFLINE_EVENT = 'vidya-offline-change';

export interface CachedRoster { d: ClassDay; savedAt: string }
export interface OutboxItem {
  id: string;
  sectionId: string;
  cls: string;
  date: string;
  version: string | null;
  takenAt: string;
  marks: { enrollmentId: string; status: Mark }[];
  present: number;
  absent: number;
  state: 'waiting' | 'conflict' | 'failed';
  message?: string;
}

const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};
const changed = () => window.dispatchEvent(new Event(OFFLINE_EVENT));

/** Today in India as "2026-12-05" (the phone's clock). */
export const indiaToday = (now = new Date()) => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** A different staff login on this browser starts clean, so one teacher never sees another's saved lists. */
export function claimFor(userId: string) {
  const prev = localStorage.getItem(OWNER);
  if (prev && prev !== userId) clearOffline(false);
  localStorage.setItem(OWNER, userId);
}

export function saveRoster(d: ClassDay) {
  try { localStorage.setItem(ROSTER + d.section.id, JSON.stringify({ d, savedAt: new Date().toISOString() } satisfies CachedRoster)); } catch { /* storage full: offline just won't have it */ }
}
export const getRoster = (sectionId: string) => read<CachedRoster | null>(ROSTER + sectionId, null);
export function listRosters(): CachedRoster[] {
  const out: CachedRoster[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(ROSTER)) { const r = read<CachedRoster | null>(k, null); if (r) out.push(r); }
  }
  return out.sort((a, b) => a.d.section.name.localeCompare(b.d.section.name));
}

export const getOutbox = () => read<OutboxItem[]>(OUTBOX, []);
function setOutbox(items: OutboxItem[]) { localStorage.setItem(OUTBOX, JSON.stringify(items)); changed(); }

/** Keep one entry per class and day: a newer save replaces the older one. */
export function queue(item: Omit<OutboxItem, 'id' | 'state'>) {
  const rest = getOutbox().filter((x) => !(x.sectionId === item.sectionId && x.date === item.date));
  setOutbox([...rest, { ...item, id: `${item.sectionId}:${item.date}`, state: 'waiting' }]);
}
export function dropItem(id: string) { setOutbox(getOutbox().filter((x) => x.id !== id)); }

let running: Promise<number> | null = null;
/**
 * Send waiting attendance. Returns how many were sent. Stops at the first network failure (still offline).
 * `force` = the teacher chose "send mine anyway" for a conflict.
 */
export function syncOutbox(force?: string): Promise<number> {
  if (running) return running;
  running = (async () => {
    let sent = 0;
    for (const item of getOutbox()) {
      if (item.state !== 'waiting' && item.id !== force) continue;
      try {
        await api(`/attendance/classes/${item.sectionId}`, { method: 'PUT', body: { date: item.date, version: item.version, confirm: item.id === force, takenAt: item.takenAt, marks: item.marks } });
        dropItem(item.id);
        sent++;
      } catch (e) {
        if (!(e instanceof ApiError) || e.status >= 500) break; // no internet or server down: try again later
        if (e.status === 401) break; // logged out: send after the next login
        const state = e.code === 'ALREADY_SAVED' ? 'conflict' : 'failed';
        setOutbox(getOutbox().map((x) => (x.id === item.id ? { ...x, state, message: e.message } : x)));
      }
    }
    return sent;
  })().finally(() => { running = null; });
  return running;
}

/** Log out: forget saved class lists and the offline page. `all` also drops unsent attendance. */
export function clearOffline(all = true) {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k?.startsWith(ROSTER) || (all && k === OUTBOX)) localStorage.removeItem(k);
  }
  if (all) localStorage.removeItem(OWNER);
  if ('caches' in window) caches.delete('vidya-pages').catch(() => null);
  changed();
}
