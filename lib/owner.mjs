/** The only account that may use the app online. The ID says who may come in, but doesn't let anyone in, so it isn't secret. */
export const OWNER = 'aSEKdoRHvHROzOfj7JZOk0JEiO43';
// The same public key as in cloud.mjs: it only says which Firebase project to ask.
const LOOKUP = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyAJdjTWxM7N7-t9szHa1ZOg_GG9UNfiNNI';

/** Asks Firebase whose sign-in this is. True only for the owner; throws if Firebase can't be reached. */
export async function isOwner(request, ask = fetch) {
  const [, idToken] = request.headers.get('authorization')?.match(/^Bearer (\S+)$/) ?? [];
  if (!idToken) return false;
  const response = await ask(LOOKUP, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }) });
  if (response.status >= 500) throw new Error(`Firebase answered ${response.status}`);
  if (!response.ok) return false; // expired, made up, or from another project
  const { users } = await response.json();
  return users?.length === 1 && users[0].localId === OWNER && !users[0].disabled;
}
