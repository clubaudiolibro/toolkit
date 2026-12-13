/**
 * leitner.js — ripetizione dilazionata semplice a 5 livelli (sistema Leitner), contata a sessioni
 * e non a giorni: nessuna scadenza, nessun ritardo che si accumula.
 *
 * Livello 1 → la carta torna a ogni sessione, 2 → ogni 2, 3 → ogni 4, 4 → ogni 8, 5 → ogni 16.
 * Risposta giusta: sale di un livello (massimo 5). Sbagliata: torna al livello 1.
 * «Padroneggiata» = livello 5.
 *
 * Stato di una carta: { level, next } (next = numero di sessione da cui torna disponibile).
 */
export const LEVELS = 5;
export const EVERY = [0, 1, 2, 4, 8, 16];          // indice = livello

export function answer(card, correct, session) {
  const level = correct ? Math.min(LEVELS, (card ? card.level : 0) + 1) : 1;
  return { level, next: session + EVERY[level] };
}

/** Carte da proporre nella sessione `session`: prima quelle scadute (livello più basso prima), poi le nuove. */
export function pickCards(allIds, states, session, count, rnd = Math.random) {
  const due = [], fresh = [];
  for (const id of allIds) {
    const s = states[id];
    if (!s) fresh.push(id);
    else if (s.next <= session) due.push(id);
  }
  shuffle(due, rnd);
  due.sort((a, b) => states[a].level - states[b].level);
  const out = due.slice(0, count);
  for (const id of fresh) { if (out.length >= count) break; out.push(id); }
  // se non basta, le carte non ancora scadute più vicine alla scadenza
  if (out.length < count) {
    const rest = allIds.filter(id => states[id] && !out.includes(id)).sort((a, b) => states[a].next - states[b].next);
    out.push(...rest.slice(0, count - out.length));
  }
  return shuffle(out, rnd);
}

export function mastered(allIds, states) {
  if (!allIds.length) return 0;
  return allIds.filter(id => states[id] && states[id].level >= LEVELS).length / allIds.length;
}

export function shuffle(a, rnd = Math.random) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
