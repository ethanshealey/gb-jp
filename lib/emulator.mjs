// Starts mGBA and keeps hold of its memory, which it otherwise keeps to itself.
import { keepPicture } from './picture.mjs';

let starting; // one emulator per page

export const startEmulator = (canvas) => (starting ??= start(canvas));

async function start(canvas) {
  keepPicture(canvas);
  const Memory = WebAssembly.Memory;
  let memory;
  WebAssembly.Memory = function (options) { return (memory = new Memory(options)); };
  WebAssembly.Memory.prototype = Memory.prototype;
  try {
    const { default: mGBA } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${location.origin}/mgba/mgba.wrapper.js`);
    const emulator = await mGBA({ canvas });
    await emulator.FSInit();
    // Automatic snapshots could bring back an older state over a newer in-game save.
    emulator.setCoreSettings({ autoSaveStateEnable: false, restoreAutoSaveStateOnLoad: false });
    // The page handles all input itself, so typing and tabbing work outside the game.
    emulator.toggleInput(false);
    return { emulator, memory };
  } finally {
    WebAssembly.Memory = Memory;
  }
}

/** Starts a GBA game. Gives the same controls as startN64. `onSave` runs after an in-game save is kept on this device. */
export function startGba(emulator, path, onSave) {
  if (!emulator.loadGame(path)) throw new Error("The file didn't load as a GBA game.");
  emulator.addCoreCallbacks({ saveDataUpdatedCallback: () => onSave() });
  return {
    press: (name, down) => emulator[down ? 'buttonPress' : 'buttonUnpress'](name),
    pause: (on) => emulator[on ? 'pauseGame' : 'resumeGame'](),
    mute: (on) => emulator.setVolume(on ? 0 : 1),
    wake: () => { const audio = emulator.SDL2?.audioContext; if (audio?.state === 'suspended') audio.resume(); }, // browsers keep sound off until a button is pressed
  };
}
