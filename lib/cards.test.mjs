import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dueCards, mergeCards, review, stamp } from './cards.mjs';

test('Got it moves through 1, 3, 7, 14 and 30 days and stays at 30; Again starts over', () => {
  const day = (n) => new Date(2027, 0, 1 + n).getTime(), evening = (n) => new Date(2027, 0, 1 + n, 21).getTime();
  let card = { step: 0, due: 0 }, at = 0;
  for (const days of [1, 3, 7, 14, 30, 30]) {
    card = review(card, true, evening(at));
    at += days;
    assert.equal(card.due, day(at));
  }
  card = review(card, false, evening(at));
  assert.equal(review(card, true, evening(at)).due, day(at + 1));
});

test('a card marked Again comes back after the others that are due', () => {
  const again = { id: 'a', ...review({ step: 2, due: 5 }, false, 100) };
  assert.deepEqual(dueCards([again, { id: 'b', due: 50 }, { id: 'c', due: 101 }], 100).map((c) => c.id), ['b', 'a']);
});

test('cards changed on two devices: the latest change wins, and a deleted word stays deleted', () => {
  const start = [{ id: 'a', step: 0 }, { id: 'b', step: 0 }, { id: 'c', step: 0 }];
  const phone = stamp(start, [{ ...start[0], step: 1 }, start[1]], 10); // reviewed a, deleted c
  const computer = stamp(start, [{ ...start[0], step: 2 }, start[1], start[2], { id: 'd', step: 0 }], 20); // reviewed a later, added d
  const merged = mergeCards(phone, computer), step = (id) => merged.find((c) => c.id === id).step;
  assert.deepEqual([step('a'), step('b'), step('d')], [2, 0, 0]);
  assert.equal(merged.find((c) => c.id === 'c').deleted, true);
  assert.deepEqual(new Set(mergeCards(computer, phone)), new Set(merged), 'same from either side');
  assert.deepEqual(stamp(merged, merged.filter((c) => !c.deleted), 30).filter((c) => c.changed === 30), [], 'nothing changed');
});
