import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findMainMemory, readN64Memory } from './memory.mjs';

test('finds main memory from the pointer beside the ROM pointer, and nothing when it is absent', () => {
  const rom = Uint8Array.from({ length: 4096 }, (_, i) => (i * 7 + (i >> 8)) & 255);
  const buffer = new ArrayBuffer(0x80000), words = new Uint32Array(buffer);
  new Uint8Array(buffer).set(rom, 0x70000);
  assert.equal(findMainMemory(buffer, rom), null);
  words[9] = 0x70000; // a stray pointer to the ROM
  words.set([0x400, 0x1000, 0x41000, 0x70000], 20);
  assert.equal(findMainMemory(buffer, rom), 0x1000);
});

test("N64: finds main memory, not the emulator's copy of the ROM", () => {
  const rom = new Uint8Array(0x2000).map((_, i) => (i * 31 + (i >> 8)) & 0xff), bytes = new Uint8Array(0x500000);
  const put = (at, from, length) => { for (let k = 0; k < length; k++) bytes[at + k] = rom[from + (k ^ 3)]; };
  put(0x2400 - 0x1000, 0, 0x2000); // the copy: its code sits where memory's would
  put(0x3000 + 0x400, 0x1000, 64);
  const read = readN64Memory(() => bytes, rom);
  assert.equal(read(0x80000400), rom[0x1000]);
  assert.equal(read(0x80000405), rom[0x1005]);
  assert.equal(readN64Memory(() => new Uint8Array(0x500000), rom), null);
});
