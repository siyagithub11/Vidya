// Pure billing rules: which lines go on which student's bill for which month.
// No database here, so the rules can be tested on their own (test/billing.test.ts).

export type Frequency = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'ONE_TIME';

export interface HeadRule {
  feeHeadId: string;
  name: string;
  frequency: Frequency;
  transportOnly: boolean;
  isTuition: boolean;
  amountPaise: number; // for this student's grade; 0 = not charged
}

export interface BillStudent {
  id: string;
  rte: boolean;
  transport: boolean;
  hasSibling: boolean; // another active child with the same parent phone
  newAdmission: boolean; // admitted this session through Vidya (not imported)
  firstMonth: string; // first month this student is billed, "2026-04"
}

export interface Line { feeHeadId: string; name: string; amountPaise: number }

export interface Concessions {
  siblingPct: number;
  siblingHeadId: string;
  rteHeadId: string;
}

/** Index of a month inside the session: session starts "2026-04" → "2026-04" is 0, "2026-07" is 3. */
export function monthIndex(sessionStart: string, month: string): number {
  const [sy, sm] = sessionStart.split('-').map(Number);
  const [y, m] = month.split('-').map(Number);
  return (y - sy) * 12 + (m - sm);
}

/** Lines for one student's bill for one month. Empty array = no bill this month. */
export function billLines(st: BillStudent, month: string, sessionStart: string, heads: HeadRule[], c: Concessions): Line[] {
  if (monthIndex(st.firstMonth, month) < 0) return [];
  const idx = monthIndex(sessionStart, month);
  const isFirst = month === st.firstMonth;
  const lines: Line[] = [];

  for (const h of heads) {
    if (h.amountPaise <= 0) continue;
    if (h.transportOnly && !st.transport) continue;
    const due =
      h.frequency === 'MONTHLY' ||
      (h.frequency === 'QUARTERLY' && idx % 3 === 0) ||
      // Annual heads: in the first month of the session, or a late joiner's first month.
      (h.frequency === 'ANNUAL' && (idx === 0 || isFirst)) ||
      (h.frequency === 'ONE_TIME' && isFirst && st.newAdmission);
    if (due) lines.push({ feeHeadId: h.feeHeadId, name: h.name, amountPaise: h.amountPaise });
  }
  if (!lines.length) return [];

  if (st.rte) {
    // RTE seat: the state pays. Everything except transport is waived.
    const waived = lines.filter((l) => !heads.find((h) => h.feeHeadId === l.feeHeadId)?.transportOnly).reduce((a, l) => a + l.amountPaise, 0);
    if (waived > 0) lines.push({ feeHeadId: c.rteHeadId, name: 'RTE concession', amountPaise: -waived });
  } else if (st.hasSibling && c.siblingPct > 0) {
    const tuition = lines.filter((l) => heads.find((h) => h.feeHeadId === l.feeHeadId)?.isTuition).reduce((a, l) => a + l.amountPaise, 0);
    const off = Math.round((tuition * c.siblingPct) / 100);
    if (off > 0) lines.push({ feeHeadId: c.siblingHeadId, name: `Sibling discount ${c.siblingPct}%`, amountPaise: -off });
  }
  return lines;
}

/** Late fine for one overdue bill: per started week after the due date, capped. */
export function lateFine(dueOn: Date, today: Date, perWeekPaise: number, maxPaise: number): number {
  if (perWeekPaise <= 0) return 0;
  const days = Math.floor((startOfDay(today).getTime() - startOfDay(dueOn).getTime()) / 86400000);
  if (days <= 0) return 0;
  const fine = Math.ceil(days / 7) * perWeekPaise;
  return maxPaise > 0 ? Math.min(fine, maxPaise) : fine;
}

function startOfDay(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Pay the oldest bills first. Returns how much goes to each bill. */
export function allocate(amountPaise: number, bills: { id: string; balancePaise: number }[]): { id: string; amountPaise: number }[] {
  const out: { id: string; amountPaise: number }[] = [];
  let left = amountPaise;
  for (const b of bills) {
    if (left <= 0) break;
    const take = Math.min(left, b.balancePaise);
    if (take > 0) {
      out.push({ id: b.id, amountPaise: take });
      left -= take;
    }
  }
  return out;
}

/** Today's date in India, as a UTC-midnight Date (dates in the database are stored this way). */
export function indiaToday(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/** Start and end (UTC instants) of a calendar day in India: "2026-12-04" → [03 Dec 18:30Z, 04 Dec 18:30Z) */
export function indiaDayRange(day: string): [Date, Date] {
  const start = new Date(new Date(day + 'T00:00:00Z').getTime() - 330 * 60000);
  return [start, new Date(start.getTime() + 86400000)];
}
