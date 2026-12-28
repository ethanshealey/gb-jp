import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMatcher } from './match.mjs';

const lines = [{ ja: '{PLAYER}！' }, { ja: 'ママ“{PLAYER}！\nついたわよ！' }, { ja: 'ママ“{PLAYER}！\nついたわよ！\n\n{PLAYER}の へや' }, { ja: 'なに？（ほんと）' }];
const match = createMatcher(lines);

test('finds a line whatever name the player chose, ignoring spacing', () => {
  assert.equal(match('ママ“サトシ！\nついたわよ！').line, lines[1]);
  assert.equal(match('ママ“サトシ！ ついたわよ！ サトシの へや').line, lines[2]);
  assert.equal(match('なに？\n（ほんと）').line, lines[3]);
});
test('reports the name the game filled in', () => {
  assert.deepEqual(match('ママ“サトシ！\nついたわよ！').names, { PLAYER: 'サトシ' });
});
test('gives nothing rather than a wrong line', () => {
  assert.equal(match('サトシ！'), null, 'mostly a name');
  assert.equal(match('ママ“サトシ！'), null);
  assert.equal(match(''), null);
});
