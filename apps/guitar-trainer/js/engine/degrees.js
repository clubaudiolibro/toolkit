/**
 * degrees.js — logica di «Trova gradi» (nessun DOM, testabile):
 * gradi validi di una scala, zona (shape o tutto il manico), bersagli, ordine obbligato
 * e classificazione di una nota suonata o toccata.
 *
 * Una posizione è { string, fret, midi, note, code, degree }: degree = numero del grado (1..7)
 * contato dalla tonica della scala scelta (b3 → 3, b7 → 7).
 */
import { SCALES, tonicFor } from './theory.js';
import { TRAIN_SCALES, scalePosition, scaleOnNeck } from './neck.js';

/** Scale di questo esercizio: quelle di «Scale con metronomo» tranne il blues (b5 e 5 sarebbero entrambi «grado 5»). */
export const DEGREE_SCALES = Object.fromEntries(Object.entries(TRAIN_SCALES).filter(([k]) => k !== 'blues'));

export const posKey = (string, fret) => string + '-' + fret;

/** Numero del grado di un intervallo ("b3" → 3, "#4" → 4, "7" → 7). */
export const degreeOf = code => parseInt(String(code).replace(/[b#]/g, ''), 10);

/** Gradi (1..7) che esistono nella scala: pentatonica maggiore 1 2 3 5 6, minore 1 3 4 5 7, ecc. */
export function validDegrees(scale) {
  const s = SCALES[scale];
  if (!s || !s.formula) return [];
  return [...new Set(s.formula.map(degreeOf))].sort((a, b) => a - b);
}

/** Tonica con lo spelling giusto per la scala (famiglia maggiore o minore). */
export const rootFor = (pc, scale) => tonicFor(pc, TRAIN_SCALES[scale].family === 'minor' ? 'min' : 'maj');

/**
 * Posizioni della zona. zone = 'all' (tutto il manico fino al tasto maxFret) oppure l'elenco delle shape (1..5).
 * Le shape vicine condividono qualche posizione: ognuna conta una volta sola.
 */
export function zonePositions(scale, root, zone, maxFret = 12) {
  const raw = zone === 'all'
    ? scaleOnNeck(scale, root, 0, maxFret)
    : zone.flatMap(k => scalePosition(scale, root, k));
  const seen = new Map();
  for (const p of raw) {
    const key = posKey(p.string, p.fret);
    if (!seen.has(key)) seen.set(key, { ...p, degree: degreeOf(p.code) });
  }
  return [...seen.values()];
}

/** Bersagli di un grado nella zona, nell'ordine obbligato: dalla 6ª alla 1ª corda, sulla stessa corda dal tasto più basso. */
export function targetsFor(positions, degree) {
  return positions.filter(p => p.degree === degree).sort((a, b) => b.string - a.string || a.fret - b.fret);
}

/** Gradi scelti che esistono nella scala e hanno almeno un bersaglio nella zona. */
export function playableDegrees(scale, positions, selected) {
  const ok = new Set(validDegrees(scale));
  return selected.filter(d => ok.has(d) && positions.some(p => p.degree === d));
}

/**
 * Cosa significa una nota suonata (midi intero, ottava compresa) per il grado in corso.
 *   zone      posizioni della zona
 *   degree    grado richiesto
 *   found     Set di chiavi corda-tasto già trovate
 *   ordered   true = «tutto il manico»: ordine obbligato; false = shape singole: doppioni insieme
 * Restituisce:
 *   { type: 'ok', keys }     posizioni da segnare come trovate
 *   { type: 'dup' }          posizioni giuste già trovate: niente da fare
 *   { type: 'order' }        grado giusto ma non la posizione attesa (solo ordine obbligato): non è un errore
 *   { type: 'wrong', keys }  nota del manico che non è del grado: posizioni da evidenziare in rosso, conta un errore
 *   { type: 'out' }          nota fuori dalla zona o non presente sul manico: solo un segnale
 */
export function classifyHeard({ zone, degree, found, ordered, midi }) {
  const same = zone.filter(p => p.midi === midi);
  if (!same.length) return { type: 'out' };
  const targets = targetsFor(zone, degree);
  const hits = same.filter(p => p.degree === degree);
  if (!hits.length) return { type: 'wrong', keys: same.map(p => posKey(p.string, p.fret)) };
  if (ordered) {
    const next = targets.find(p => !found.has(posKey(p.string, p.fret)));
    if (next && next.midi === midi) return { type: 'ok', keys: [posKey(next.string, next.fret)] };
    return { type: 'order' };
  }
  const fresh = hits.filter(p => !found.has(posKey(p.string, p.fret)));
  if (!fresh.length) return { type: 'dup' };
  return { type: 'ok', keys: fresh.map(p => posKey(p.string, p.fret)) };
}

/**
 * Cosa significa un tocco sul manico (nessun vincolo di ordine).
 *   { type: 'ok', keys } · { type: 'dup' } · { type: 'wrong', keys: [la casella] } · { type: 'out' } (casella fuori dalla zona)
 */
export function classifyTap({ zone, degree, found, string, fret }) {
  const key = posKey(string, fret);
  const p = zone.find(x => x.string === string && x.fret === fret);
  if (!p) return { type: 'out' };
  if (p.degree !== degree) return { type: 'wrong', keys: [key] };
  return found.has(key) ? { type: 'dup' } : { type: 'ok', keys: [key] };
}

/** Chiave del record: tonalità + scala + zona (le shape in ordine). */
export const zoneKey = zone => (zone === 'all' ? 'all' : [...zone].sort((a, b) => a - b).join('+'));
export const configKey = (pc, scale, zone) => `${pc}|${scale}|${zoneKey(zone)}`;

/** Record per configurazione: miglior tempo (e gli errori di quella sessione), volte giocata. */
export function bestRuns(sessions) {
  const out = {};
  for (const s of sessions) {
    const m = s.metriche || {};
    if (!(m.ms > 0)) continue;
    const r = out[s.config] || (out[s.config] = { best: null, n: 0 });
    r.n++;
    if (!r.best || m.ms < r.best.ms || (m.ms === r.best.ms && (m.errors || 0) < r.best.errors)) r.best = { ms: m.ms, errors: m.errors || 0, at: s.creata_il };
  }
  return out;
}
