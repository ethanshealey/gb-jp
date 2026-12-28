/**
 * Finds a running N64 game's main memory (address 0x80000000) inside the emulator's memory, and returns a function that reads a byte of it.
 * The console starts by copying code from the ROM to 0x80000400. The emulator keeps each group of four bytes back to front.
 * @param {() => Uint8Array} memory gives the emulator's memory, which can move as it grows
 * @param {Uint8Array} rom the loaded ROM file
 * @returns {((address: number) => number) | null}
 */
export function readN64Memory(memory, rom) {
  const bytes = memory(), same = (at, from, length) => { for (let k = 0; k < length; k++) if (bytes[at + k] !== rom[from + (k ^ 3)]) return false; return true; };
  for (let base = 0; base + 0x400000 <= bytes.length; base += 0x1000) {
    // The emulator's copy of the ROM has the same code, but after the ROM's own header.
    if (same(base + 0x400, 0x1000, 64) && !same(base + 0x400 - 0x1000, 0, 8)) return (address) => memory()[base + ((address & 0xffffff) ^ 3)];
  }
  return null;
}

/**
 * Finds the running game's main memory (address 0x02000000 on a GBA) inside the emulator's memory.
 * mGBA has no function for this, but it keeps pointers to BIOS, main RAM, fast RAM and ROM side by side.
 * @param {ArrayBufferLike} buffer the emulator's memory
 * @param {Uint8Array} rom the loaded ROM file
 * @returns {number | null} offset of main memory in the buffer
 */
export function findMainMemory(buffer, rom) {
  const words = new Uint32Array(buffer), bytes = new Uint8Array(buffer);
  const header = new DataView(rom.buffer, rom.byteOffset);
  const first = header.getUint32(0, true), second = header.getUint32(4, true);
  const isRom = (at) => {
    if (at + rom.length > bytes.length) return false;
    for (let k = 1; k < 64; k++) { const o = Math.floor((rom.length * k) / 64); if (bytes[at + o] !== rom[o]) return false; }
    return true;
  };
  for (let i = 0; i < words.length - 1; i++) {
    if (words[i] !== first || words[i + 1] !== second || !isRom(i * 4)) continue;
    for (let j = 2; j < words.length; j++) {
      // The two RAM blocks (256 KB and 32 KB) are allocated one after the other.
      if (words[j] === i * 4 && words[j - 2] > 0 && words[j - 1] === words[j - 2] + 0x40000 && words[j - 1] + 0x8000 <= bytes.length) return words[j - 2];
    }
  }
  return null;
}
