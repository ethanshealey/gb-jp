// Finds which extracted line the game is showing. Names like {PLAYER} are filled in by the game, so they match anything short.
const plain = (s) => s.replace(/\s+/g, '');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** @param {{ ja: string }[]} lines */
export function createMatcher(lines) {
  const exact = new Map(), templates = [];
  for (const line of lines) {
    const key = plain(line.ja);
    const fixed = key.split(/\{\w+\}/);
    if (fixed.length === 1) { if (!exact.has(key)) exact.set(key, line); continue; }
    const letters = fixed.join('').length;
    // A template that is nearly all names would match almost anything.
    if (letters >= 4) templates.push({ line, letters, names: key.match(/(?<=\{)\w+(?=\})/g), pattern: new RegExp(`^${fixed.map(escape).join('(.{0,12}?)')}$`, 'u') });
  }
  templates.sort((a, b) => b.letters - a.letters); // most specific first
  return (shown) => {
    const key = plain(shown);
    if (exact.has(key)) return { line: exact.get(key), names: {} };
    for (const { line, names, pattern } of templates) {
      const found = pattern.exec(key);
      if (found) return { line, names: Object.fromEntries(names.map((name, i) => [name, found[i + 1]])) };
    }
    return null;
  };
}
