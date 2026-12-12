/**
 * engine.js — il motore della routine: quali esercizi proporre in una sessione e per quanti minuti
 * (nessun DOM, testabile). Regole in docs/TOTAL-GUITAR.md, sezione 6.
 *
 *   punteggio = priorità × attesa × lacuna × caso
 *     priorità = priorità dell'esercizio (1–5)
 *     attesa   = giorni dall'ultima volta ÷ intervallo ideale (1 giorno a 0% … 7 giorni a 100%), max 3;
 *                mai fatto = 1,5
 *     lacuna   = 0,3 + 0,7 × (1 − progresso)
 *     caso     = 0,85 … 1,15
 */

export const RULES = {
  idealMinDays: 1,
  idealMaxDays: 7,
  maxWait: 3,
  newWait: 1.5,
  gapBase: 0.3,
  samePathFactor: 0.6,
  maxNewPerSession: 1,
  randomSpread: 0.15,
};

const DAY = 86400000;

/** Tipo prevalente di un esercizio, per l'ordine nella sessione: tecnica → tablature → il resto. */
export function kindOf(es) {
  const l = Array.isArray(es.collegamenti) ? es.collegamenti : [];
  if (l.some((x) => x && x.tipo === 'drill')) return 'interattivo';
  if (l.some((x) => x && x.tipo === 'tab')) return 'tablatura';
  return 'libero';
}

/**
 * Candidati: esercizi attivi (non completati) che stanno in almeno un Path attivo.
 *   paths: righe di totalguitar_path; links: righe di totalguitar_path_esercizi; esercizi; index (js/progress.js)
 * Ogni candidato: { key, id, title, kind, pathId (primo Path attivo, per la varietà), peso, progress, lastAt,
 *                   isNew, durMin, durMax }.
 */
export function buildCandidates({ paths, links, esercizi, index }) {
  const activePaths = new Map(paths.filter((p) => p.attivo && !p.deleted_at).map((p) => [p.id, p]));
  const pathOf = new Map();
  for (const l of links.slice().sort((a, b) => a.ordine - b.ordine)) {
    if (activePaths.has(l.path_id) && !pathOf.has(l.esercizio_id)) pathOf.set(l.esercizio_id, l.path_id);
  }
  return esercizi
    .filter((e) => !e.deleted_at && e.stato !== 'completato' && pathOf.has(e.id))
    .map((e) => {
      const p = index.of(e.id);
      return {
        key: e.id, id: e.id, title: e.titolo, kind: kindOf(e), pathId: pathOf.get(e.id), peso: e.priorita || 3,
        progress: p.progress, lastAt: p.lastAt, isNew: !p.done, durMin: e.durata_min, durMax: e.durata_max,
      };
    });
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
 *   exclude: Set di chiavi da non proporre (già fatte oggi)
 * Restituisce [{ ...candidato, score, minutes }]: prima gli esercizi con un drill, poi le tablature, poi il resto.
 */
export function plan(cands, minutes, { exclude = new Set(), now = Date.now(), rnd = Math.random } = {}) {
  const R = RULES;
  const pool = cands.filter((c) => !exclude.has(c.key)).map((c) => ({ ...c, score: score(c, now, rnd) }));
  const total = Math.max(1, Math.round(minutes));
  const chosen = [];
  let left = total;
  const perPath = new Map();
  const eff = (c) => c.score * Math.pow(R.samePathFactor, perPath.get(c.pathId) || 0);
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
      perPath.set(best.pathId, (perPath.get(best.pathId) || 0) + 1);
    }
  };
  fill(true, target);                    // al massimo un esercizio nuovo, a durata media…
  fill(false, target);                   // …altri nuovi solo se serve per riempire il tempo…
  fill(false, (c) => c.durMin);          // …e negli ultimi minuti anche esercizi alla durata minima

  if (!chosen.length) {                  // tempo più corto di qualsiasi durata minima: il migliore, tutto il tempo
    const best = pool.slice().sort((a, b) => b.score - a.score)[0];
    if (!best) return [];
    best.minutes = total;
    return [best];
  }
  distribute(chosen, left);
  return chosen.sort((a, b) => (ORDER[a.kind] - ORDER[b.kind]) || (b.score - a.score));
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
  const best = cands.filter((c) => !taken.has(c.key))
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
