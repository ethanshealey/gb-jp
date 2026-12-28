/** Which console a game file is for, and its four-letter game code, from the start of the file. Null if it's neither. */
export function identify(bytes) {
  const text = (at) => String.fromCharCode(...bytes.slice(at, at + 4));
  if (bytes[0xb2] === 0x96 && !swap(bytes)) return { system: 'gba', code: text(0xac) };
  const order = swap(bytes);
  return order && { system: 'n64', code: [0x3b, 0x3c, 0x3d, 0x3e].map((i) => String.fromCharCode(bytes[i ^ (order - 1)])).join('') };
}

// N64 files come in three byte orders, told apart by the first byte. Gives 1, 2 or 4: how many bytes are swapped around together.
const swap = (bytes) => ({ '80371240': 1, '37804012': 2, '40123780': 4 })[[0, 1, 2, 3].map((i) => bytes[i].toString(16).padStart(2, '0')).join('')];

/** Puts an N64 file in the console's own byte order. */
export function straighten(bytes) {
  const order = swap(bytes);
  return order > 1 ? bytes.map((_, i) => bytes[i ^ (order - 1)]) : bytes;
}
