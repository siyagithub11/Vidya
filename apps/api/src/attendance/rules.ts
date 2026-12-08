// Pure attendance rules (no database), so they can be unit-tested.

export type Mark = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE';

/** "2026-12-04" for a UTC-midnight date (how @db.Date values come back). */
export const dayKey = (d: Date) => d.toISOString().slice(0, 10);
export const fromKey = (k: string) => new Date(k + 'T00:00:00Z');

/** Present means in class: PRESENT or LATE. LEAVE ("absent – informed") counts as absent. */
export const isPresent = (s: Mark) => s === 'PRESENT' || s === 'LATE';

/** Whole percent, no decimals (design rule). null when there is nothing to divide. */
export function pct(present: number, total: number): number | null {
  return total > 0 ? Math.round((present / total) * 100) : null;
}

/** Why the school is closed on this day, or null when it is a school day. */
export function closedReason(date: Date, holidays: Map<string, string>): string | null {
  const h = holidays.get(dayKey(date));
  if (h) return h;
  return date.getUTCDay() === 0 ? 'Sunday' : null;
}

export function countMarks(marks: Mark[]) {
  const c = { present: 0, absent: 0, late: 0, leave: 0 };
  for (const m of marks) {
    if (m === 'PRESENT') c.present++;
    else if (m === 'LATE') { c.late++; c.present++; }
    else if (m === 'LEAVE') { c.leave++; c.absent++; }
    else c.absent++;
  }
  return c;
}

/**
 * Students absent on the last `min` or more days their class took attendance, in a row.
 * `days`: the days each class took attendance (any order). `notPresent`: ABSENT / LEAVE marks.
 * A day with no mark for the student counts as present (or not yet in the class), which ends the run.
 */
export function absentStreaks(
  days: { sectionId: string; date: string }[],
  notPresent: { studentId: string; sectionId: string; date: string; status: 'ABSENT' | 'LEAVE' }[],
  min = 3,
) {
  const bySection = new Map<string, string[]>();
  for (const d of days) bySection.set(d.sectionId, [...(bySection.get(d.sectionId) ?? []), d.date]);
  for (const list of bySection.values()) list.sort().reverse();

  const marks = new Map<string, Map<string, 'ABSENT' | 'LEAVE'>>();
  const sectionOf = new Map<string, string>();
  for (const m of notPresent) {
    if (!marks.has(m.studentId)) marks.set(m.studentId, new Map());
    marks.get(m.studentId)!.set(m.date, m.status);
    sectionOf.set(m.studentId, m.sectionId);
  }

  const out: { studentId: string; sectionId: string; days: number; since: string; informed: boolean }[] = [];
  for (const [studentId, mine] of marks) {
    const sectionId = sectionOf.get(studentId)!;
    let n = 0, since = '', informed = true;
    for (const date of bySection.get(sectionId) ?? []) {
      const s = mine.get(date);
      if (!s) break;
      n++; since = date;
      if (s !== 'LEAVE') informed = false;
    }
    if (n >= min) out.push({ studentId, sectionId, days: n, since, informed });
  }
  return out.sort((a, b) => Number(a.informed) - Number(b.informed) || b.days - a.days);
}

/** Class groups for the report, like the design: Pre-primary, 1–5, 6–8, 9–10, 11–12. */
export function classGroup(grade: string): string {
  if (['Nursery', 'LKG', 'UKG'].includes(grade)) return 'Nursery–UKG';
  const g = Number(grade);
  return g <= 5 ? 'Class 1–5' : g <= 8 ? 'Class 6–8' : g <= 10 ? 'Class 9–10' : 'Class 11–12';
}
export const GROUP_ORDER = ['Nursery–UKG', 'Class 1–5', 'Class 6–8', 'Class 9–10', 'Class 11–12'];
