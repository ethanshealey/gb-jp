import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, getFirestore, runTransaction, setDoc } from 'firebase/firestore/lite';
import { mergeCards } from './cards.mjs';
import { decide, fingerprint } from './sync.mjs';

// These say which project to use. They aren't secret: firestore.rules decides who can read what.
const app = initializeApp({
  projectId: 'gbjp-c0d60', appId: '1:273062601798:web:70005a9a95a972410a5647', apiKey: 'AIzaSyAJdjTWxM7N7-t9szHa1ZOg_GG9UNfiNNI', authDomain: 'gbjp-c0d60.firebaseapp.com',
});
const auth = getAuth(app), db = getFirestore(app);
const PART = 1_000_000; // the most Firestore keeps in one document is a little over 1 MB

const mine = (...path) => doc(db, 'users', auth.currentUser.uid, ...path);
export const onUser = (tell) => onAuthStateChanged(auth, tell);
/** Opens Google's sign-in window. Returns false if it was closed without signing in. */
export async function signIn() {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    return true;
  } catch (e) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(e.code)) return false;
    throw new Error({
      'auth/popup-blocked': "Your browser blocked Google's sign-in window. Allow pop-ups for this page, then try again.",
      'auth/network-request-failed': "Couldn't reach Google. Check your connection.",
    }[e.code] ?? e.message);
  }
}
export const leave = () => signOut(auth);
/** Proof of who is signed in, for our own server. Lasts an hour and renews itself. */
export const pass = () => auth.currentUser.getIdToken();

// --- Files: games, in-game saves, box art and game text, cut into parts ---

const name = encodeURIComponent; // document names can't hold a slash
const synced = () => `synced ${auth.currentUser.uid}`;
const readSynced = () => JSON.parse(localStorage.getItem(synced()) ?? '{}');
const writeSynced = (path, print) => localStorage.setItem(synced(), JSON.stringify({ ...readSynced(), [path]: print }));

async function inTurns(count, work) { // a few at a time, so a big game doesn't fill the phone's memory
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < count) await work(next++); }));
}

async function send(path, bytes, print, online) {
  const parts = Math.ceil(bytes.length / PART), version = crypto.randomUUID(), file = mine('files', name(path));
  await inTurns(parts, (i) => setDoc(mine('files', name(path), 'parts', `${version}-${i}`), { data: Bytes.fromUint8Array(bytes.slice(i * PART, (i + 1) * PART)) }));
  // The new version only counts once all of it is there, and only if no other device got in first.
  await runTransaction(db, async (t) => {
    if ((await t.get(file)).data()?.version !== online?.version) throw new Error('Another device changed this file just now. Try again.');
    t.set(file, { path, print, version, parts, size: bytes.length, changed: Date.now() });
  });
  writeSynced(path, print);
  if (online) await inTurns(online.parts, (i) => deleteDoc(mine('files', name(path), 'parts', `${online.version}-${i}`)));
}

async function fetchFile({ path, print, version, parts, size }) {
  const bytes = new Uint8Array(size);
  await inTurns(parts, async (i) => {
    const part = await getDoc(mine('files', name(path), 'parts', `${version}-${i}`));
    if (part.exists()) bytes.set(part.data().data.toUint8Array(), i * PART);
  });
  if (await fingerprint(bytes) !== print) throw new Error(`${path} didn't arrive in one piece. Try again.`);
  return bytes;
}

/**
 * Makes the files here and online the same.
 * @param {{ paths: () => string[], read: (path: string) => Uint8Array, write: (path: string, bytes: Uint8Array) => Promise<void> }} files
 * @param {{ only?: string, ask: (file: { path: string, changed: number }) => boolean, tell?: (text: string) => void }} options
 *   `only` limits it to one file. `ask` picks between two changed copies: true for the one online.
 */
export async function syncFiles(files, { only, ask, tell = () => {} }) {
  const online = new Map((only
    ? [await getDoc(mine('files', name(only)))].filter((d) => d.exists())
    : (await getDocs(collection(db, 'users', auth.currentUser.uid, 'files'))).docs).map((d) => [d.data().path, d.data()]));
  const before = readSynced(), here = files.paths();
  for (const path of only ? [only] : new Set([...here, ...online.keys()])) {
    const bytes = here.includes(path) ? files.read(path) : null, there = online.get(path);
    if (!bytes && !there) continue;
    const print = bytes ? await fingerprint(bytes) : undefined;
    let step = decide({ here: print, online: there?.print, before: before[path] });
    if (step === 'ask' && !path.startsWith('saves/')) step = 'send'; // box art or game text: this one was just made
    if (step === 'ask') {
      step = ask(there) ? 'fetch' : 'send';
      // The save that wasn't picked is kept online, so a wrong choice can be undone. Saves fit in one document.
      const other = step === 'fetch' ? bytes : await fetchFile(there);
      await setDoc(mine('replaced', crypto.randomUUID()), { path, changed: Date.now(), data: Bytes.fromUint8Array(other) });
    }
    const title = path.slice(path.lastIndexOf('/') + 1);
    if (step === 'send') { tell(`Sending ${title}…`); await send(path, bytes, print, there); }
    if (step === 'fetch') { tell(`Getting ${title}…`); await files.write(path, await fetchFile(there)); }
    if (step !== 'send') writeSynced(path, there.print);
  }
}

// --- Words and explanations ---

// shortcut: all words share one document, which holds about 2,500 of them. Give each word its own when it gets close.
/** Joins this device's cards with the ones online. Returns the joined list. */
export const syncCards = (cards) => runTransaction(db, async (t) => {
  const list = mine('lists', 'cards'), stored = (await t.get(list)).data()?.json ?? '[]';
  const all = mergeCards(cards, JSON.parse(stored)), json = JSON.stringify(all.toSorted((a, b) => (a.id < b.id ? -1 : 1)));
  if (json !== stored) t.set(list, { json });
  return all;
});

const explanation = async (code, ja) => mine('explained', await fingerprint(new TextEncoder().encode(`${code}|${ja}`)));
export async function savedExplanation(code, ja) {
  const found = auth.currentUser && await getDoc(await explanation(code, ja));
  return found?.exists() ? JSON.parse(found.data().json) : null;
}
export const saveExplanation = async (code, ja, answer) => { if (auth.currentUser) await setDoc(await explanation(code, ja), { json: JSON.stringify(answer) }); };
