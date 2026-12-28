// Zelda: Ocarina of Time's text code. The Japanese cartridge holds the Japanese and the English script under the same numbers.

// What each control code turns into, and how many units (two bytes in Japanese, one in English) of settings follow it.
const CODES = {
  break: ['\n\n', 0], delayed: ['\n\n', 1], awaited: ['', 0], colour: ['', 1], shift: ['', 1], fast: ['', 0], slow: ['', 0], keep: ['', 0], event: ['', 0],
  fade: ['', 1], fadeLong: ['', 1, 2], ocarina: ['', 0], sound: ['', 1, 2], icon: ['', 1], speed: ['', 1], background: ['', 2, 3], unskippable: ['', 0],
  name: ['{PLAYER}', 0], marathon: ['{VAR_1}', 0], race: ['{VAR_2}', 0], points: ['{VAR_3}', 0], tokens: ['{VAR_4}', 0], fish: ['{VAR_5}', 0], score: ['{VAR_6}', 1], time: ['{VAR_7}', 0],
};
const names = (table) => new Map(Object.entries(table).map(([name, code]) => [code, CODES[name]]));
const JA = names({
  break: 0x81a5, delayed: 0x81a3, awaited: 0x81a4, colour: 0x0b, shift: 0x86c7, fast: 0x8189, slow: 0x818a, keep: 0x86c8, event: 0x819f, fade: 0x819e, fadeLong: 0x81f4,
  ocarina: 0x81f0, sound: 0x81f3, icon: 0x819a, speed: 0x86c9, background: 0x86b3, unskippable: 0x8199,
  name: 0x874f, marathon: 0x8791, race: 0x8792, points: 0x879b, tokens: 0x86a3, fish: 0x86a4, score: 0x869f, time: 0x81a1,
});
const EN = names({
  break: 4, delayed: 0x0c, awaited: 0x0d, colour: 5, shift: 6, fast: 8, slow: 9, keep: 0x0a, event: 0x0b, fade: 0x0e, fadeLong: 0x11,
  ocarina: 0x10, sound: 0x12, icon: 0x13, speed: 0x14, background: 0x15, unskippable: 0x1a,
  name: 0x0f, marathon: 0x16, race: 0x17, points: 0x18, tokens: 0x19, fish: 0x1d, score: 0x1e, time: 0x1f,
});
const BUTTONS = ['A', 'B', 'C', 'L', 'R', 'Z', 'C▲', 'C▼', 'C◀', 'C▶', '▼', '✚', '✚'];
const LATIN = 'ÀîÂÄÇÈÉÊËÏÔÖÙÛÜßàáâäçèéêëïôöùûü'; // from code 0x80

// The letters a player can use in a name, in code order. The game keeps this list as one of its own messages.
const LETTERS = '０１２３４５６７８９あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんぁぃぅぇぉっゃゅょがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ'
  + 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンァィゥェォッャュョガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴ'
  + 'ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ 　？！：ー（）゛゜，．／';
export const ocarinaName = (codes) => codes.map((c) => LETTERS[c] ?? '').join('').trim();

function decode(size, codes, { newline, choices, ends }, character) {
  let out = '', choosing = false;
  for (let i = 0; i < size(); i++) {
    const c = size(i);
    if (ends.includes(c)) return out.split('\n').map((l) => l.trim().replace(/[ 　]+/g, ' ')).join('\n').replace(/▶\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (c === newline) out += choosing ? '\n▶' : '\n';
    else if (choices.includes(c)) { choosing = true; if (out && !out.endsWith('\n')) out += '\n'; out += '▶'; }
    else if (codes.has(c)) { const [text, ja, en = ja] = codes.get(c); out += text; i += codes === JA ? ja : en; }
    else out += character(c);
  }
  return null;
}

export function decodeOcarina(rom, at) {
  const sjis = new TextDecoder('shift_jis');
  return decode((i) => (i === undefined ? 4000 : rom[at + i * 2] << 8 | rom[at + i * 2 + 1]), JA,
    { newline: 0x0a, choices: [0x81bc, 0x81b8], ends: [0x8170, 0x81cb] }, // the last one carries on in another message
    (c) => BUTTONS[c - 0x839f] ?? sjis.decode(new Uint8Array([c >> 8, c & 0xff])));
}

export const decodeOcarinaEnglish = (rom, at) => decode((i) => (i === undefined ? 8000 : rom[at + i]), EN,
  { newline: 1, choices: [0x1b, 0x1c], ends: [2, 7] },
  (c) => BUTTONS[c - 0x9f] ?? LATIN[c - 0x80] ?? String.fromCharCode(c));

/** Unpacks one of the ROM's compressed (Yaz0) files. */
export function unpack(rom, at) {
  const out = new Uint8Array(rom[at + 4] << 24 | rom[at + 5] << 16 | rom[at + 6] << 8 | rom[at + 7]);
  for (let i = at + 16, o = 0, bits = 0, flags; o < out.length; bits--) {
    if (!bits) { flags = rom[i++]; bits = 8; }
    if (flags >> (bits - 1) & 1) { out[o++] = rom[i++]; continue; }
    const back = ((rom[i] & 15) << 8 | rom[i + 1]) + 1, length = rom[i] >> 4 ? (rom[i] >> 4) + 2 : rom[i + 2] + 0x12;
    i += rom[i] >> 4 ? 2 : 3;
    for (let k = 0; k < length; k++, o++) out[o] = out[o - back];
  }
  return out;
}
