import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readScreen } from './explain.mjs';

// A stand-in for Claude, so tests cost nothing.
const claude = (answer, stop_reason = 'end_turn') => {
  const sent = [];
  return { sent, messages: { parse: async (request) => { sent.push(request); return { stop_reason, parsed_output: answer, usage: { input_tokens: 1, output_tokens: 1 } }; } } };
};
const answer = { japanese: 'ねこが\nいる', words: [{ text: 'ねこ', meaning: 'cat' }, { text: 'が' }, { text: 'いる', meaning: 'is there' }], literal: 'There is a cat.', grammar: [] };

test('reading the screen sends the picture and gives a line like any other', async () => {
  const client = claude(answer), got = await readScreen(client, { title: 'Test', image: 'iVBOR' });
  assert.equal(client.sent[0].messages[0].content[0].source.data, 'iVBOR');
  assert.equal(got.ja, 'ねこが\nいる');
  assert.equal(got.words.length, 3);
});
test('keeps the translation when the words do not spell out the text', async () => {
  const got = await readScreen(claude({ ...answer, words: [{ text: 'いぬ' }] }), { title: 'Test', image: 'iVBOR' });
  assert.deepEqual([got.words, got.literal], [[], 'There is a cat.']);
});
test('a cut-off answer is an error', async () => {
  await assert.rejects(readScreen(claude(answer, 'max_tokens'), { title: 'Test', image: 'iVBOR' }), /max_tokens/);
});
