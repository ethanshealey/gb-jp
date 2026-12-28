'use client';
import { useEffect, useState } from 'react';
import { cardId } from '../lib/cards.mjs';
import { boxes, entry, fill, furigana, pairs, place, sentence } from '../lib/line.mjs';
import { Icon } from './icon-set.jsx';

const answers = new Map(); // seen since the page opened, so going back is instant

/** Text with its reading above the kanji. */
export function Ruby({ text, reading }) {
  return furigana(text, reading).map((r, i) => (r.reading ? <ruby key={i}>{r.text}<rt>{r.reading}</rt></ruby> : r.text));
}

/** The lines before this one, newest first. Press one to go back to it. */
function Log({ lines, at, code, onStep }) {
  const earlier = lines.slice(0, at).map((line, i) => ({ i, names: line.names, ja: line.ja ?? answers.get(`${code}|${line.id}`)?.ja, en: line.en ?? answers.get(`${code}|${line.id}`)?.literal })).filter((l) => l.ja).reverse();
  if (!earlier.length) return null;
  return <section className="log" aria-label="Earlier lines"><h2>Earlier</h2><ol>{earlier.map(({ i, ja, en, names }) => <li key={i}><button type="button" onClick={() => onStep(i)}>
    <span lang="ja">{fill(ja, names)}</span>{en && <small>{fill(en, names)}</small>}</button></li>)}</ol></section>;
}

/** One line with its English, tips, and each word to tap. `at` is its place in `lines`, so you can step back. A line with an `image` instead of text is read by Claude. */
export function Line({ game, lines, at, onStep, cards, cloud, onSave }) {
  const line = lines[at], count = lines.length, key = `${game.code}|${line.id}`;
  const [answer, setAnswer] = useState(answers.get(key) ?? null);
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    if (answers.has(key)) return;
    setProblem('');
    let current = true;
    // Lines skipped within a second are never sent to Claude, so they cost nothing.
    const timer = setTimeout(async () => {
      try {
        const saved = await cloud?.savedExplanation(game.code, line.ja ?? line.id).catch(() => null); // from any of your devices
        if (saved && saved.ja !== '') { answers.set(key, saved); if (current) setAnswer(saved); return; }
const pass = await cloud?.pass(), about = { code: game.code, title: game.title };
        const response = await fetch('/api/explain', {
          method: 'POST', headers: { 'content-type': 'application/json', ...pass && { authorization: `Bearer ${pass}` } },
          body: JSON.stringify(line.image ? { ...about, image: line.image.split(',')[1] } : { ...about, ja: line.ja, en: line.en || undefined }),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? (line.image ? "Couldn't translate this screen." : "Couldn't load the words for this line."));
        answers.set(key, body);
        cloud?.saveExplanation(game.code, line.ja ?? line.id, body).catch(() => {}); // the server has it too
        if (current) setAnswer(body);
      } catch (e) {
        if (current) setProblem(e.message);
      }
    }, line.image ? 0 : 1000);
    return () => { current = false; clearTimeout(timer); };
  }, [key, attempt]);

  // The word card takes some of the room, so keep the tapped word in view above it, and its sentence's English if that fits.
  useEffect(() => {
    const tapped = picked && document.querySelector('.word[aria-pressed=true]');
    for (const part of [tapped?.closest('.pairs li'), tapped]) part?.scrollIntoView({ block: 'nearest' });
  }, [picked]);

  const ja = line.ja ?? answer?.ja, pieces = ja && answer && place(ja, answer.words);
  // Before the answer is here, and for answers saved before they had sentences, the game's own message boxes are paired.
  const spoken = ja && ((pieces && pairs(pieces, answer.sentences)) || (answer?.englishMatches !== false && boxes(ja, line.en, pieces))), many = spoken?.length > 1;
  const word = picked && entry(picked);
  const isSaved = (w) => cards.some((c) => c.id === cardId(w));
  const save = () => onSave({
    id: cardId(word), ...word, seen: picked.text,
    ja: fill(sentence(ja, picked.start), line.names), en: fill(many ? spoken.find((s) => s.pieces.some((p) => p.start === picked.start)).en : line.en ?? answer.literal, line.names), game: game.title,
  });
  const show = (p, i) => {
    if (typeof p === 'string') return p.replace(/\n+/, '\n'); // blank rows only waste space
    if (!p.meaning) return fill(p.text, line.names);
    return <button type="button" key={i} className="word" style={{ '--i': i }} aria-pressed={picked?.start === p.start} data-saved={isSaved(entry(p)) || undefined}
      onClick={() => setPicked(p)}><Ruby text={p.kanji ?? p.text} reading={p.reading} /></button>;
  };

  return <>
    <div className="scroll" tabIndex={0} role="region" aria-label="Current line">
      {(ja || !problem || count > 1) && <article className="box">
        {count > 1 && <div className="steps">
          <button type="button" className="round" aria-label="Previous line" disabled={at === 0} onClick={() => onStep(at - 1)}><Icon name="back" /></button>
          <span>{at + 1} / {count}</span>
          <button type="button" className="round" aria-label="Next line" disabled={at === count - 1} onClick={() => onStep(at + 1)}><Icon name="next" /></button>
        </div>}
        {!ja && !answer && !problem && <p className="wait" role="status">Translating<i /><i /><i /></p>}
        {many ? <ol className="pairs">{spoken.map((s, i) => <li key={i}><p className="ja long" lang="ja">{s.pieces.map(show)}</p><p className="en">{fill(s.en, line.names)}</p></li>)}</ol> : <>
          {ja && <p className={ja.length > 50 ? 'ja long' : 'ja'} lang="ja">{pieces ? pieces.map(show) : fill(ja, line.names).replace(/\n+/g, '\n')}</p>}
          <p className="en">{fill(line.en ?? answer?.literal ?? '', line.names).replace(/\n\n+/g, '\n')}</p>
        </>}
      </article>}
      {ja && answer && (answer.grammar.length > 0 || (line.en && (!many || !answer.sentences || answer.englishMatches))) && <aside className="tips" aria-label="About this line">
        <Icon name="tip" />
        <div>
          {many && answer.sentences ? line.en && answer.englishMatches && <p><b>In the English game</b> {fill(line.en, line.names)}</p>
            : !answer.englishMatches ? <p>This English may belong to another line. The Japanese says: {fill(answer.literal, line.names)}</p>
            : line.en && <p><b>More literally</b> {fill(answer.literal, line.names)}</p>}
          {answer.grammar.map((g, i) => <p key={i}><b>{g.pattern}</b> {g.note}</p>)}
        </div>
      </aside>}
      {problem && <div className="tips" role="alert"><Icon name="tip" /><div><p>{problem}</p><button type="button" className="chunky" onClick={() => setAttempt(attempt + 1)}>Try again</button></div></div>}
      {ja && !answer && !problem && <p className="loading" role="status">Looking up the words…</p>}
      <Log lines={lines} at={at} code={game.code} onStep={onStep} />
    </div>
    {word && <div className="sheet" key={picked.start} role="region" aria-label="Word">
      <div role="status">
        <p className="entry" lang="ja"><Ruby text={word.dictionary} reading={word.reading} /></p>
        <p>{word.meaning}</p>
      </div>
      <button type="button" className="round" aria-label="Close word" onClick={() => setPicked(null)}><Icon name="close" /></button>
      <button type="button" className="chunky main" disabled={isSaved(word)} onClick={save}><Icon name={isSaved(word) ? 'check' : 'plus'} />{isSaved(word) ? 'Saved' : 'Save word'}</button>
    </div>}
  </>;
}
