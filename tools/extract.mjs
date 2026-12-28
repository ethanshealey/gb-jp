// Pulls the Japanese text out of a GBA or N64 ROM and pairs it with English.
// Usage: node tools/extract.mjs "games/<rom>"   ->   data/<game code>.json
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decodeEmerald, parseEmeraldCharmap } from '../lib/emerald.mjs';
import { decodeOcarina, decodeOcarinaEnglish, unpack } from '../lib/ocarina.mjs';
import { identify, straighten } from '../lib/rom.mjs';
import { ZELDA, decodeZelda, tidyZelda } from '../lib/zelda.mjs';

const CACHE = '.cache';

// Pinned so the same ROM always gives the same output.
function repo(name, commit, paths) {
  const dir = join(CACHE, `${name}-${commit.slice(0, 8)}`);
  if (existsSync(join(dir, 'done'))) return dir;
  console.log(`Downloading text data from github.com/${name} (first run only)...`);
  mkdirSync(dir, { recursive: true });
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: ['ignore', 'ignore', 'inherit'] });
  git('init', '-q');
  git('sparse-checkout', 'set', '--no-cone', ...paths);
  git('fetch', '-q', '--depth', '1', '--filter=blob:none', `https://github.com/${name}.git`, commit);
  git('checkout', '-q', '--force', 'FETCH_HEAD');
  writeFileSync(join(dir, 'done'), '');
  return dir;
}

// --- Pokémon Emerald (Japanese) ---

const count = (s, re) => (s.match(re) ?? []).length;
const features = (s) => ({
  pages: count(s, /\n\n/g), bang: count(s, /[!！]/g), ask: count(s, /[?？]/g), length: s.length,
  vars: ['PLAYER', 'STR_VAR_1', 'STR_VAR_2', 'STR_VAR_3', 'RIVAL'].map((v) => s.split(`{${v}}`).length - 1),
});

// Names spelled one way in each language: strong evidence that two lines match, or don't.
const NAMES = [
  ['オダマキ', 'BIRCH'], ['ミシロ', 'LITTLEROOT'], ['カナズミ', 'RUSTBORO'], ['ムロ', 'DEWFORD'], ['キンセツ', 'MAUVILLE'],
  ['ダイゴ', 'STEVEN'], ['マグマだん', 'TEAM MAGMA'], ['ミツル', 'WALLY'], ['エニシダ', 'SCOTT'], ['バトルタワー', 'BATTLE TOWER'],
];

function similarity(a, b) {
  let s = 2 - 0.9 * Math.abs(a.pages - b.pages) - 0.25 * Math.min(4, Math.abs(a.bang - b.bang)) - 0.5 * Math.min(4, Math.abs(a.ask - b.ask));
  a.vars.forEach((n, i) => { s += (n && b.vars[i] ? 0.5 : 0) - 0.7 * Math.min(2, Math.abs(n - b.vars[i])); });
  if (a.kinds && b.kinds) s += a.kinds.some((k) => b.kinds.includes(k)) ? 0.5 : -1.5;
  a.names.forEach((has, i) => { if (has) s += b.names[i] ? 1 : -0.7; });
  // English runs about 1.75x as many characters as kana.
  return s - 0.8 * Math.abs(Math.log((b.length + 8) / (a.length * 1.75 + 8)));
}

/**
 * Pairs two lists of { text, kinds? } that are in the same order but have lines missing on either side.
 * Returns [ja index, en index, unsure]. Mistakes cluster where lines were skipped, so pairs there are unsure.
 */
export function align(ja, en, window = 500) {
  const upper = (s) => s.replace(/\s+/g, ' ').toUpperCase();
  const A = ja.map(({ text, kinds }) => ({ ...features(text), kinds, names: NAMES.map(([j]) => text.includes(j)) }));
  const B = en.map(({ text, kinds }) => ({ ...features(text), kinds, names: NAMES.map(([, e]) => upper(text).includes(e)) }));
  const n = A.length, m = B.length, GAP = -0.6, width = 2 * window + 1;
  const low = (i) => Math.max(0, Math.round((i * m) / Math.max(1, n)) - window);
  const step = new Uint8Array((n + 1) * width);
  let prev = new Float64Array(m + 1).fill(-Infinity);
  for (let j = 0; j <= Math.min(m, window); j++) { prev[j] = j * GAP; step[j] = 2; }
  for (let i = 1; i <= n; i++) {
    const cur = new Float64Array(m + 1).fill(-Infinity), lo = low(i);
    for (let j = lo; j <= Math.min(m, lo + width - 1); j++) {
      let best = prev[j] + GAP, move = 1;
      if (j) {
        const pair = prev[j - 1] + similarity(A[i - 1], B[j - 1]);
        if (pair > best) { best = pair; move = 0; }
        if (cur[j - 1] + GAP > best) { best = cur[j - 1] + GAP; move = 2; }
      }
      cur[j] = best;
      step[i * width + j - lo] = move;
    }
    prev = cur;
  }
  const pairs = [];
  for (let i = n, j = m; i && j;) {
    const move = step[i * width + j - low(i)];
    if (move === 0) { i--; j--; pairs.push([i, j]); }
    else if (move === 1) i--;
    else j--;
  }
  pairs.reverse();
  const skipped = (k) => k > 0 && k < pairs.length && (pairs[k][0] - pairs[k - 1][0] > 1 || pairs[k][1] - pairs[k - 1][1] > 1);
  return pairs.map(([i, j], k) => [i, j, [k - 1, k, k + 1, k + 2].some(skipped)]);
}

const MSGBOX = { MSGBOX_NPC: 2, MSGBOX_SIGN: 3, MSGBOX_DEFAULT: 4, MSGBOX_YESNO: 5, MSGBOX_AUTOCLOSE: 6, MSGBOX_GETPOINTS: 9, MSGBOX_POKENAV: 10 };

function emeraldEnglish(dir) {
  const read = (p) => readFileSync(join(dir, p), 'utf8');
  const sources = [...read('data/event_scripts.s').matchAll(/^\s*\.include "(data\/(?:maps|scripts|text)[^"]+)"/gm)].map(([, p]) => read(p));
  const shown = new Map(); // label -> kinds of command that show it
  const add = (label, kind) => shown.set(label, [...(shown.get(label) ?? []), kind]);
  for (const src of sources) {
    for (const [, label, type] of src.matchAll(/^\s*msgbox\s+(\w+)(?:,\s*(\w+))?/gm)) add(label, MSGBOX[type ?? 'MSGBOX_DEFAULT']);
    for (const [, label] of src.matchAll(/^\s*message\s+(\w+)/gm)) add(label, 'message');
    for (const [, args] of src.matchAll(/^\s*trainerbattle\w*\s+(.+)$/gm)) args.match(/\w+/g).forEach((w) => add(w, 'trainer'));
  }
  return sources.flatMap((src) => [...src.matchAll(/^(\w+):+[^\n]*\n((?:\s*\.string "[^\n]*\n)+)/gm)]
    .filter(([, label]) => shown.has(label))
    .map(([, label, body]) => ({
      kinds: shown.get(label),
      text: [...body.matchAll(/\.string "(.*)"/g)].map((q) => q[1]).join('')
        .replace(/\$$/, '').replace(/\\p/g, '\n\n').replace(/\\[nl]/g, '\n'),
    })));
}

function emerald(rom) {
  const dir = repo('pret/pokeemerald', 'd2e25d26edb99e4341377c8c42af1c41e452a635',
    ['/charmap.txt', '/data/event_scripts.s', '/data/maps/*/scripts.inc', '/data/scripts/', '/data/text/']);
  const charmap = parseEmeraldCharmap(readFileSync(join(dir, 'charmap.txt'), 'utf8'));
  // Every line shown by a map script: find the script commands that point at text.
  const START = 0x1d0000, END = 0x2c0000, found = new Map();
  const pointer = (at) => { const p = rom.readUInt32LE(at) - 0x08000000; return p >= START && p < END ? p : null; };
  for (let a = START; a < END; a++) {
    let hits = [], kind;
    if (rom[a] === 0x0f && rom[a + 1] === 0 && rom[a + 6] === 0x09 && rom[a + 7] <= 10) { hits = [pointer(a + 2)]; kind = rom[a + 7]; } // msgbox
    else if (rom[a] === 0x67 && rom[a + 5] === 0x66) { hits = [pointer(a + 1)]; kind = 'message'; } // message, waitmessage
    else if (rom[a] === 0x5c && rom[a + 1] <= 12 && pointer(a + 6)) { // trainerbattle: challenge, defeat, and for two-on-two battles "you need two Pokémon"
      hits = [pointer(a + 6), pointer(a + 10), [4, 6, 7, 8].includes(rom[a + 1]) && pointer(a + 14)];
      kind = 'trainer';
    }
    hits.filter(Boolean).forEach((p) => found.set(p, [...(found.get(p) ?? []), kind]));
  }
  const lines = [...found.keys()].sort((a, b) => a - b).map((at) => ({ id: at.toString(16), ja: decodeEmerald(rom, at, charmap) }))
    // A few byte patterns only look like commands. Real lines have no long gaps and few unknown codes.
    .filter(({ ja }) => ja && !/ {3}/.test(ja) && count(ja, /\[/g) <= 0.1 * ja.length + 1);
  const english = emeraldEnglish(dir);
  for (const [i, j, unsure] of align(lines.map((l) => ({ text: l.ja, kinds: found.get(parseInt(l.id, 16)) })), english)) {
    lines[i].en = english[j].text;
    if (unsure) lines[i].unsure = true;
  }
  // Where the running game keeps the message it is showing, and the code to read it with.
  return { lines, live: { address: 0x02021c7c, charmap: [...charmap] } };
}

// --- Metroid: Zero Mission (Japanese) ---

export function parseMetroidCharmap(text) {
  const map = new Map();
  for (const [, ch, name, hex] of text.matchAll(/^(?:'(\\?.)'|(\w+))\s*=\s*([0-9A-F]{4}(?: [0-9A-F]{4})*)\s*$/gmu)) {
    const [first, ...others] = hex.split(' ').map((h) => parseInt(h, 16)); // wide symbols use several codes
    map.set(first, ch ? ch.replace('\\', '') : `{${name}}`);
    others.forEach((o) => map.set(o, ''));
  }
  return map;
}

export function decodeMetroid(rom, at, charmap) {
  let out = '';
  for (let i = at; i < Math.min(at + 4000, rom.length - 1); i += 2) {
    const c = rom.readUInt16LE(i);
    if (c === 0xff00) return out.trim();
    if (c === 0xfe00) out += '\n';
    else if (c === 0xfd00) out += '\n\n';
    else if (c < 0x8000) out += charmap.get(c) ?? `[${c.toString(16)}]`; // 0x8000 and up is spacing, colour, timing
  }
  return null;
}

function metroid(rom) {
  const dir = repo('metroidret/mzm', '900e72e58684add737110a9244e75a71128e6d42', ['/charmap.txt']);
  const charmap = parseMetroidCharmap(readFileSync(join(dir, 'charmap.txt'), 'utf8'));
  // Each table holds the same lines three times over: Japanese, all-kana, English.
  const tables = [['message', 0x760568, 65], ['menu', 0x7608c8, 62]];
  return { lines: tables.flatMap(([name, base, size]) => Array.from({ length: size }, (_, i) => {
    const text = (language) => decodeMetroid(rom, rom.readUInt32LE(base + (language * size + i) * 4) - 0x08000000, charmap);
    return { id: `${name}-${i}`, ja: text(0), kana: text(1), en: text(2) };
  })) };
}

// --- Super Mario Advance 4: Super Mario Bros. 3 (Japanese) ---

// One character per code, worked out from the text and confirmed against the game's own font.
const MARIO = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'
  + 'がずぢでどばびべカドチっンャ！？ピィ、。ースコッパ3ラ だクげゃづキ7UP10ごイテムトゲア013▶';

export function decodeMario(rom, at) {
  let out = '';
  for (let i = at; i < Math.min(at + 1000, rom.length); i++) {
    const b = rom[i];
    // Rows of spaces only push text down the message box.
    if (b === 0xff) return out.split('\n').map((l) => l.trim().replace(/ +/g, ' ')).join('\n').replace(/\n{3,}/g, '\n\n').replace(/。。。/g, '…').trim();
    out += b === 0xf0 ? '\n' : MARIO[b] ?? `[${b.toString(16)}]`;
  }
  return null;
}

function mario(rom) {
  const TABLE = 0x1f7774, COUNT = 23;
  // The ROM has no English, so this translation is ours, keyed by the Japanese.
  const english = JSON.parse(readFileSync(new URL('./translations/AX4J.json', import.meta.url), 'utf8'));
  return { lines: Array.from({ length: COUNT }, (_, i) => {
    const ja = decodeMario(rom, rom.readUInt32LE(TABLE + i * 4) - 0x08000000);
    return { id: `message-${i}`, ja, en: english[ja] };
  }) };
}

// --- The Legend of Zelda: The Minish Cap (Japanese) ---

/** The English file writes the same codes as `{Color:Red}`, `{Key:Dpad}` and so on. */
export function zeldaEnglish(text) {
  const keys = { A: 'A', B: 'B', Left: 'L', Right: 'R', DUp: '↑', DDown: '↓', DLeft: '←', DRight: '→', Dpad: '✚' };
  return tidyZelda(text.replace(/\{(\w+)(?::([^}]*))?\}/g, (_, name, value) => ({
    Player: '{PLAYER}', Var: `{VAR_${value}}`, Key: keys[value], Choice: '▶', Symbol: ZELDA[0x0f][parseInt(value, 16)],
  })[name] ?? ''));
}

function zelda(rom) {
  const dir = repo('zeldaret/tmc', 'beaf1ade00984b666fd625ba0c76686eae75cc69', ['/translations/USA.json']);
  const english = JSON.parse(readFileSync(join(dir, 'translations/USA.json'), 'utf8'));
  // A table of groups, each a table of messages. Both languages number their messages the same way.
  const TABLE = 0x9b1a30, entries = (at) => Array.from({ length: rom.readUInt32LE(at) / 4 }, (_, i) => at + rom.readUInt32LE(at + i * 4));
  const lines = entries(TABLE).flatMap((group, g) => entries(group).map((at, i) => ({
    id: ((g << 8) | i).toString(16), ja: decodeZelda(rom, at), en: zeldaEnglish(english[g][i] ?? '') || undefined,
  }))).filter(({ ja, en }) => en && /[ぁ-ヶ一-龠]/.test(ja)); // the rest is empty or a developer's test
  // Where the running game keeps the number of the message it is showing, whether one is open, and the player's name.
  return { lines, live: { message: 0x020227a8, open: 0x02000050, name: 0x020227dc } };
}

// --- The Legend of Zelda: Ocarina of Time (Japanese, first version) ---

function ocarina(rom) {
  if (rom[0x3f] !== 0) throw new Error('Only the first version (1.0) of the Japanese Ocarina of Time is supported.');
  // The cartridge has both languages. Each has a table of message numbers and places, inside the game's compressed main program.
  const program = Buffer.from(unpack(rom, 0xa62840)), START = 0x800110a0;
  const read = (table, text, decode) => {
    const messages = new Map();
    for (let at = table - START; program.readUInt16BE(at) !== 0xffff; at += 8) messages.set(program.readUInt16BE(at), decode(rom, text + (program.readUInt32BE(at + 4) & 0xffffff)));
    return messages;
  };
  const english = read(0x8010ea8c, 0x90b570, decodeOcarinaEnglish);
  const lines = [...read(0x8010a94c, 0x8cbaa0, decodeOcarina)].map(([id, ja]) => ({ id: id.toString(16), ja, en: english.get(id) || undefined }))
    .filter(({ ja, en }) => en && /[ぁ-ヶ一-龠]/.test(ja));
  // Where the running game keeps the number of the message it is showing, whether one is open, the player's name, and which part of the game is running.
  return { lines, live: { message: 0x801d8870, open: 0x801d887c, name: 0x8011a5f4, scene: [0x801c84a4, 0x8009cac8] } };
}

// --- main ---

// Last item: who wrote the English.
const GAMES = {
  BPEJ: ['Pokémon Emerald', emerald, 'official'],
  BMXJ: ['Metroid: Zero Mission', metroid, 'official'],
  AX4J: ['Super Mario Advance 4: Super Mario Bros. 3', mario, 'Claude'],
  CZLJ: ['The Legend of Zelda: Ocarina of Time', ocarina, 'official'],
  BZMJ: ['The Legend of Zelda: The Minish Cap', zelda, 'official'],
};

function main(path) {
  if (!path) throw new Error('Usage: node tools/extract.mjs "games/<rom>"');
  const rom = straighten(readFileSync(path)), code = identify(rom)?.code;
  if (!GAMES[code]) throw new Error(`Game code "${code}" isn't supported yet. Supported: ${Object.entries(GAMES).map(([c, [t]]) => `${t} (${c})`).join(', ')}`);
  const [title, extract, englishBy] = GAMES[code];
  const { lines, live } = extract(rom);
  mkdirSync('data', { recursive: true });
  const file = `data/${code}.json`;
  writeFileSync(file, `{"code":"${code}","title":${JSON.stringify(title)},"englishBy":"${englishBy}",${live ? `"live":${JSON.stringify(live)},` : ''}"lines":[\n${lines.map((l) => JSON.stringify(l)).join(',\n')}\n]}\n`);
  const n = (f) => lines.filter(f).length;
  console.log(`${title}: ${lines.length} Japanese lines, ${n((l) => l.en)} with English, ${n((l) => l.unsure)} marked unsure, ` +
    `${n((l) => /\[[0-9a-f]+\]/.test(l.ja))} with unreadable characters\nSaved to ${file}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { main(process.argv[2]); } catch (e) { console.error(e.message); process.exit(1); }
}
