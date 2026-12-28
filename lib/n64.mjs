// Runs an N64 game with RetroArch's Mupen64Plus-Next core, without EmulatorJS's own menus.

import { keepPicture } from './picture.mjs';

// RetroArch's number for each button. The stick and C buttons are analog, so pressing one sets it to full.
const BUTTONS = { A: 0, B: 1, Start: 3, Up: 4, Down: 5, Left: 6, Right: 7, L: 10, R: 11, Z: 12, StickRight: 16, StickLeft: 17, StickDown: 18, StickUp: 19, 'C▶': 20, 'C◀': 21, 'C▼': 22, 'C▲': 23 };
const FULL = 0x7fff, SAVE = '/data/saves/Mupen64Plus-Next/game.srm';
const CONFIG = `autosave_interval = 10
screenshot_directory = "/"
block_sram_overwrite = false
video_gpu_screenshot = false
audio_latency = 64
video_vsync = true
video_smooth = false
savefile_directory = "/data/saves"
`;

/**
 * Starts a game, once per page. `save` is the in-game save from last time, or null.
 * @param {{ canvas: HTMLCanvasElement, rom: Uint8Array, save: Uint8Array | null }} options
 */
export async function startN64({ canvas, rom, save }) {
  keepPicture(canvas);
  await new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: '/n64/mupen64plus_next_libretro.js', onload: resolve, onerror: () => reject(new Error("The N64 emulator didn't load.")) });
    document.head.append(script);
  });
  const module = await window.EJS_Runtime({
    noInitialRun: true, arguments: [], preRun: [], postRun: [], canvas, parent: canvas.parentElement, callbacks: { setupCoreSettingFile() {} },
    print() {}, printErr() {}, totalDependencies: 0, getSavExt: () => '.srm', locateFile: (file) => `/n64/${file}`,
  });
  const { FS } = module, call = (name, ...values) => module.cwrap(name, 'number', values.map(() => 'number'))(...values);
  FS.mkdirTree('/home/web_user/.config/retroarch');
  FS.writeFile('/home/web_user/.config/retroarch/retroarch.cfg', CONFIG);
  FS.mkdirTree(SAVE.slice(0, SAVE.lastIndexOf('/'))); // without it, the emulator saves somewhere else
  if (save) FS.writeFile(SAVE, save);
  FS.writeFile('/game.z64', rom);
  module.callMain(['/game.z64']);
  if (module.cwrap('save_file_path', 'string', [])() !== SAVE) throw new Error('In-game saves would be lost.');
  module.resumeMainLoop();
  return {
    press: (name, down) => call('simulate_input', 0, BUTTONS[name], BUTTONS[name] < 16 ? Number(down) : down * FULL),
    /** Moves the stick: x and y from -1 to 1, right and down positive. */
    stick(x, y) {
      for (const [name, value] of [['StickRight', x], ['StickLeft', -x], ['StickDown', y], ['StickUp', -y]]) call('simulate_input', 0, BUTTONS[name], Math.round(Math.min(1, Math.max(0, value)) * FULL));
    },
    pause: (on) => call('toggleMainLoop', on ? 0 : 1),
    mute: (on) => module.AL?.currentCtx?.sources.forEach((source) => { source.gain.gain.value = on ? 0 : 1; }),
    wake: () => { const audio = module.AL?.currentCtx?.audioCtx; if (audio?.state === 'suspended') audio.resume(); },
    /** The in-game save as it is now, or null if the game hasn't made one. */
    save() { call('cmd_savefiles'); return FS.analyzePath(SAVE).exists ? FS.readFile(SAVE) : null; },
    memory: () => module.HEAPU8, // a new view each time, as memory can grow
  };
}
