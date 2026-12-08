import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numberInWordsHi, paiseInWordsHi } from '@vidya/db';

test('Hindi number words, Indian grouping', () => {
  assert.equal(numberInWordsHi(0), 'शून्य');
  assert.equal(numberInWordsHi(17), 'सत्रह');
  assert.equal(numberInWordsHi(99), 'निन्यानवे');
  assert.equal(numberInWordsHi(105), 'एक सौ पाँच');
  assert.equal(numberInWordsHi(2017), 'दो हज़ार सत्रह');
  assert.equal(numberInWordsHi(1234567), 'बारह लाख चौंतीस हज़ार पाँच सौ सड़सठ');
  assert.equal(numberInWordsHi(10000000), 'एक करोड़');
});

test('Hindi amount in words', () => {
  assert.equal(paiseInWordsHi(250000), 'दो हज़ार पाँच सौ रुपये');
  assert.equal(paiseInWordsHi(250050), 'दो हज़ार पाँच सौ रुपये और पचास पैसे');
});
