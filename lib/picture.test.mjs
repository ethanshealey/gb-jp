import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vividHue } from './picture.mjs';

const pixels = (...runs) => runs.flatMap(([n, ...rgb]) => Array.from({ length: n }, () => [...rgb, 255]).flat());

test('finds the main colour of box art, whatever the white and black around it', () => {
  const near = (hue, want) => assert.ok(Math.abs(hue - want) < 6, `${hue} is not near ${want}`);
  near(vividHue(pixels([10, 255, 0, 0])), 29);
  near(vividHue(pixels([10, 0, 0, 255])), 264);
  near(vividHue(pixels([500, 255, 255, 255], [300, 0, 0, 0], [30, 0, 200, 60], [10, 255, 0, 0])), 148);
  assert.equal(vividHue(pixels([50, 128, 128, 128], [50, 255, 255, 255])), null);
});
