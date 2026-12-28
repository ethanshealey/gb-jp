// Lists which box art belongs to which game code, so the app can fetch a cover for any game.
// Usage: node tools/covers.mjs   ->   public/covers.json. Only needed again when the pinned versions below change.
import { writeFileSync } from 'node:fs';

const NAMES = 'https://raw.githubusercontent.com/libretro/libretro-database/master/metadat/no-intro/';
const SYSTEMS = {
  gba: ['Nintendo - Game Boy Advance', 'a529df102e5d86724c112b0056cc9a81b60a2f58'],
  n64: ['Nintendo - Nintendo 64', '9a3665fac24ca62cc04eaf28528ee888144b591a'],
};
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r; };

const all = await Promise.all(Object.entries(SYSTEMS).map(async ([system, [title, commit]]) => {
  const repo = `libretro-thumbnails/${title.replaceAll(' ', '_')}`;
  const [names, tree] = await Promise.all([
    get(`${NAMES}${encodeURIComponent(title)}.dat`).then((r) => r.text()),
    get(`https://api.github.com/repos/${repo}/git/trees/${commit}?recursive=1`).then((r) => r.json()),
  ]);
  if (tree.truncated) throw new Error(`The list of pictures for ${title} was cut short.`);
  // Links to other pictures (mode 120000) don't load as pictures.
  const pictures = new Set(tree.tree.filter((f) => f.mode === '100644').map((f) => f.path));
  const covers = {};
  for (const [, name, code] of names.matchAll(/^game \(\n\tname "(.+)"\n(?:\t.*\n)*?\tserial "(\w{4})"$/gm)) {
    const file = name.replace(/[&*/:`<>?\\|"]/g, '_');
    // Several versions share a code. The plainest name is the original release.
    if (pictures.has(`Named_Boxarts/${file}.png`) && !(covers[code]?.length <= file.length)) covers[code] = file;
  }
  console.log(`${title}: ${Object.keys(covers).length} covers`);
  return [system, { from: `https://raw.githubusercontent.com/${repo}/${commit}/Named_Boxarts/`, covers }];
}));
writeFileSync('public/covers.json', JSON.stringify(Object.fromEntries(all)));
