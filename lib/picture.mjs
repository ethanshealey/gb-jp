// Pictures of the running game, and the colour of a game's box art.

/** Lets the page copy what an emulator draws. Browsers otherwise throw each frame away. Call before the emulator starts. */
export function keepPicture(canvas) {
  const getContext = canvas.getContext.bind(canvas);
  canvas.getContext = (type, options) => getContext(type, { ...options, preserveDrawingBuffer: true });
}

/** The game's screen right now, as a PNG data URL. */
export function snapshot(canvas, width, height) {
  const copy = Object.assign(document.createElement('canvas'), { width, height }), to = copy.getContext('2d');
  to.imageSmoothingEnabled = false; // keeps pixel lettering sharp
  to.drawImage(canvas, 0, 0, width, height);
  return copy.toDataURL('image/png');
}

/** The OKLCH hue, in degrees, that a picture's vivid parts share the most, or null if it has no colour. `pixels` is RGBA. */
export function vividHue(pixels) {
  const slices = Array.from({ length: 24 }, () => [0, 0]);
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [0, 1, 2].map((n) => (pixels[i + n] / 255) ** 2.2);
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    const x = 1.978 * l - 2.4286 * m + 0.4506 * s, y = 0.0259 * l + 0.7828 * m - 0.8087 * s, vivid = Math.hypot(x, y);
    if (vivid < 0.06) continue; // near grey
    const slice = slices[Math.floor((Math.atan2(y, x) / Math.PI + 1) * 12) % 24];
    slice[0] += x * vivid; slice[1] += y * vivid;
  }
  const [x, y] = slices.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
  return x || y ? Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360) : null;
}

/** The hue of a picture at a URL. */
export async function hueOf(url) {
  const image = Object.assign(new Image(), { src: url });
  await image.decode();
  const small = Object.assign(document.createElement('canvas'), { width: 40, height: 40 }), to = small.getContext('2d');
  to.drawImage(image, 0, 0, 40, 40);
  return vividHue(to.getImageData(0, 0, 40, 40).data);
}
