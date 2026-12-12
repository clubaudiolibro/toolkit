/**
 * engine.js — il motore della routine: quali esercizi proporre in una sessione e per quanti minuti
 * (nessun DOM, testabile). Regole in docs/TOTAL-GUITAR.md, sezione 6.
 *
 *   punteggio = peso × attesa × lacuna × caso
 *     peso    = peso del sottobiettivo (il più alto, se l'elemento è in più sottobiettivi)
 *     attesa  = giorni dall'ultima volta ÷ intervallo ideale (1 giorno a 0% … 7 giorni a 100%), max 3;
 *               mai fatto = 1,5
 *     lacuna  = 0,3 + 0,7 × (1 − progresso)
 *     caso    = 0,85 … 1,15
 */
import { compileFilter } from './match.js';

export const RULES = {
  idealMinDays: 1,
  idealMaxDays: 7,
  maxWait: 3,
  newWait: 1.5,
  gapBase: 0.3,
  sameSubgoalFactor: 0.6,
  maxNewPerSession: 1,
  randomSpread: 0.15,
  minMinutes: 3,
};

const DAY = 86400000;

/**
 * Elementi candidati: esercizi e tablature dei sottobiettivi attivi di obiettivi attivi.
 *   items: { esercizi: [{ id, titolo, variante, durata_min, durata_max, tag_ids, prerequisiti, deleted_at }],
 *            tabs: [{ id, title, tagIds, durata: { min, max } }] }
 *   index: progressIndex (js/progress.js)
 * Ogni candidato: { key, kind ('esercizio'|'tab'), id, title, variante, sottoId, peso, progress, lastAt,
 *                   isNew, durMin, durMax, locked (prerequisito non raggiunto) }.
 */
export function buildCandidates({ obiettivi, sottobiettivi, esercizi, tabs, tagCat, index, durataTab }) {
  const activeOb = new Set(obiettivi.filter((o) => o.attivo && !o.deleted_at).map((o) => o.id));
  const subs = sottobiettivi.filter((s) => !s.deleted_at && s.stato !== 'raggiunto' && activeOb.has(s.obiettivo_id));
  const esById = new Map(esercizi.filter((e) => !e.deleted_at).map((e) => [e.id, e]));
  const out = new Map();

  const add = (key, base, sotto) => {
    const cur = out.get(key);
    if (cur && cur.peso >= sotto.peso) return;
    const p = index.of(key);
    out.set(key, { ...base, key, sottoId: sotto.id, peso: sotto.peso, progress: p.progress, lastAt: p.lastAt, isNew: !p.done });
  };

  for (const s of subs) {
    const test = compileFilter(s.filtro, tagCat);
    const extra = Array.isArray(s.extra) ? s.extra : [];
    const extraE = new Set(extra.filter((x) => x && x.tipo === 'esercizio').map((x) => x.id));
    const extraT = new Set(extra.filter((x) => x && x.tipo === 'tab').map((x) => x.id));
    for (const e of esById.values()) {
      if (!extraE.has(e.id) && !test(e.tag_ids)) continue;
      add('e:' + e.id, { kind: 'esercizio', id: e.id, title: e.titolo, variante: e.variante, durMin: e.durata_min, durMax: e.durata_max }, s);
    }
    for (const t of tabs) {
      if (!extraT.has(t.id) && !test(t.tagIds)) continue;
      const d = durataTab(t.id);
      add('t:' + t.id, { kind: 'tab', id: t.id, title: t.title, variante: 'tablatura', durMin: d.min, durMax: d.max }, s);
    }
  }

  for (const c of out.values()) {
    c.locked = false;
    if (c.kind !== 'esercizio') continue;
    for (const pr of esById.get(c.id).prerequisiti || []) {
      if (!pr || !esById.has(pr.id)) continue;               // prerequisito eliminato: non blocca
      if (index.of('e:' + pr.id).progress < (Number(pr.pct) || 0) / 100) { c.locked = true; break; }
    }
  }
  return [...out.values()];
}

/** Punteggio di un candidato. rnd = funzione 0…1 (Math.random, o una fissa nei test). */
export function score(c, now = Date.now(), rnd = Math.random) {
  const R = RULES;
  let wait;
  if (c.lastAt == null) wait = R.newWait;
  else {
    const ideal = R.idealMinDays + (R.idealMaxDays - R.idealMinDays) * c.progress;
    wait = Math.min(R.maxWait, Math.max(0, (now - c.lastAt) / DAY) / ideal);
  }
  const gap = R.gapBase + (1 - R.gapBase) * (1 - c.progress);
  const chance = 1 - R.randomSpread + 2 * R.randomSpread * rnd();
  return c.peso * wait * gap * chance;
}

const ORDER = { interattivo: 0, tablatura: 1, libero: 2 };

/**
 * Routine per `minutes` minuti: sceglie per punteggio dando a ogni esercizio la durata media (tra minima e
 * massima), poi riempie gli ultimi minuti con esercizi alla durata minima e ridistribuisce l'avanzo.
 *   exclude: Set di chiavi da non proporre (già fatte oggi, già in routine)
 * Restituisce [{ ...candidato, score, minutes }]: prima la tecnica (interattivi), poi tablature, poi esercizi liberi.
 */
export function plan(cands, minutes, { exclude = new Set(), now = Date.now(), rnd = Math.random } = {}) {
  const R = RULES;
  const pool = cands.filter((c) => !c.locked && !exclude.has(c.key)).map((c) => ({ ...c, score: score(c, now, rnd) }));
  const total = Math.max(1, Math.round(minutes));
  const chosen = [];
  let left = total;
  const perSub = new Map();
  const eff = (c) => c.score * Math.pow(R.sameSubgoalFactor, perSub.get(c.sottoId) || 0);

  // durata «media» di un esercizio: così la routine ha pochi esercizi fatti bene invece di tanti spezzoni
  const target = (c) => Math.max(c.durMin, Math.min(c.durMax, Math.round((c.durMin + c.durMax) / 2)));
  const fill = (limitNew, size) => {
    for (;;) {
      const newCount = chosen.filter((c) => c.isNew).length;
      let best = null;
      for (const c of pool) {
        if (chosen.includes(c) || size(c) > left) continue;
        if (limitNew && c.isNew && newCount >= R.maxNewPerSession) continue;
        if (!best || eff(c) > eff(best)) best = c;
      }
      if (!best) return;
      chosen.push(best);
      best.minutes = size(best);
      left -= best.minutes;
      perSub.set(best.sottoId, (perSub.get(best.sottoId) || 0) + 1);
    }
  };
  fill(true, target);                    // al massimo un esercizio nuovo, a durata media…
  fill(false, target);                   // …altri nuovi solo se serve per riempire il tempo…
  fill(false, (c) => c.durMin);          // …e negli ultimi minuti anche esercizi alla durata minima

  if (!chosen.length) {                  // tempo più corto di qualsiasi durata minima: il migliore, tutto il tempo
    const best = pool.slice().sort((a, b) => b.score - a.score)[0];
    if (!best) return [];
    best.minutes = Math.max(Math.min(total, best.durMax), Math.min(R.minMinutes, total));
    return [best];
  }
  distribute(chosen, left);
  return chosen.sort((a, b) => (ORDER[a.variante] - ORDER[b.variante]) || (b.score - a.score));
}

/** Distribuisce i minuti avanzati in proporzione al punteggio, senza superare la durata massima. */
export function distribute(list, left) {
  while (left > 0) {
    let best = null;
    for (const c of list) {
      if (c.minutes >= c.durMax) continue;
      if (!best || c.score / (c.minutes + 1) > best.score / (best.minutes + 1)) best = c;
    }
    if (!best) break;
    best.minutes++;
    left--;
  }
  return left;
}

/** Sostituisce l'elemento i con il miglior candidato non ancora in routine (stessi minuti, nei suoi limiti). */
export function swap(routine, i, cands, { exclude = new Set(), now = Date.now(), rnd = Math.random } = {}) {
  const taken = new Set([...exclude, ...routine.map((c) => c.key)]);
  const old = routine[i];
  const best = cands.filter((c) => !c.locked && !taken.has(c.key))
    .map((c) => ({ ...c, score: score(c, now, rnd) }))
    .sort((a, b) => b.score - a.score)[0];
  if (!best) return null;
  best.minutes = Math.max(best.durMin, Math.min(best.durMax, old.minutes));
  const out = routine.slice();
  out[i] = best;
  return out;
}

/** Toglie l'elemento i e ridà i suoi minuti agli altri (fino alla loro durata massima). */
export function remove(routine, i) {
  const out = routine.filter((_, j) => j !== i).map((c) => ({ ...c }));
  distribute(out, routine[i].minutes);
  return out;
}

export const totalMinutes = (routine) => routine.reduce((s, c) => s + c.minutes, 0);
