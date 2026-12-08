import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absentStreaks, classGroup, closedReason, countMarks, fromKey, pct } from '../src/attendance/rules';

test('percent is whole, null when nothing taken', () => {
  assert.equal(pct(38, 40), 95);
  assert.equal(pct(2, 3), 67);
  assert.equal(pct(0, 0), null);
});

test('late counts as present, leave as absent', () => {
  assert.deepEqual(countMarks(['PRESENT', 'LATE', 'ABSENT', 'LEAVE', 'PRESENT']), { present: 3, absent: 2, late: 1, leave: 1 });
});

test('Sundays and holidays are closed', () => {
  const hol = new Map([['2026-11-09', 'Diwali']]);
  assert.equal(closedReason(fromKey('2026-12-06'), hol), 'Sunday');
  assert.equal(closedReason(fromKey('2026-11-09'), hol), 'Diwali');
  assert.equal(closedReason(fromKey('2026-12-04'), hol), null);
});

test('absent streak counts the class days in a row, newest first', () => {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((date) => ({ sectionId: '4B', date }));
  const notPresent = [
    // Kabir: absent the last 3 days → listed, not informed
    ...['2026-12-02', '2026-12-03', '2026-12-04'].map((date) => ({ studentId: 'kabir', sectionId: '4B', date, status: 'ABSENT' as const })),
    // Advik: absent 3 days but came on the last day → not listed
    ...['2026-12-01', '2026-12-02', '2026-12-03'].map((date) => ({ studentId: 'advik', sectionId: '4B', date, status: 'ABSENT' as const })),
    // Aadhya: on leave 4 days → listed, informed
    ...days.map((d) => ({ studentId: 'aadhya', sectionId: '4B', date: d.date, status: 'LEAVE' as const })),
  ];
  const r = absentStreaks(days, notPresent);
  assert.deepEqual(r.map((x) => [x.studentId, x.days, x.informed, x.since]), [
    ['kabir', 3, false, '2026-12-02'],
    ['aadhya', 4, true, '2026-12-01'],
  ]);
});

test('a day the class did not take attendance does not break the run', () => {
  // 4B took no attendance on 3 Dec (teacher absent); Kabir absent 1, 2 and 4 Dec.
  const days = ['2026-12-01', '2026-12-02', '2026-12-04'].map((date) => ({ sectionId: '4B', date }));
  const marks = ['2026-12-01', '2026-12-02', '2026-12-04'].map((date) => ({ studentId: 'k', sectionId: '4B', date, status: 'ABSENT' as const }));
  assert.equal(absentStreaks(days, marks)[0].days, 3);
});

test('class groups follow the design', () => {
  assert.equal(classGroup('UKG'), 'Nursery–UKG');
  assert.equal(classGroup('5'), 'Class 1–5');
  assert.equal(classGroup('8'), 'Class 6–8');
  assert.equal(classGroup('10'), 'Class 9–10');
  assert.equal(classGroup('12'), 'Class 11–12');
});
