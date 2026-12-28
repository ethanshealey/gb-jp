import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOwner } from './owner.mjs';

const request = (authorization) => new Request('https://x.test', { headers: authorization ? { authorization } : {} });
const firebase = (body, status = 200) => async () => Response.json(body, { status });
const me = { localId: 'aSEKdoRHvHROzOfj7JZOk0JEiO43' };

test('lets in only the owner', async () => {
  assert.equal(await isOwner(request('Bearer good'), firebase({ users: [me] })), true);
  assert.equal(await isOwner(request('Bearer other'), firebase({ users: [{ localId: 'someone' }] })), false);
  assert.equal(await isOwner(request('Bearer good'), firebase({ users: [{ ...me, disabled: true }] })), false);
  assert.equal(await isOwner(request('Bearer fake'), firebase({ error: { message: 'INVALID_ID_TOKEN' } }, 400)), false);
  assert.equal(await isOwner(request('Bearer odd'), firebase({})), false);
});
test('without a sign-in, Firebase is not even asked', async () => {
  assert.equal(await isOwner(request(), () => assert.fail('asked')), false);
});
test('trouble at Firebase never counts as permission', async () => {
  await assert.rejects(isOwner(request('Bearer good'), firebase({}, 503)));
});
