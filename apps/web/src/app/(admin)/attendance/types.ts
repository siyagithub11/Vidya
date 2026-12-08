import { locale } from '@/lib/money';
import type { Lang } from '@/lib/i18n/core';

export type Mark = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE';

export interface DayView {
  date: string;
  isToday: boolean;
  closed: string | null;
  session: { name: string; status: 'OPEN' | 'CLOSED' };
  canTake: boolean;
  totals: { classes: number; marked: number; toMark: number; present: number; total: number; pct: number | null; absent: number; late: number };
  sections: {
    id: string; name: string; grade: string; teacher: { id: string; name: string } | null; students: number;
    day: null | { present: number; absent: number; late: number; leave: number; markedBy: string; markedAt: string; updatedBy: string | null; updatedAt: string };
  }[];
  streaks: { studentId: string; name: string; phone: string | null; cls: string; days: number; since: string; informed: boolean }[];
}

export interface MonthView {
  month: string;
  schoolDays: number;
  pct: number | null;
  best: { name: string; pct: number } | null;
  groups: { name: string; pct: number | null; classes: number }[];
  classes: { id: string; name: string; group: string; teacher: string | null; days: number; pct: number | null }[];
  low: { studentId: string; name: string; cls: string; pct: number; days: number; absent: number }[];
}

export interface ClassDay {
  date: string;
  isToday: boolean;
  closed: string | null;
  section: { id: string; name: string; teacher: string | null };
  lock: string | null;
  day: null | { version: string; markedBy: string; markedAt: string; updatedBy: string | null; updatedAt: string };
  previousDay: string | null;
  rows: { enrollmentId: string; studentId: string; rollNo: number | null; name: string; admissionNo: string; status: Mark | null; absentBefore: boolean }[];
}

// English labels; show with t(markLabel[m]).
// i18n-keys
export const markLabel: Record<Mark, string> = { PRESENT: 'Present', ABSENT: 'Absent', LATE: 'Late', LEAVE: 'Absent – informed' };

/** "Fri, 4 Dec" */
export const dayLabel = (d: string, lang: Lang) => new Date(d + 'T00:00:00Z').toLocaleDateString(locale(lang), { weekday: lang === 'hi' ? 'long' : 'short', day: 'numeric', month: lang === 'hi' ? 'long' : 'short', timeZone: 'UTC' });
export const monthLabel = (m: string, lang: Lang) => new Date(m + '-01T00:00:00Z').toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const todayIndia = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
