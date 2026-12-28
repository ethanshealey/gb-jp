// Pokémon Emerald's text code. Used to extract the script and to read the running game.
const PLACEHOLDERS = { 1: 'PLAYER', 2: 'STR_VAR_1', 3: 'STR_VAR_2', 4: 'STR_VAR_3', 5: 'KUN', 6: 'RIVAL' };

/** Charmap lines look like `'あ' = 01`. Latin and Japanese share codes, so Japanese wins. */
export function parseEmeraldCharmap(text) {
  const latin = new Map(), japanese = new Map();
  for (const [, ch, hex] of text.matchAll(/^'(\\?.)'\s*=\s*([0-9A-F]{2})\s*(?:@.*)?$/gmu)) {
    const code = parseInt(hex, 16);
    const map = /[\u3000-\u30ff\uff00-\uffef円…]/.test(ch) ? japanese : latin;
    if (!map.has(code)) map.set(code, ch.replace('\\', ''));
  }
  return new Map([...latin, ...japanese, [0x00, ' ']]);
}

export function decodeEmerald(rom, at, charmap) {
  let out = '';
  for (let i = at; i < Math.min(at + 2000, rom.length); i++) {
    const b = rom[i];
    if (b === 0xff) return out;
    if (b === 0xfe || b === 0xfa) out += '\n';
    else if (b === 0xfb) out += '\n\n';
    else if (b === 0xfd) out += `{${PLACEHOLDERS[rom[++i]] ?? `VAR_${rom[i]}`}}`;
    // Formatting commands: some take no argument, music takes two, the rest one.
    else if (b === 0xfc) i += { 7: 1, 9: 1, 10: 1, 15: 1, 21: 1, 22: 1, 23: 1, 24: 1, 4: 4, 11: 3, 16: 3 }[rom[i + 1]] ?? 2;
    else out += charmap.get(b) ?? `[${b.toString(16)}]`;
  }
  return null; // no end marker: not text
}
