// Works on one game line and the words Claude found in it.

/** Puts the names the game filled in back into a line, for showing. U+FE0E keeps an iPhone from turning symbols such as ▶ into emoji. */
export const fill = (text, names) => text.replace(/\{(\w+)\}/g, (_, name) => names[name] || '…').replace(/(?![\d#*])\p{Emoji}/gu, '$&\uFE0E');

/**
 * Finds each word's place in the line. Returns the line in pieces: strings for the gaps, and { ...word, start } for words.
 * Returns null if the words don't spell out exactly this line, so a reworded answer can't slip by.
 */
export function place(ja, words) {
  const pieces = [], space = /\s/;
  let at = 0;
  const gap = () => { const start = at; while (space.test(ja[at] ?? '')) at++; if (at > start) pieces.push(ja.slice(start, at)); };
  for (const word of words) {
    gap();
    const start = at;
    for (const ch of word.text.replace(/\s+/g, '')) { // split by character, but count by code unit
      while (space.test(ja[at] ?? '')) at++;
      if (!ja.startsWith(ch, at)) return null;
      at += ch.length;
    }
    if (at > start) pieces.push({ ...word, start });
  }
  gap();
  return at === ja.length ? pieces : null;
}

/** Puts the pieces from `place` with the English of their sentence: [{ en, pieces }]. An answer saved before sentences were kept gives null. */
export function pairs(pieces, sentences) {
  if (!sentences) return null;
  const all = sentences.map((en) => ({ en, pieces: [] }));
  let at = 0;
  for (const p of pieces) { at = p.sentence ?? at; all[at].pieces.push(p); }
  for (const s of all) while (typeof s.pieces.at(-1) === 'string') s.pieces.pop(); // the gap before the next sentence
  return all.filter((s) => s.pieces.length);
}

/** The same from the game's own text, for when there are no sentences: each message box with the box of the English game. Null unless both have equally many. */
export function boxes(ja, en, pieces) {
  const split = (text) => text.split(/\n\n+/).filter((box) => box.trim());
  const japanese = split(ja), english = split(en ?? '');
  if (japanese.length < 2 || japanese.length !== english.length) return null;
  if (!pieces) return japanese.map((text, i) => ({ en: english[i], pieces: [{ text }] }));
  return pairs(pieces.map((p) => (typeof p === 'string' ? p : { ...p, sentence: split(ja.slice(0, p.start + 1)).length - 1 })), english);
}

/** What to look a word up by. Claude leaves out fields that only repeat the word. */
export const entry = ({ text, kanji, reading, dictionary, dictionaryReading, meaning }) => (dictionary
  ? { dictionary, reading: dictionaryReading ?? dictionary, meaning }
  : { dictionary: kanji ?? text, reading: reading ?? text, meaning });

/** The sentence around a position, for the flashcard. */
export function sentence(ja, start) {
  const ends = [...ja.matchAll(/[。！？]+[”」]?|\n\n/g)].map((m) => m.index + m[0].length);
  return ja.slice(ends.findLast((e) => e <= start) ?? 0, ends.find((e) => e > start)).trim();
}

const hiragana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** Puts readings over the kanji only: 走りながら + はしりながら -> 走(はし) りながら. */
export function furigana(written, reading) {
  const runs = written.match(/\p{Script=Han}+|\P{Script=Han}+/gu) ?? [];
  const isKanji = (run) => /\p{Script=Han}/u.test(run);
  if (!reading || !runs.some(isKanji)) return [{ text: written }];
  const pattern = runs.map((run) => (isKanji(run) ? '(.+?)' : hiragana(run).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
  const found = new RegExp(`^${pattern}$`, 'u').exec(hiragana(reading));
  if (!found) return [{ text: written, reading }];
  let n = 1;
  return runs.map((run) => (isKanji(run) ? { text: run, reading: found[n++] } : { text: run }));
}
