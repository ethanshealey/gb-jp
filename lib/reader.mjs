import { decodeEmerald } from './emerald.mjs';
import { createMatcher } from './match.mjs';
import { ocarinaName } from './ocarina.mjs';
import { decodeZelda } from './zelda.mjs';

const RAM = 0x02000000;

/**
 * Follows the running game. Returns a function giving { id, ja, en, names } when a new line is on screen, or null.
 * `names` holds what the game put in place of {PLAYER} and the like.
 * @param {Uint8Array | ((address: number) => number)} ram the game's main memory: a GBA's as bytes, an N64's as a function that reads one byte
 * @param {{ lines: { id: string, ja: string, en?: string }[], live: object }} game
 */
export function createReader(ram, { lines, live }) {
  let last;
  const byId = new Map(lines.map((l) => [l.id, l]));
  if (live.scene) { // Ocarina keeps the number of the message, but only while you're in the world
    const [main, value] = live.scene, read16 = (at) => ram(at) << 8 | ram(at + 1);
    return () => {
      const id = read16(live.message).toString(16);
      if (((read16(main) << 16 | read16(main + 2)) >>> 0) !== value || !ram(live.open) || id === last) return null;
      last = id;
      const line = byId.get(id);
      return line ? { ...line, names: { PLAYER: ocarinaName(Array.from({ length: 8 }, (_, i) => ram(live.name + i))) } } : null;
    };
  }
  if (live.charmap) { // the game keeps the finished text
    const charmap = new Map(live.charmap), match = createMatcher(lines);
    return () => {
      const text = decodeEmerald(ram, live.address - RAM, charmap);
      if (!text || text === last) return null;
      last = text;
      // Menus reuse the same memory, so only show text that is a known line.
      const found = match(text);
      return found && { ...found.line, names: found.names };
    };
  }
  // The game keeps the number of the message.
  const at = live.message - RAM;
  return () => {
    const id = (ram[at] | ram[at + 1] << 8).toString(16);
    if (!(ram[live.open - RAM] & 0x7f) || id === last) return null;
    last = id;
    const line = byId.get(id);
    return line ? { ...line, names: { PLAYER: decodeZelda(ram, live.name - RAM) } } : null;
  };
}
