import assert from 'node:assert/strict';
import { test } from 'node:test';
import { identify, straighten } from './rom.mjs';

test('all three N64 byte orders give the same code and end up the same', () => {
  const rom = new Uint8Array(0xc0).map((_, i) => i);
  rom.set([0x80, 0x37, 0x12, 0x40]);
  rom.set(new TextEncoder().encode('CZLJ'), 0x3b);
  rom[0xb2] = 0x96; // the GBA mark can turn up by chance
  for (const order of [1, 2, 4]) {
    const file = rom.map((_, i) => rom[i ^ (order - 1)]);
    assert.deepEqual(identify(file), { system: 'n64', code: 'CZLJ' });
    assert.deepEqual(straighten(file), rom);
  }
});

test('GBA games, and files that are neither', () => {
  const rom = new Uint8Array(0xc0);
  assert.equal(identify(rom) ?? null, null);
  rom[0xb2] = 0x96;
  rom.set(new TextEncoder().encode('BZMJ'), 0xac);
  assert.deepEqual(identify(rom), { system: 'gba', code: 'BZMJ' });
  assert.equal(straighten(rom), rom);
});
