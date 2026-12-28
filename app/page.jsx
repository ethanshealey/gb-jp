'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { dueCards, mergeCards, review, stamp } from '../lib/cards.mjs';
import { startEmulator, startGba } from '../lib/emulator.mjs';
import { openLibrary } from '../lib/library.mjs';
import { findMainMemory, readN64Memory } from '../lib/memory.mjs';
import { startN64 } from '../lib/n64.mjs';
import { hueOf, snapshot } from '../lib/picture.mjs';
import { createReader } from '../lib/reader.mjs';
import { OWNER } from '../lib/owner.mjs';
import { fingerprint } from '../lib/sync.mjs';
import { Account } from './account.jsx';
import { Cart, Hero, SYSTEMS } from './cart.jsx';
import { DPad, Key, Stick, useKeysAndPad } from './controls.jsx';
import { Icon } from './icon-set.jsx';
import { Line } from './line.jsx';
import { Review } from './review.jsx';

const GBA_HELP = [['← ↑ ↓ →', 'Move'], ['X', 'A'], ['Z', 'B'], ['Enter', 'Start'], ['Backspace', 'Select'], ['A', 'L'], ['S', 'R'], ['T', 'Translate']];
const N64_HELP = [['← ↑ ↓ →', 'Move'], ['X', 'A'], ['Z', 'B'], ['A', 'Z'], ['S', 'R'], ['I J K L', 'C buttons'], ['Enter', 'Start'], ['Q', 'L'], ['T', 'Translate']];
const loadCards = () => JSON.parse(localStorage.getItem('cards') ?? '[]');

// Online, only the owner gets past the sign-in page. On the computer that runs the app, it's open.
// This only keeps people out of the app: firestore.rules and the server guard the data and the Claude credit.
const ONLINE = process.env.NODE_ENV === 'production';
export default function Gate() {
  const [open, setOpen] = useState(!ONLINE), [problem, setProblem] = useState('');
  useEffect(() => {
    if (!ONLINE) return;
    let stop;
    import('../lib/cloud.mjs').then((c) => { stop = c.onUser((u) => { if (u?.uid === OWNER) setOpen(true); else location.replace('/sign-in'); }); },
      () => setProblem("Couldn't check your sign-in. Check your connection and reload the page."));
    return () => stop?.();
  }, []);
  return open ? <Page /> : <main className="sign-in"><h1 className="logo">gb-jp</h1>{problem && <p className="error" role="alert">{problem}</p>}</main>;
}

function Page() {
  const canvas = useRef(null), n64Canvas = useRef(null), machine = useRef(null), running = useRef(null);
  const [roms, setRoms] = useState(null); // null while the emulator starts
  const [game, setGame] = useState(null);
  const [picked, setPicked] = useState(null); // file of the game shown large on the home screen
  const glow = useRef(null);
  const [reader, setReader] = useState(null);
  const [lines, setLines] = useState([]); // shown so far, newest last
  const [step, setStep] = useState(null); // an earlier line being looked at, or null for the newest
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [cards, setCards] = useState([]);
  const [reviewing, setReviewing] = useState(false);
  const [muted, setMuted] = useState(false);
  const [twoScreens, setTwoScreens] = useState(false);
  const [cloud, setCloud] = useState(null); // loads after the page, as it's only needed when signed in
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('');
  const online = useRef(null), sending = useRef(null), syncing = useRef(null);

  const listRoms = () => {
    const { library } = machine.current;
    setRoms(library.list().map((rom) => ({ ...rom, saved: Boolean(library.savePath(rom.file)) })));
  };
  useEffect(() => {
    try {
      setCards(loadCards().filter((c) => !c.deleted));
      setTwoScreens(localStorage.getItem('twoScreens') === 'yes');
      setPicked(localStorage.getItem('lastGame'));
    } catch (e) { setError(`Couldn't read your saved words. ${e.message}`); }
    startEmulator(canvas.current).then((m) => {
      machine.current = { ...m, library: openLibrary(m.emulator) };
      listRoms();
      fetchArt();
    }, (e) => setError(`The emulator didn't start. ${e.message}`));
  }, []);

  function storeCards(all) {
    localStorage.setItem('cards', JSON.stringify(all));
    setCards(all.filter((c) => !c.deleted));
  }
  // Words are safe on this device either way, so without a connection they simply join up at the next sync.
  async function syncCards() {
    if (!online.current) return;
    const all = await online.current.syncCards(loadCards()).catch(() => null);
    if (all) storeCards(mergeCards(loadCards(), all));
  }

  // --- Your account: the same games, saves and words on every device ---

  useEffect(() => { import('../lib/cloud.mjs').then((c) => { setCloud(c); return c.onUser((u) => { online.current = u && c; setUser(u); }); }, () => {}); }, []);
  const ready = roms !== null;
  useEffect(() => { if (user && ready) syncAll(); }, [user?.uid, ready]);

  const askWhich = ({ path, changed }) => confirm(`${path.slice(path.lastIndexOf('/') + 1)} was changed on two devices.\n\nOK: use the one from your other device, from ${new Date(changed).toLocaleString('en')}.\nCancel: keep the one on this device. The other one is replaced.`);
  function syncAll() { // one at a time
    return syncing.current ??= (async () => {
      const { library } = machine.current;
      try {
        setStatus('Syncing…');
        await syncCards();
        await online.current.syncFiles(library, { ask: askWhich, tell: setStatus });
        setStatus('Everything is synced');
      } catch (e) { setStatus(`Not synced. ${e.message}`); }
      syncing.current = null;
      listRoms();
    })();
  }
  // Games save in small steps, so wait for a quiet moment. Never replaces the save of a running game.
  function sendSave(file) {
    clearTimeout(sending.current);
    sending.current = setTimeout(() => {
      const { library } = machine.current, only = library.savePath(file);
      let clash = false;
      const files = { ...library, write: async () => { clash = true; throw new Error(); } };
      if (online.current && only) online.current.syncFiles(files, { only, ask: () => true }).catch((e) => setError(clash
        ? 'This game was also played on another device. Press Games to choose which save to keep.' : `Your save is on this device, but isn't online yet. ${e.message}`));
    }, 3000);
  }

  // Reads the saved cards again before each change, so another tab's words aren't lost.
  function changeCards(change) {
    try {
      const before = loadCards();
      storeCards(stamp(before, change(before.filter((c) => !c.deleted)), Date.now()));
      setError('');
      syncCards();
    } catch (e) {
      setError(`Couldn't save your words on this device. ${e.message}`);
    }
  }

  // Without a connection the cartridge just keeps its plain label, and this tries again next time.
  async function fetchArt() {
    const { library } = machine.current;
    for (const rom of library.list().filter((r) => r.needsArt)) if (await library.fetchArt(rom).catch(() => false)) listRoms();
  }
  async function addGame(file) {
    if (!file) return;
    setError('');
    await machine.current.library.add(file);
    listRoms();
    fetchArt();
  }

  async function play({ file, title, system, code, picture }) {
    setError('');
    setPicked(file);
    try { localStorage.setItem('lastGame', file); } catch {} // only a preference
    try {
      const { emulator, memory, library } = machine.current, n64 = system === 'n64';
      if (online.current) { // start from the newest save
        await syncing.current;
        const only = library.savePath(file) ?? `saves/${title}.${n64 ? 'srm' : 'sav'}`;
        await online.current.syncFiles(library, { only, ask: askWhich }).catch(() => {}); // no connection: play from this device's save
      }
      const rom = library.rom(file);
      setGame({ file, code, system, title, picture });
      running.current = n64 ? await startN64({ canvas: n64Canvas.current, rom, save: library.save(file) }) : startGba(emulator, library.path(file), () => { library.keep(); sendSave(file); });

      const data = await library.text(code);
      if (!data?.live) { setNote("This game's lines don't show up by themselves yet. Press Translate whenever there's text on the screen."); return; }
      let ram;
      if (n64) for (let tries = 0; !ram && tries < 20; tries++) { // the game needs a moment to start
        await new Promise((done) => setTimeout(done, 500));
        ram = readN64Memory(running.current.memory, rom);
      } else {
        const start = findMainMemory(memory.buffer, rom);
        ram = start !== null && new Uint8Array(memory.buffer, start, 0x40000);
      }
      if (!ram) { setNote("Couldn't find this game's text in memory, so lines won't show up by themselves. Press Translate whenever there's text on the screen."); return; }
      setGame({ file, code, system, title: data.title, picture });
      const read = createReader(ram, data);
      setReader(() => read);
    } catch (e) {
      setError(`Couldn't start the game. ${e.message}`);
    }
  }

  // The N64 emulator doesn't say when a game saves, so look every few seconds.
  async function keepN64Save() {
    const { library } = machine.current, save = running.current?.save?.(), before = save && library.save(game.file);
    if (save && !(before?.length === save.length && save.every((byte, i) => byte === before[i]))) { await library.writeSave(game.file, save); sendSave(game.file); }
  }
  useEffect(() => {
    if (game?.system !== 'n64') return;
    const timer = setInterval(() => keepN64Save().catch((e) => setError(`Couldn't keep your in-game save. ${e.message}`)), 5000);
    return () => clearInterval(timer);
  }, [game?.file]);

  useEffect(() => {
    if (!reader) return;
    const timer = setInterval(() => { const next = reader(); if (next) { setLines((all) => [...all.slice(-49), next]); setStep(null); } }, 100);
    return () => clearInterval(timer);
  }, [reader]);

  const playing = Boolean(game) && !reviewing;
  const n64 = game?.system === 'n64';
  const hold = useCallback((name, down) => { running.current?.wake(); running.current?.press(name, down); }, []);
  const tilt = useCallback((x, y) => { running.current?.wake(); running.current?.stick(x, y); }, []);
  const padConnected = useKeysAndPad(hold, playing, n64 && tilt);

  const screen = () => (n64 ? n64Canvas : canvas).current;
  /** For anything the panel misses: Claude translates a picture of the screen. The same picture is only paid for once. */
  async function translateScreen() {
    if (!playing) return;
    const image = snapshot(screen(), n64 ? 640 : 960, n64 ? 480 : 640), id = `screen ${await fingerprint(new TextEncoder().encode(image))}`;
    setLines((all) => (all.at(-1)?.id === id ? all : [...all.slice(-49), { id, image, names: {} }]));
    setStep(null);
  }
  useEffect(() => {
    const onKey = (e) => { if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) translateScreen(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [playing, n64]);

  // The whole console takes on the colour of the game's box art.
  const shown = roms?.find((r) => r.file === (game?.file ?? picked)) ?? roms?.[0];
  useEffect(() => {
    let current = true;
    if (shown?.picture) hueOf(shown.picture).then((hue) => { if (current) document.documentElement.style.setProperty('--hue', `${hue ?? 295}deg`); }, () => {}); // keeps the last colour
    return () => { current = false; };
  }, [shown?.picture]);

  // Light from the game spills out around the screen: a tiny copy, stretched until it blurs.
  useEffect(() => {
    if (!playing) return;
    const light = glow.current.getContext('2d');
    const timer = setInterval(() => light.drawImage(screen(), 0, 0, 12, 8), 100);
    return () => clearInterval(timer);
  }, [playing, n64]);

  function openReview(open) {
    running.current?.pause(open);
    setReviewing(open);
  }
  async function leaveGame() {
    const { library } = machine.current;
    if (n64) await keepN64Save();
    try {
      library.writeScene(game.file, new Uint8Array(await (await fetch(snapshot(screen(), n64 ? 320 : 240, n64 ? 240 : 160))).arrayBuffer()));
    } catch {} // only a picture for the home screen, so never a reason not to leave
    await library.keep();
    location.reload(); // the simplest way to get a clean emulator
  }
  function switchLayout() {
    setTwoScreens(!twoScreens);
    try { localStorage.setItem('twoScreens', twoScreens ? 'no' : 'yes'); } catch {} // only a preference
  }
  function switchSound() {
    running.current?.mute(!muted);
    setMuted(!muted);
  }

  const due = dueCards(cards, Date.now()).length, at = step ?? lines.length - 1, line = lines[at];
  const tab = (name, open) => <button type="button" aria-pressed={reviewing === open} onClick={() => openReview(open)}>{name}
    {open && due > 0 && <b>{due}<span className="sr"> to review</span></b>}</button>;

  const tabs = <nav className="tabs" aria-label="Views">{tab(game ? 'Dialogue' : 'Games', false)}{tab('Flashcards', true)}</nav>;

  return (
    // Clicking a button must not take the keyboard away from the game.
    <main className={game ? 'playing' : 'home'} data-system={game?.system} data-two-screens={twoScreens || undefined} data-pad={padConnected || undefined}
      onMouseDown={(e) => { if (playing && e.target.closest('button')) e.preventDefault(); }}>
      <section className="panel" aria-label={game ? 'Translation' : 'Library'}>
        {!game && <header className="top"><h1 className="logo">gb-jp</h1>{tabs}<Account cloud={cloud} user={user} status={status} onSync={syncAll} /></header>}
        {game && <div className="bar">{tabs}<button type="button" className="chunky main scan" title="Translate what's on the screen (T)" disabled={reviewing} onClick={translateScreen}><Icon name="scan" /><span>Translate</span></button></div>}
        {error && <p className="error" role="alert">{error}</p>}
        {reviewing ? <Review cards={cards}
          onAnswer={(card, gotIt) => changeCards((all) => all.map((c) => (c.id === card.id ? review(c, gotIt, Date.now()) : c)))}
          onDelete={(card) => changeCards((all) => all.filter((c) => c.id !== card.id))} />
          : game ? (line ? <Line key={`${at} ${line.id}`} game={game} lines={lines} at={at} onStep={setStep} cards={cards} cloud={online.current}
            onSave={(card) => changeCards((all) => (all.some((c) => c.id === card.id) ? all : [...all, { ...card, step: 0, due: Date.now() }]))} />
            : <div className="waiting"><Cart rom={game} /><h2>{game.title}</h2><p>{note || 'When someone talks, their words appear here. If one is missed, press Translate.'}</p></div>)
          : roms ? <>
            {shown && <Hero rom={shown} onPlay={play} />}
            <ul className="shelf" aria-label="Your games">
              {roms.map((rom) => <li key={rom.file}><button type="button" className="tile" data-picked={rom === shown || undefined} onClick={() => play(rom)}
                onPointerEnter={() => setPicked(rom.file)} onFocus={() => setPicked(rom.file)}><Cart rom={rom} /><span className="name">{rom.title}</span></button></li>)}
              <li><label className="tile add"><Cart /><span className="name">{roms.length ? 'Add a game' : 'Add your first game'}<small>GBA or N64 file</small></span>
                <input type="file" accept=".gba,.n64,.z64,.v64" onChange={(e) => { addGame(e.target.files[0]).catch((x) => setError(x.message)); e.target.value = ''; }} /></label></li>
            </ul>
          </>
          : !error && <p className="loading" role="status">Opening your games…</p>}
      </section>

      <section className="stage" aria-label="Game">
        <div className="bezel"><canvas ref={glow} className="glow" width="12" height="8" aria-hidden="true" /><div className="game"><canvas ref={canvas} width="240" height="160" aria-label="Game screen" hidden={n64} />
          <canvas ref={n64Canvas} width="640" height="480" aria-label="Game screen" hidden={!n64} />
          {reviewing && <button type="button" className="chunky main" onClick={() => openReview(false)}>Resume game</button>}</div>
          <p className="badge" aria-hidden="true"><i />{game && SYSTEMS[game.system].toUpperCase()}</p></div>
      </section>

      <section className="controls" aria-label="Controls">
        <div className="tools">
          <button type="button" className="chunky" onClick={leaveGame}><Icon name="games" /><span>Games</span></button>
          <button type="button" className="chunky" aria-pressed={twoScreens} onClick={switchLayout}><Icon name="screens" /><span>Two screens</span></button>
          <button type="button" className="chunky" aria-pressed={muted} aria-label="Mute" onClick={switchSound}><Icon name={muted ? 'muted' : 'sound'} /></button>
        </div>
        <p className="keys">{(n64 ? N64_HELP : GBA_HELP).map(([keys, does]) => <span key={does}><kbd>{keys}</kbd>{does}</span>)}</p>
        <Key name={n64 ? 'Z' : 'L'} hold={hold} className="shoulder l" />
        <Key name="R" hold={hold} className="shoulder r" />
        {n64 ? <Stick tilt={tilt} /> : <DPad hold={hold} />}
        <div className="ab">{(n64 ? ['C▲', 'C◀', 'C▼', 'C▶', 'B', 'A'] : ['B', 'A']).map((name) => <Key key={name} name={name} hold={hold} />)}</div>
        <div className="menu"><Key name={n64 ? 'L' : 'Select'} hold={hold} className="pill" /><Key name="Start" hold={hold} className="pill" /></div>
      </section>
    </main>
  );
}
