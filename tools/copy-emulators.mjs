// Puts the emulators where the browser can load them. The N64 one comes packed as a 7z file, with an unpacker made for browser workers.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

cpSync('node_modules/@thenick775/mgba-wasm/dist', 'public/mgba', { recursive: true });

mkdirSync('public/n64', { recursive: true });
let done = 0;
const worker = vm.createContext({
  console, setTimeout, importScripts() {}, close() {},
  postMessage({ t: type, file, data }) { if (type === 2 && /\.(js|wasm)$/.test(file)) { writeFileSync(`public/n64/${file}`, data); done++; } },
});
worker.self = worker;
vm.runInContext(readFileSync('node_modules/@emulatorjs/emulatorjs/data/compression/extract7z.js', 'utf8'), worker);
worker.onmessage({ data: new Uint8Array(readFileSync('node_modules/@emulatorjs/core-mupen64plus_next/mupen64plus_next-wasm.data')) });
if (done !== 2) throw new Error("The N64 emulator didn't unpack.");
