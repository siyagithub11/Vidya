export interface Summary {
  session: string; billedThrough: string | null; month: string;
  collectedTodayPaise: number; receiptsToday: number;
  overduePaise: number; overdueStudents: number;
  monthBilledPaise: number; monthPaidPct: number | null;
}
export interface DueRow {
  id: string; name: string; admissionNo: string; guardianName: string | null; guardianPhone: string | null; cls: string | null;
  duePaise: number; oldestDueOn: string; status: 'DUE' | 'PART' | 'OVERDUE' | 'PART_OVERDUE';
}
export interface Outstanding { total: number; totalDuePaise: number; page: number; pageSize: number; items: DueRow[] }
export interface DayBook {
  day: string; totalPaise: number; count: number; byMode: Record<string, number>;
  rows: { id: string; receiptNo: string; amountPaise: number; mode: string; reference: string | null; receivedAt: string; voidedAt: string | null; student: { id: string; name: string; admissionNo: string }; receivedBy: { name: string } }[];
}
