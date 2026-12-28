import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxes, entry, fill, furigana, pairs, place, sentence } from './line.mjs';

test('place finds every word, keeps the gaps, and refuses other wording', () => {
  const ja = 'あなたも ついて\nきなさい！', words = ['あなた', 'も', 'ついてきなさい', '！'].map((text) => ({ text }));
  assert.deepEqual(place(ja, words), [{ text: 'あなた', start: 0 }, { text: 'も', start: 3 }, ' ', { text: 'ついてきなさい', start: 5 }, { text: '！', start: 13 }]);
  assert.equal(place(ja, words.slice(0, 3)), null, 'missing the end');
  assert.equal(place(ja, [{ text: '貴方' }, ...words.slice(1)]), null, 'different characters');
});

test('pairs puts each sentence with its English', () => {
  const words = [['ねこ', 0], ['だ。', 0], ['いぬ', 1], ['も', 1]].map(([text, sentence]) => ({ text, sentence }));
  const got = pairs(place('ねこ\nだ。\n\nいぬ も', words), ['A cat.', 'A dog too.']);
  assert.deepEqual(got.map((s) => [s.pieces.map((p) => p.text ?? p).join(''), s.en]), [['ねこ\nだ。', 'A cat.'], ['いぬ も', 'A dog too.']]);
  assert.equal(pairs(place('ねこ', [{ text: 'ねこ' }]), undefined), null, 'saved before there were sentences');
});

test('boxes pairs the message boxes of both games, with or without the words', () => {
  const ja = 'ねこ\nだ。\n\nいぬ。', en = 'A\ncat.\n\nA dog.', words = ['ねこ', 'だ', '。', 'いぬ', '。'].map((text) => ({ text }));
  const read = (got) => got.map((b) => [b.pieces.map((p) => p.text ?? p).join(''), b.en]);
  const want = [['ねこ\nだ。', 'A\ncat.'], ['いぬ。', 'A dog.']];
  assert.deepEqual(read(boxes(ja, en, place(ja, words))), want);
  assert.deepEqual(read(boxes(ja, en, null)), want);
  assert.equal(boxes(ja, 'A cat. A dog.', null), null, 'a different number of boxes');
  assert.equal(boxes(ja, undefined, null), null, 'no English');
});

test('furigana sits over kanji only', () => {
  assert.deepEqual(furigana('走りながら', 'はしりながら'), [{ text: '走', reading: 'はし' }, { text: 'りながら' }]);
  assert.deepEqual(furigana('引っ越しやさん', 'ひっこしやさん').map((r) => r.reading), ['ひ', undefined, 'こ', undefined]);
  assert.deepEqual(furigana('今日', 'きょう'), [{ text: '今日', reading: 'きょう' }]);
  assert.deepEqual(furigana('カギ', null), [{ text: 'カギ' }]);
  assert.deepEqual(furigana('来た', 'くる'), [{ text: '来た', reading: 'くる' }], 'a reading that does not fit still shows');
});

test('entry fills in what Claude left out', () => {
  assert.deepEqual(entry({ text: 'きた', kanji: '来た', reading: 'きた', dictionary: '来る', dictionaryReading: 'くる', meaning: 'came' }), { dictionary: '来る', reading: 'くる', meaning: 'came' });
  assert.deepEqual(entry({ text: 'なんだ', dictionary: 'なのだ', meaning: 'you see' }), { dictionary: 'なのだ', reading: 'なのだ', meaning: 'you see' });
  assert.deepEqual(entry({ text: 'まち', kanji: '町', reading: 'まち', meaning: 'town' }), { dictionary: '町', reading: 'まち', meaning: 'town' });
});

test('sentence and fill', () => {
  const ja = 'おい！ {PLAYER}や！\nもう あさだ。\n\nおきろ';
  assert.equal(sentence(ja, 4), '{PLAYER}や！');
  assert.equal(sentence(ja, ja.indexOf('あさ')), 'もう あさだ。');
  assert.equal(sentence(ja, ja.indexOf('おきろ')), 'おきろ');
  assert.equal(fill('{PLAYER}と{RIVAL}', { PLAYER: 'リンク' }), 'リンクと…');
  assert.equal(fill('▶はい 1#*', {}), '▶\uFE0Eはい 1#*');
});
