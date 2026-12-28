import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReader } from './reader.mjs';

test('by message number: shows each new line once, and only while a message is open', () => {
  const ram = new Uint8Array(0x40000), show = (id) => { ram[0x100] = id & 0xff; ram[0x101] = id >> 8; };
  const read = createReader(ram, { lines: [{ id: '1002', ja: 'はい', en: 'Yes' }], live: { message: 0x02000100, open: 0x02000050, name: 0x02000200 } });
  show(0x1002);
  assert.equal(read(), null, 'nothing open');
  ram[0x50] = 1;
  ram.set([0x12, 0x14, 0], 0x200);
  assert.deepEqual(read(), { id: '1002', ja: 'はい', en: 'Yes', names: { PLAYER: 'いう' } });
  assert.equal(read(), null, 'same line');
  show(0x1003);
  assert.equal(read(), null, 'unknown line');
});

test('by text: finds the line and ignores menu text', () => {
  const ram = new Uint8Array(0x40000);
  const read = createReader(ram, { lines: [{ id: 'a', ja: 'あい', en: 'Love' }], live: { address: 0x02000010, charmap: [[1, 'あ'], [2, 'い']] } });
  ram.set([1, 1, 0xff], 0x10);
  assert.equal(read(), null);
  ram.set([1, 2, 0xff], 0x10);
  assert.deepEqual(read(), { id: 'a', ja: 'あい', en: 'Love', names: {} });
});

test('Ocarina: by message number, only in the world, with the player\'s name', () => {
  const ram = new Uint8Array(0x100), put = (at, ...bytes) => ram.set(bytes, at);
  const read = createReader((address) => ram[address & 0xff], { lines: [{ id: '109d', ja: '森', en: 'Forest' }], live: { message: 0x80000010, open: 0x80000020, name: 0x80000030, scene: [0x80000040, 0x8009cac8] } });
  put(0x10, 0x10, 0x9d);
  put(0x20, 6);
  put(0x30, 0x81, 0x87, 0x61, 0xdf, 0xdf, 0xdf, 0xdf, 0xdf);
  assert.equal(read(), null, 'in a menu');
  put(0x40, 0x80, 0x09, 0xca, 0xc8);
  assert.deepEqual(read(), { id: '109d', ja: '森', en: 'Forest', names: { PLAYER: 'リンク' } });
  assert.equal(read(), null, 'same line');
});
