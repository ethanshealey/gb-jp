import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { explain, readScreen } from '../../../lib/explain.mjs';
import { isOwner } from '../../../lib/owner.mjs';

export const maxDuration = 60; // seconds; a long line takes a while

// Online there is no lasting disk, so the page keeps explanations in Firestore itself. On the computer they also go in a file.
const ONLINE = process.env.NODE_ENV === 'production', STORE = 'data/explained.json';
const waiting = new Map(); // so asking twice for the same thing pays once
let saving = Promise.resolve();

const readStore = async () => (ONLINE ? {} : readFile(STORE, 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return {}; throw e; }));

// Every explanation is kept, so a line is only paid for once.
function save(key, answer) {
  if (ONLINE) return;
  const write = saving.then(async () => {
    await writeFile(`${STORE}.new`, JSON.stringify({ ...await readStore(), [key]: answer }, null, 1));
    await rename(`${STORE}.new`, STORE);
  });
  saving = write.catch(() => {});
  return write;
}

const refuse = (error, status) => Response.json({ error }, { status });
const isText = (value, longest) => typeof value === 'string' && value.length > 0 && value.length <= longest;

export async function POST(request) {
  // Asking for JSON makes browsers refuse this to other websites, so they can't spend your credit.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return new Response(null, { status: 404 });
  if (ONLINE) {
    try {
      if (!await isOwner(request)) return refuse('Sign in with your own account to get translations and explanations.', 401);
    } catch (e) {
      console.error('Checking the sign-in failed:', e.message);
      return refuse("Couldn't check your sign-in. Try again in a moment.", 503);
    }
  }
  const { code, title, image, ja, en } = await request.json().catch(() => ({}));
  if (!/^[A-Z0-9]{4}$/.test(code) || !isText(title, 200)) return refuse('Something is missing from this request. Reload the page.', 400);

  let key, ask;
  if (image !== undefined) { // a picture of the screen, for text the game's own script doesn't cover
    if (!isText(image, 4_000_000) || !/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(image)) return refuse("That isn't a picture of the screen.", 400);
    key = `${code}|screen ${createHash('sha256').update(image).digest('hex')}`;
    ask = (client) => readScreen(client, { title, image });
  } else {
    if (!isText(ja, 4000) || (en !== undefined && !isText(en, 8000))) return refuse('Something is missing from this request. Reload the page.', 400);
    key = `${code}|${ja}`;
    ask = (client) => explain(client, { title, ja, en });
  }

  const saved = (await readStore())[key];
  if (saved && saved.ja !== '') return Response.json(saved);
  if (!process.env.ANTHROPIC_API_KEY) return refuse(`Add ANTHROPIC_API_KEY to ${ONLINE ? "the site's settings on Vercel, then redeploy" : '.env.local'}.`, 500);
  if (!waiting.has(key)) waiting.set(key, ask(new Anthropic()).then(async (answer) => { if (answer.ja !== '') await save(key, answer); return answer; }).finally(() => waiting.delete(key)));
  try {
    const answer = await waiting.get(key);
    // Never kept, so trying again can still find something.
    return answer.ja === '' ? refuse('No Japanese text found on this screen.', 422) : Response.json(answer);
  } catch (e) {
    console.error(`Explaining ${key.slice(0, 40)} failed:`, e.message);
    return refuse(image ? "Couldn't translate this screen." : "Couldn't explain this line.", 502);
  }
}
