import { identify, straighten } from './rom.mjs';

// Games, in-game saves and pictures all live in the GBA emulator's file system, which keeps them on this device.
const title = (file) => file.replace(/\.(gba|[nvz]64)$/i, '');
let covers; // which box art belongs to which game

/** Everything the page needs to list, add and picture games. `emulator` is mGBA. */
export function openLibrary(emulator) {
  const { FS } = emulator, { root, gamePath, savePath, screenshotsPath } = emulator.filePaths(), textPath = `${root}/texts`;
  if (!FS.analyzePath(textPath).exists) FS.mkdir(textPath);
  const exists = (path) => FS.analyzePath(path).exists;
  const picture = (path) => URL.createObjectURL(new Blob([FS.readFile(path)], { type: 'image/png' }));
  const art = (file) => `${screenshotsPath}/${title(file)}.art.png`, scene = (file) => `${screenshotsPath}/${title(file)}.png`;
  let keeping = Promise.resolve(); // one at a time, or they trip over each other
  const keep = () => (keeping = keeping.catch(() => {}).then(() => emulator.FSSync()));

  // What to keep online too, named by place. Pictures of where you left off stay on this device.
  const synced = [[gamePath, () => true], [savePath, () => true], [screenshotsPath, (f) => f.endsWith('.art.png')], [textPath, () => true]];

  return {
    paths: () => synced.flatMap(([folder, wanted]) => FS.readdir(folder).filter((f) => f !== '.' && f !== '..' && wanted(f)).map((f) => `${folder.slice(root.length + 1)}/${f}`)),
    read: (path) => FS.readFile(`${root}/${path}`),
    async write(path, bytes) {
      const [folder, file, extra] = path.split('/');
      if (extra !== undefined || !file || !synced.some(([f]) => f === `${root}/${folder}`)) throw new Error(`Unexpected file ${path}.`);
      FS.writeFile(`${root}/${path}`, bytes);
      await keep();
    },
    /** The path of a game's in-game save, once there is one. */
    savePath(file) {
      const found = FS.readdir(savePath).find((f) => [`${title(file)}.srm`, `${title(file)}.sav`].includes(f));
      return found && `${savePath.slice(root.length + 1)}/${found}`;
    },
    /** A prepared game's text, kept so it also works away from the computer that prepared it. */
    async text(code) {
      const path = `texts/${code}.json`, full = `${root}/${path}`, response = await fetch(`/api/games/${encodeURIComponent(code)}`).catch(() => null);
      if (response?.ok) { const bytes = new Uint8Array(await response.arrayBuffer()); if (!exists(full) || FS.stat(full).size !== bytes.length) await this.write(path, bytes); }
      return exists(full) ? JSON.parse(FS.readFile(full, { encoding: 'utf8' })) : null;
    },
    list: () => FS.readdir(gamePath).filter((f) => title(f) !== f).sort().map((file) => {
      const header = new Uint8Array(0xc0), rom = FS.open(`${gamePath}/${file}`, 'r');
      FS.read(rom, header, 0, header.length, 0);
      FS.close(rom);
      const left = exists(scene(file)) && picture(scene(file)); // where you left off
      return { file, title: title(file), ...identify(header), scene: left, picture: exists(art(file)) ? picture(art(file)) : left, needsArt: !exists(art(file)) };
    }),
    async add(file) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (title(file.name) === file.name || bytes.length < 0xc0 || !identify(bytes)) throw new Error(`${file.name} isn't a GBA or N64 game. Choose a .gba, .n64, .z64 or .v64 file.`);
      FS.writeFile(`${gamePath}/${file.name}`, straighten(bytes));
      await keep();
    },
    /** Fetches the box art. Returns whether there is any. */
    async fetchArt({ file, system, code }) {
      covers ??= fetch('/covers.json').then((r) => r.json());
      const { from, covers: names } = (await covers)[system];
      const response = names[code] && await fetch(`${from}${encodeURIComponent(names[code])}.png`);
      if (!response?.ok) return false;
      FS.writeFile(art(file), new Uint8Array(await response.arrayBuffer()));
      await keep();
      return true;
    },
    path: (file) => `${gamePath}/${file}`,
    /** Keeps a picture of where you left off. */
    writeScene: (file, bytes) => FS.writeFile(scene(file), bytes),
    rom: (file) => FS.readFile(`${gamePath}/${file}`),
    /** An N64 game's in-game save. The GBA emulator looks after its own. */
    save: (file) => (exists(`${savePath}/${title(file)}.srm`) ? FS.readFile(`${savePath}/${title(file)}.srm`) : null),
    async writeSave(file, bytes) { FS.writeFile(`${savePath}/${title(file)}.srm`, bytes); await keep(); },
    keep,
  };
}
