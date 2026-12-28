'use client';
import { useState } from 'react';
import { DAYS, dueCards, nextDays } from '../lib/cards.mjs';
import { Ruby } from './line.jsx';

const days = (n) => (n === 1 ? 'tomorrow' : `in ${n} days`);

/** Every saved word, best known first. The dots show how far along each one is. */
const Binder = ({ cards }) => cards.length > 0 && <section className="binder" aria-label="Your words"><h2>Your words</h2><ul>
  {cards.toSorted((a, b) => b.step - a.step).map((c) => <li key={c.id}><span lang="ja"><Ruby text={c.dictionary} reading={c.reading} /></span><small>{c.meaning}</small>
    <span className="pips" role="img" aria-label={`Level ${c.step + 1} of ${DAYS.length}`}>{DAYS.map((d, i) => <i key={d} data-on={i <= c.step || undefined} />)}</span></li>)}</ul></section>;

export function Review({ cards, onAnswer, onDelete }) {
  const [open, setOpen] = useState(null); // id of the card whose answer is showing
  const due = dueCards(cards, Date.now()), card = due[0];

  if (!card) {
    const next = Math.min(...cards.map((c) => c.due));
    return <div className="scroll review"><div className="box flashcard">
      <p className="front">{cards.length ? 'All done for now' : 'No saved words yet'}</p>
      <p>{cards.length ? `Next review: ${new Date(next).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}.` : 'Tap a word while you play, then save it.'}</p>
    </div><Binder cards={cards} /></div>;
  }
  const shown = open === card.id, [before, ...after] = card.ja.split(card.seen);
  const answer = (gotIt) => { setOpen(null); onAnswer(card, gotIt); };
  return <div className="scroll review">
    <p className="left">{due.length === 1 ? '1 card left' : `${due.length} cards left`}</p>
    <div className="box flashcard" role="region" aria-label="Flashcard" aria-live="polite"><div className="face" key={`${card.id} ${shown}`}>
      <p className="front" lang="ja">{shown ? <Ruby text={card.dictionary} reading={card.reading} /> : card.seen}</p>
      {shown && <p className="back">{card.meaning}</p>}
      <p className="context" lang="ja">{after.length ? <>{before}<mark>{card.seen}</mark>{after.join(card.seen)}</> : card.ja}</p>
      {shown && card.en && <p className="context">{card.en}</p>}
    </div></div>
    {shown ? <div className="pair">
      <button type="button" className="chunky" onClick={() => answer(false)}>Again<small>today</small></button>
      <button type="button" className="chunky main" onClick={() => answer(true)}>Got it<small>{days(nextDays(card))}</small></button>
    </div> : <button type="button" className="chunky main" onClick={() => setOpen(card.id)}>Show answer</button>}
    {shown && <button type="button" className="quiet" onClick={() => onDelete(card)}>Delete word</button>}
    <Binder cards={shown ? [] : cards.filter((c) => c !== card)} />
  </div>;
}
