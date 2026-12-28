// Flashcards. Each "Got it" moves the next review further out.
export const DAYS = [1, 3, 7, 14, 30];

export const cardId = (word) => `${word.dictionary}|${word.reading}`;
export const dueCards = (cards, now) => cards.filter((c) => c.due <= now).sort((a, b) => a.due - b.due);
export const nextDays = (card) => DAYS[Math.min(card.step, DAYS.length - 1)];

/** The card after a review. "Again" puts it at the back of today's cards. */
export function review(card, gotIt, now) {
  if (!gotIt) return { ...card, step: 0, due: now };
  const due = new Date(now);
  due.setHours(0, 0, 0, 0); // due from the start of the day, whatever the time was
  due.setDate(due.getDate() + nextDays(card));
  return { ...card, step: Math.min(card.step + 1, DAYS.length - 1), due: due.getTime() };
}

/** Marks what changed between two lists, so another device can tell which copy is newer. Deleted cards leave a mark behind. */
export function stamp(before, after, now) {
  const old = new Map(before.map((c) => [c.id, c])), kept = new Set(after.map((c) => c.id));
  return [
    ...after.map((c) => (old.get(c.id) === c ? c : { ...c, changed: now })),
    ...before.filter((c) => !kept.has(c.id)).map((c) => (c.deleted ? c : { id: c.id, deleted: true, changed: now })),
  ];
}

/** Two devices' cards as one list. For each card, the latest change wins. */
export function mergeCards(a, b) {
  const all = new Map(a.map((c) => [c.id, c]));
  for (const c of b) if (!all.has(c.id) || (c.changed ?? 0) > (all.get(c.id).changed ?? 0)) all.set(c.id, c);
  return [...all.values()];
}
