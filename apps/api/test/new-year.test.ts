import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextSessionName } from '../src/new-year/new-year.service';

test('next session name follows the current one', () => {
  assert.equal(nextSessionName('2026-27', new Date('2027-04-01')), '2027-28');
  assert.equal(nextSessionName('2026-27', new Date('2026-12-21')), '2027-28');
  assert.equal(nextSessionName('2099-00', new Date('2100-04-01')), '2100-01');
  assert.equal(nextSessionName('2026-2027', new Date('2027-04-01')), '2027-28');
  assert.equal(nextSessionName('Year A', new Date('2027-04-01')), '2027-28');
});
