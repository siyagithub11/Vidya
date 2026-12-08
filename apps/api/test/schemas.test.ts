import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phone } from '../src/common/schemas';
import { formatPaise, rupeesToPaise } from '@vidya/db';

test('phone accepts common Indian formats and cleans them', () => {
  for (const raw of ['9810000001', '+91 98100 00001', '0 98100-00001', '919810000001']) {
    assert.equal(phone.parse(raw), '9810000001');
  }
});

test('phone rejects bad numbers', () => {
  for (const raw of ['12345', '5810000001', '98100000012', 'abcdefghij']) {
    assert.equal(phone.safeParse(raw).success, false, raw);
  }
});

test('money is paise, shown in Indian grouping', () => {
  assert.equal(rupeesToPaise('₹3,44,800'), 34480000);
  assert.equal(rupeesToPaise(1250.5), 125050);
  assert.equal(formatPaise(34480000), '₹3,44,800');
  assert.throws(() => rupeesToPaise('-5'));
});

import { parseClass, parseDate, parsePhone } from '@vidya/db';

test('class is read the way schools write it', () => {
  const cases: [string, string | undefined, string | null][] = [
    ['8B', undefined, '8B'], ['VIII-B', undefined, '8B'], ['Class 8 - B', undefined, '8B'], ['Std. VIII(B)', undefined, '8B'],
    ['U.K.G. A', undefined, 'UKGA'], ['UKG', 'a', 'UKGA'], ['IX', 'D', '9D'], ['12th A', undefined, '12A'], ['Nursery', undefined, 'Nursery'],
    ['13A', undefined, null], ['VIIIBB', undefined, null], ['', undefined, null],
  ];
  for (const [c, s, want] of cases) {
    const r = parseClass(c, s);
    assert.equal(r ? r.grade + r.section : null, want, `${c} ${s ?? ''}`);
  }
});

test('dates: day first, Excel serials, invalid dates rejected', () => {
  const iso = (x: unknown) => parseDate(x)?.toISOString().slice(0, 10) ?? null;
  assert.equal(iso('05/07/2014'), '2014-07-05');
  assert.equal(iso('5-7-14'), '2014-07-05');
  assert.equal(iso('5 Jul 2014'), '2014-07-05');
  assert.equal(iso('41825'), '2014-07-05');
  assert.equal(iso('31/02/2014'), null);
  assert.equal(iso('12-13-2020'), null);
});

test('parent phone', () => {
  assert.equal(parsePhone(9876543210), '9876543210');
  assert.equal(parsePhone('+91-98765 43210'), '9876543210');
  assert.equal(parsePhone('12345'), null);
});
