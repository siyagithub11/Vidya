import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate, billLines, lateFine, monthIndex, type HeadRule, type BillStudent } from '../src/fees/billing';

const heads: HeadRule[] = [
  { feeHeadId: 'tui', name: 'Tuition', frequency: 'MONTHLY', transportOnly: false, isTuition: true, amountPaise: 450000 },
  { feeHeadId: 'bus', name: 'Transport', frequency: 'MONTHLY', transportOnly: true, isTuition: false, amountPaise: 120000 },
  { feeHeadId: 'ann', name: 'Annual charges', frequency: 'ANNUAL', transportOnly: false, isTuition: false, amountPaise: 850000 },
  { feeHeadId: 'exm', name: 'Exam', frequency: 'QUARTERLY', transportOnly: false, isTuition: false, amountPaise: 100000 },
  { feeHeadId: 'adm', name: 'Admission', frequency: 'ONE_TIME', transportOnly: false, isTuition: false, amountPaise: 1000000 },
];
const c = { siblingPct: 10, siblingHeadId: 'sib', rteHeadId: 'rte' };
const base: BillStudent = { id: 's', rte: false, transport: false, hasSibling: false, newAdmission: false, firstMonth: '2026-04' };
const sum = (l: { amountPaise: number }[]) => l.reduce((a, x) => a + x.amountPaise, 0);

test('April bill of an old student: tuition + annual + exam, no admission', () => {
  const l = billLines(base, '2026-04', '2026-04', heads, c);
  assert.deepEqual(l.map((x) => x.feeHeadId), ['tui', 'ann', 'exm']);
});

test('May: tuition only; July: tuition + exam (quarterly)', () => {
  assert.deepEqual(billLines(base, '2026-05', '2026-04', heads, c).map((x) => x.feeHeadId), ['tui']);
  assert.deepEqual(billLines(base, '2026-07', '2026-04', heads, c).map((x) => x.feeHeadId), ['tui', 'exm']);
});

test('new admission in September: admission + annual in first month, nothing before', () => {
  const s = { ...base, newAdmission: true, firstMonth: '2026-09' };
  assert.deepEqual(billLines(s, '2026-08', '2026-04', heads, c), []);
  assert.deepEqual(billLines(s, '2026-09', '2026-04', heads, c).map((x) => x.feeHeadId), ['tui', 'ann', 'adm']);
  assert.deepEqual(billLines(s, '2026-10', '2026-04', heads, c).map((x) => x.feeHeadId), ['tui', 'exm']);
});

test('bus user pays transport', () => {
  assert.equal(sum(billLines({ ...base, transport: true }, '2026-05', '2026-04', heads, c)), 570000);
});

test('sibling: 10% off tuition only', () => {
  const l = billLines({ ...base, hasSibling: true, transport: true }, '2026-05', '2026-04', heads, c);
  assert.equal(l.at(-1)!.amountPaise, -45000);
  assert.equal(sum(l), 450000 + 120000 - 45000);
});

test('RTE: everything waived except transport', () => {
  assert.equal(sum(billLines({ ...base, rte: true }, '2026-04', '2026-04', heads, c)), 0);
  assert.equal(sum(billLines({ ...base, rte: true, transport: true }, '2026-05', '2026-04', heads, c)), 120000);
});

test('late fine per started week, capped', () => {
  const due = new Date('2026-10-10T00:00:00Z');
  assert.equal(lateFine(due, new Date('2026-10-10T00:00:00Z'), 15000, 60000), 0);
  assert.equal(lateFine(due, new Date('2026-10-11T00:00:00Z'), 15000, 60000), 15000);
  assert.equal(lateFine(due, new Date('2026-10-24T00:00:00Z'), 15000, 60000), 30000);
  assert.equal(lateFine(due, new Date('2026-12-24T00:00:00Z'), 15000, 60000), 60000);
});

test('payments go to the oldest bill first', () => {
  assert.deepEqual(allocate(500000, [{ id: 'oct', balancePaise: 450000 }, { id: 'nov', balancePaise: 450000 }]), [
    { id: 'oct', amountPaise: 450000 },
    { id: 'nov', amountPaise: 50000 },
  ]);
  assert.equal(monthIndex('2026-04', '2027-01'), 9);
});
