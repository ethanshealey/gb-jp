import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide } from './sync.mjs';

test('a file changed on one side replaces the other; changed on both sides asks first', () => {
  assert.equal(decide({ here: 'a', online: 'a', before: undefined }), 'same');
  assert.equal(decide({ here: 'a' }), 'send', 'new here');
  assert.equal(decide({ online: 'a' }), 'fetch', 'new online');
  assert.equal(decide({ here: 'b', online: 'a', before: 'a' }), 'send', 'played here');
  assert.equal(decide({ here: 'a', online: 'b', before: 'a' }), 'fetch', 'played on the other device');
  assert.equal(decide({ here: 'b', online: 'c', before: 'a' }), 'ask');
  assert.equal(decide({ here: 'b', online: 'c' }), 'ask', 'first sync, with different saves');
});
