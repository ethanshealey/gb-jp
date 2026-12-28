import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { explain, readScreen } from '../../../lib/explain.mjs';

const STORE = 'data/explained.json';
const waiting = new Map(); // so asking twice for the same thing pays once
let saving = Promise.resolve();

const readStore = () => readFile(STORE, 'utf8').then(JSON.parse, (e) => { if (e.code === 'ENOENT') return {}; throw e; });

// Every explanation is kept, so a line is only paid for once.
function save(key, answer) {
  const write = saving.then(async () => {
    await writeFile(`${STORE}.new`, JSON.stringify({ ...await readStore(), [key]: answer }, null, 1));
    await rename(`${STORE}.new`, STORE);
  });
  saving = write.catch(() => {});
  return write;
}

// shortcut: no sign-in and saves to a local file, so run this locally only. Move to Firestore and check the account before deploying.
export async function POST(request) {
  // Asking for JSON makes browsers refuse this to other websites, so they can't spend your credit.
  if (process.env.NODE_ENV === 'production' || !request.headers.get('content-type')?.startsWith('application/json')) return new Response(null, { status: 404 });
  const { code, id, image, title } = await request.json().catch(() => ({}));
  if (!/^[A-Z0-9]{4}$/.test(code)) return new Response(null, { status: 404 });

  let key, ask;
  if (image !== undefined) { // a picture of the screen, for text the game's own script doesn't cover
    if (typeof image !== 'string' || image.length > 4_000_000 || !/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(image)) return Response.json({ error: "That isn't a picture of the screen." }, { status: 400 });
    key = `${code}|screen ${createHash('sha256').update(image).digest('hex')}`;
    ask = (client) => readScreen(client, { title: String(title).slice(0, 100), image });
  } else {
    const game = await readFile(`data/${code}.json`, 'utf8').then(JSON.parse, () => null);
    const line = game?.lines.find((l) => l.id === id);
    if (!line) return new Response(null, { status: 404 });
    key = `${code}|${line.ja}`;
    ask = (client) => explain(client, { title: game.title, ja: line.ja, en: line.en });
  }

  const saved = (await readStore())[key];
  if (saved && saved.ja !== '') return Response.json(saved);
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: 'Add ANTHROPIC_API_KEY to .env.local to explain new lines.' }, { status: 500 });
  if (!waiting.has(key)) waiting.set(key, ask(new Anthropic()).then(async (answer) => { if (answer.ja !== '') await save(key, answer); return answer; }).finally(() => waiting.delete(key)));
  try {
    const answer = await waiting.get(key);
    // Never kept, so trying again can still find something.
    return answer.ja === '' ? Response.json({ error: 'No Japanese text found on this screen.' }, { status: 422 }) : Response.json(answer);
  } catch (e) {
    console.error(`Explaining ${key.slice(0, 40)} failed:`, e.message);
    return Response.json({ error: image ? "Couldn't translate this screen." : "Couldn't explain this line." }, { status: 502 });
  }
}
