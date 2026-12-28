import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeEmerald, parseEmeraldCharmap } from '../lib/emerald.mjs';
import { decodeOcarina, decodeOcarinaEnglish, unpack } from '../lib/ocarina.mjs';
import { decodeZelda } from '../lib/zelda.mjs';
import { align, decodeMario, decodeMetroid, parseMetroidCharmap, zeldaEnglish } from './extract.mjs';

test('Emerald text: kana, names, line and page breaks, formatting codes', () => {
  const charmap = parseEmeraldCharmap("'A' = 01\n'あ' = 01\n'い' = 02\n");
  const rom = Buffer.from([0x01, 0xfe, 0x02, 0xfb, 0xfd, 0x01, 0xfc, 0x01, 0x02, 0x01, 0xff, 0x02]);
  assert.equal(decodeEmerald(rom, 0, charmap), 'あ\nい\n\n{PLAYER}あ');
  assert.equal(decodeEmerald(Buffer.from([0x01, 0x02]), 0, charmap), null, 'no end marker');
});

test('Metroid text: wide symbols decode once and spacing codes are dropped', () => {
  const charmap = parseMetroidCharmap("'敵' = 0800\nSelect_button = 02C9 02CA 02CC\n");
  const rom = Buffer.from(new Uint16Array([0x8062, 0x0800, 0xfe00, 0x02c9, 0x02ca, 0x02cc, 0xff00]).buffer);
  assert.equal(decodeMetroid(rom, 0, charmap), '敵\n{Select_button}');
});

test('align skips a line missing from one side and flags its neighbours', () => {
  const ja = ['はい？', 'オダマキはかせに あいさつ した？', '{PLAYER}！', 'ながい ながい おはなしを きいて くれて ありがとう！\n\nまたね'];
  const en = ['Yes?', 'Did you greet PROF. BIRCH?', 'An extra line that only the English game has, quite long.', '{PLAYER}!', 'Thank you for listening to my very, very long story today!\n\nBye'];
  const pairs = align(ja.map((text) => ({ text })), en.map((text) => ({ text })));
  assert.deepEqual(pairs.map(([i, j]) => [i, j]), [[0, 0], [1, 1], [2, 3], [3, 4]]);
  assert.equal(pairs[2][2], true);
});

test('Mario text: last code in the table, breaks, and padding removed', () => {
  assert.equal(decodeMario(Buffer.from([0x5f, 0x19, 0x01, 0x49, 0xf0, 0x49, 0x49, 0xf0, 0x47, 0x41, 0x41, 0x41, 0xff]), 0), '▶はい\n\n3…');
});

test('Zelda text: every code takes the right number of bytes, in both languages', () => {
  const codes = [0x03, 0x00, 0x95, 0x02, 0x02, 0x04, 0x10, 0x0e, 0x04, 0x11, 0x01, 0x0a, 0x06, 0x00, 0x20, 0x0d, 0x3f, 0x0a, 0x0a, 0x0a, 0x0a, 0x0c, 0x08, 0x0e, 0x22, 0x0a, 0x05, 0x03, 0x09, 0x10, 0x84, 0x20, 0x20, 0x05, 0xff, 0x12, 0x07, 0x05, 0x06, 0x10];
  assert.equal(decodeZelda(Buffer.from(codes), 0), '{PLAYER} 何\n\n✚林\n▶あー ▶い');
  assert.equal(decodeZelda(Buffer.from([0x10]), 0), null, 'no end marker');
  assert.equal(zeldaEnglish('{Sound:00:92}{04:10:00}Press {Key:Right}, {Player}!\n  {Choice:03:09}Yes  {Choice:FF}No{Symbol:0B}{07:05:06}'), 'Press R, {PLAYER}!\n▶Yes ▶No♪');
});

test('Ocarina text: every code takes the right number of bytes, in both languages', () => {
  const ja = [0x8199, 0x819a, 0x2d, 0x0b, 0x0c01, 0x82a0, 0x874f, 0x86b3, 0, 0x2010, 0x0a, 0x83a5, 0x81a5, 0x82a2, 0x81bc, 0x0a, 0x82cd, 0x0a, 0x82cc, 0x8170];
  assert.equal(decodeOcarina(Uint8Array.from(ja.flatMap((c) => [c >> 8, c & 0xff])), 0), 'あ{PLAYER}\nC▲\n\nい\n\n▶は\n▶の');
  assert.equal(decodeOcarinaEnglish(Uint8Array.from([0x1a, 0x13, 0x2d, 5, 0x41, 0x41, 0x0f, 0x12, 0x28, 0x02, 1, 0xa5, 4, 0x42, 2]), 0), 'A{PLAYER}\nC▲\n\nB');
});

test('unpacking a compressed file: copied bytes, and copies that overlap themselves', () => {
  const packed = [...Buffer.from('Yaz0'), 0, 0, 0, 23, 0, 0, 0, 0, 0, 0, 0, 0, 0b11000000, 1, 2, 0x20, 0x01, 0x00, 0x00, 0x00];
  assert.deepEqual([...unpack(Uint8Array.from(packed), 0)], [1, 2, 1, 2, 1, 2, ...Array(17).fill(2)].slice(0, 23).map((v, i) => (i < 6 ? v : 2)));
});
